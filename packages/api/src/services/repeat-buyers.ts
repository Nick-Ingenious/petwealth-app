import { and, getDb, isNotNull, lt, ne, notInArray, schema as s } from "@petwealth/db";
import { z } from "zod";
import { requirePermission, type StaffContext } from "../context";
import { easternMidnight, easternWallClock, median, pctChange, resolvePeriod } from "./report-periods";

/**
 * Repeat buyers: how many customers come back and buy again, and how soon.
 * Counts pet parents' own orders (Shopify, manual and imported ones), not
 * wholesale orders, and leaves out refunded and cancelled orders.
 */

const DAY = 86_400_000;
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** An order placed within a day of the customer's last one is the same purchase (a forgotten add-on, a split cart). */
export const SAME_PURCHASE_MS = DAY;
/** How long after the first purchase each cohort column looks for a second one. */
export const REPEAT_WINDOWS_DAYS = [30, 60, 90] as const;
const COHORT_MONTHS = 6;

export interface BuyerOrder {
  customerId: string;
  placedAt: Date;
  totalCents: number;
}

interface Purchase {
  at: Date;
  totalCents: number;
}

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);

/** Each customer's purchases, oldest first, with orders inside SAME_PURCHASE_MS of the previous one folded in. */
export function purchasesByCustomer(orders: BuyerOrder[]): Map<string, Purchase[]> {
  const sorted = [...orders].sort((a, b) => a.placedAt.getTime() - b.placedAt.getTime());
  const out = new Map<string, Purchase[]>();
  for (const o of sorted) {
    const list = out.get(o.customerId) ?? [];
    const last = list[list.length - 1];
    if (last && o.placedAt.getTime() - last.at.getTime() < SAME_PURCHASE_MS) {
      last.totalCents += o.totalCents;
    } else {
      list.push({ at: o.placedAt, totalCents: o.totalCents });
    }
    out.set(o.customerId, list);
  }
  return out;
}

/** Customers who bought in [from, to), and how many of them had bought before. */
function monthBuyers(byCustomer: Map<string, Purchase[]>, from: Date, to: Date) {
  let buyers = 0;
  let returning = 0;
  let revenueCents = 0;
  let returningRevenueCents = 0;
  for (const list of byCustomer.values()) {
    const inMonth = list.filter((x) => x.at >= from && x.at < to);
    if (!inMonth.length) continue;
    const spent = inMonth.reduce((t, x) => t + x.totalCents, 0);
    buyers++;
    revenueCents += spent;
    if (list[0]!.at < from) {
      returning++;
      returningRevenueCents += spent;
    }
  }
  return { buyers, returning, revenueCents, returningRevenueCents };
}

/** Everything the Repeat buyers section shows, from a list of orders. Pure, so it is unit tested without a database. */
export function repeatBuyerStats(orders: BuyerOrder[], p: { from: Date; to: Date; prevFrom: Date; prevTo: Date }, now: Date) {
  const byCustomer = purchasesByCustomer(orders.filter((o) => o.placedAt < now));
  const cur = monthBuyers(byCustomer, p.from, p.to);
  const prev = monthBuyers(byCustomer, p.prevFrom, p.prevTo);

  // All customers as of the end of the period: how many have bought more than once, and how soon they came back.
  let customers = 0;
  let repeaters = 0;
  const daysToSecond: number[] = [];
  const counts = [0, 0, 0, 0]; // 1, 2, 3, 4+ purchases
  for (const list of byCustomer.values()) {
    const upTo = list.filter((x) => x.at < p.to);
    if (!upTo.length) continue;
    customers++;
    counts[Math.min(upTo.length, 4) - 1]!++;
    if (upTo.length > 1) {
      repeaters++;
      daysToSecond.push((upTo[1]!.at.getTime() - upTo[0]!.at.getTime()) / DAY);
    }
  }
  const purchases = byCustomerTotal(byCustomer, p.to);

  // Cohorts by month of first purchase, newest first, ending with the month on show.
  const start = easternWallClock(p.from);
  const cohorts = Array.from({ length: COHORT_MONTHS }, (_, i) => {
    const from = easternMidnight(start.getUTCFullYear(), start.getUTCMonth() - i);
    const to = easternMidnight(start.getUTCFullYear(), start.getUTCMonth() - i + 1);
    const wall = easternWallClock(from);
    const firsts = [...byCustomer.values()].filter((l) => l[0]!.at >= from && l[0]!.at < to);
    const windows = REPEAT_WINDOWS_DAYS.map((days) => {
      // Only customers who have had the whole window count, so a young cohort isn't shown as falling short.
      const eligible = firsts.filter((l) => now.getTime() - l[0]!.at.getTime() >= days * DAY);
      const back = eligible.filter((l) => l[1] && l[1].at.getTime() - l[0]!.at.getTime() <= days * DAY).length;
      return { days, eligible: eligible.length, back, pct: pct(back, eligible.length) };
    });
    const again = firsts.filter((l) => l.length > 1).length;
    return {
      month: `${wall.getUTCFullYear()}-${String(wall.getUTCMonth() + 1).padStart(2, "0")}`,
      label: `${MONTH_SHORT[wall.getUTCMonth()]} ${wall.getUTCFullYear()}`,
      customers: firsts.length,
      windows,
      again,
      againPct: pct(again, firsts.length),
    };
  });

  return {
    month: {
      ...cur,
      returningPct: pct(cur.returning, cur.buyers),
      returningRevenuePct: pct(cur.returningRevenueCents, cur.revenueCents),
      returningChangePct: pctChange(cur.returning, prev.returning),
      prev: { ...prev, returningPct: pct(prev.returning, prev.buyers) },
    },
    overall: {
      customers,
      repeaters,
      repeatRatePct: pct(repeaters, customers),
      medianDaysToSecond: median(daysToSecond),
      purchasesPerCustomer: customers ? Math.round((purchases / customers) * 100) / 100 : null,
      byCount: counts.map((n, i) => ({ label: i === 3 ? "4 or more" : String(i + 1), n, pct: pct(n, customers) ?? 0 })),
    },
    cohorts,
  };
}

const byCustomerTotal = (byCustomer: Map<string, Purchase[]>, to: Date) =>
  [...byCustomer.values()].reduce((t, l) => t + l.filter((x) => x.at < to).length, 0);

export type RepeatBuyers = ReturnType<typeof repeatBuyerStats>;

export const repeatBuyersSchema = z.object({ month: z.string().optional().catch(undefined) });

export async function getRepeatBuyers(ctx: StaffContext, input: unknown, now = new Date()): Promise<RepeatBuyers> {
  requirePermission(ctx, "dashboard.view");
  const { month } = repeatBuyersSchema.parse(input ?? {});
  const p = resolvePeriod(month, now);
  const rows = await getDb()
    .select({ customerId: s.orders.customerId, placedAt: s.orders.placedAt, totalCents: s.orders.totalCents })
    .from(s.orders)
    .where(
      and(
        isNotNull(s.orders.customerId),
        ne(s.orders.source, "wholesale"),
        notInArray(s.orders.status, ["refunded", "cancelled"]),
        lt(s.orders.placedAt, now),
      ),
    );
  return repeatBuyerStats(
    rows.map((r) => ({ customerId: r.customerId!, placedAt: r.placedAt, totalCents: r.totalCents })),
    p,
    now,
  );
}
