/**
 * Revenue report: net sales against the revenue plan, by month, by sales
 * channel and by product. Plan targets are edited on the admin Revenue plan
 * page and stored in `revenue_plan`, never in code (the repo is public).
 *
 * Net sales are what the customer paid for products: order total less tax and
 * shipping, after discounts, for every order that wasn't cancelled or fully
 * refunded. That reads the same for Shopify, imported and wholesale orders.
 * Partial refunds are not netted off. Days and months are US Eastern.
 *
 * `buildRevenueReport` is pure, so the bucketing is unit tested without a
 * database; `getRevenueReport` loads the rows and calls it.
 */
import {
  SALES_CHANNELS,
  SALES_CHANNEL_INFO,
  planStatus,
  planToDate,
  salesChannelFor,
  type PlanStatus,
  type SalesChannel,
  type SalesSegment,
  type Species,
} from "@petwealth/domain";
import { and, asc, eq, getDb, schema as s, sql } from "@petwealth/db";
import { z } from "zod";
import { recordEvent } from "../audit";
import { actorFields, requirePermission, type StaffContext } from "../context";
import { notFound } from "../errors";
import { easternMidnight, easternWallClock } from "./report-periods";

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MONTH_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
/** When there is no plan yet, the report covers this month and the four before it. */
const DEFAULT_MONTHS = 5;
const MAX_MONTHS = 12;
const WEEKS = 8;
const DAY = 86_400_000;

// ── Inputs ─────────────────────────────────────────────────────────────

export interface RevenueOrderRow {
  id: string;
  placedAt: Date;
  netCents: number;
  channel: SalesChannel;
}
export interface RevenueItemRow {
  orderId: string;
  product: string;
  species: Species;
  quantity: number;
  /** Line price before discounts; an order's net sales are shared across its lines by it. */
  grossCents: number;
}
export interface RevenuePlanRow {
  /** "YYYY-MM-01" */
  month: string;
  channel: SalesChannel;
  cents: number;
}

// ── Output ─────────────────────────────────────────────────────────────

type ChannelMap<T> = Record<SalesChannel, T>;

export interface RevenueMonth {
  /** "YYYY-MM" */
  key: string;
  label: string;
  short: string;
  /** Past and current months have actuals; future months have a plan only. */
  state: "past" | "current" | "future";
  daysElapsed: number;
  daysInMonth: number;
  planCents: number;
  /** The month's plan prorated to the days elapsed (the whole plan once the month is over). */
  planToDateCents: number;
  actualCents: number;
  dtcCents: number;
  wholesaleCents: number;
  orders: number;
  status: PlanStatus;
  byChannel: ChannelMap<{ actualCents: number; planCents: number }>;
}

export interface RevenueChannelRow {
  channel: SalesChannel;
  label: string;
  note: string;
  segment: SalesSegment;
  actualCents: number;
  planToDateCents: number;
  planCents: number;
  orders: number;
  status: PlanStatus;
}

export interface ProductSalesRow {
  product: string;
  species: Species;
  units: number;
  netCents: number;
}

export interface ProductPeriod {
  key: "month" | "prev" | "all";
  label: string;
  rows: ProductSalesRow[];
  /** The same days of the month before, for the "vs prior" column. */
  prevRows: ProductSalesRow[] | null;
  prevLabel: string | null;
}

export interface RevenueReport {
  /** "Dec 9, 2026" */
  throughLabel: string;
  /** "Aug 1 - Dec 9, 2026" */
  periodLabel: string;
  /** "Aug-Dec" */
  planSpanLabel: string;
  hasPlan: boolean;
  months: RevenueMonth[];
  totals: {
    actualCents: number;
    planCents: number;
    planToDateCents: number;
    orders: number;
    status: PlanStatus;
  };
  current: {
    month: RevenueMonth;
    /** Net sales per day of the month so far (all channels). */
    daily: number[];
  };
  channels: RevenueChannelRow[];
  products: {
    periods: ProductPeriod[];
    weekly: { weeks: string[]; series: { product: string; species: Species; units: number[] }[] };
  };
}

const channelMap = <T>(f: (c: SalesChannel) => T): ChannelMap<T> =>
  Object.fromEntries(SALES_CHANNELS.map((c) => [c, f(c)])) as ChannelMap<T>;
const ymKey = (y: number, m0: number) => {
  const d = new Date(Date.UTC(y, m0, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const sumArr = (a: number[]) => a.reduce((x, y) => x + y, 0);

/**
 * The months the report covers: from the first planned month (within the last
 * year), or four months back with no plan, through this month or the last
 * planned month, whichever is later. At most a year.
 */
export function reportMonths(planMonths: string[], now: Date): { y: number; m0: number }[] {
  const t = easternWallClock(now);
  const cur = t.getUTCFullYear() * 12 + t.getUTCMonth();
  const idx = planMonths
    .map((m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1)
    .filter((i) => i > cur - MAX_MONTHS && i < cur + MAX_MONTHS);
  const first = idx.length ? Math.min(...idx, cur) : cur - (DEFAULT_MONTHS - 1);
  const last = Math.min(Math.max(cur, ...idx), first + MAX_MONTHS - 1);
  return Array.from({ length: last - first + 1 }, (_, i) => ({
    y: Math.floor((first + i) / 12),
    m0: (first + i) % 12,
  }));
}

export function buildRevenueReport(input: {
  now: Date;
  orders: RevenueOrderRow[];
  items: RevenueItemRow[];
  plan: RevenuePlanRow[];
}): RevenueReport {
  const { now } = input;
  const today = easternWallClock(now);
  const curKey = ymKey(today.getUTCFullYear(), today.getUTCMonth());
  const plan = new Map(input.plan.map((p) => [`${p.month.slice(0, 7)}|${p.channel}`, p.cents]));

  const months: RevenueMonth[] = reportMonths(
    input.plan.map((p) => p.month),
    now,
  ).map(({ y, m0 }) => {
    const key = ymKey(y, m0);
    const daysInMonth = new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
    const state = key < curKey ? "past" : key === curKey ? "current" : "future";
    const daysElapsed =
      state === "past" ? daysInMonth : state === "current" ? today.getUTCDate() : 0;
    const byChannel = channelMap((c) => ({
      actualCents: 0,
      planCents: plan.get(`${key}|${c}`) ?? 0,
    }));
    const planCents = SALES_CHANNELS.reduce((a, c) => a + byChannel[c].planCents, 0);
    return {
      key,
      label: `${MONTH_LONG[m0]} ${y}`,
      short: MONTH_SHORT[m0]!,
      state,
      daysElapsed,
      daysInMonth,
      planCents,
      planToDateCents: planToDate(planCents, daysElapsed, daysInMonth),
      actualCents: 0,
      dtcCents: 0,
      wholesaleCents: 0,
      orders: 0,
      status: "no_plan",
      byChannel,
    };
  });
  const byKey = new Map(months.map((m) => [m.key, m]));
  const current = byKey.get(curKey)!;
  const daily = Array.from({ length: current.daysElapsed }, () => 0);

  const chOrders = channelMap(() => 0);
  const orderMonth = new Map<string, string>();
  for (const o of input.orders) {
    const w = easternWallClock(o.placedAt);
    const key = ymKey(w.getUTCFullYear(), w.getUTCMonth());
    const m = byKey.get(key);
    if (!m || m.state === "future") continue;
    orderMonth.set(o.id, key);
    m.actualCents += o.netCents;
    m.orders += 1;
    m.byChannel[o.channel].actualCents += o.netCents;
    if (SALES_CHANNEL_INFO[o.channel].segment === "dtc") m.dtcCents += o.netCents;
    else m.wholesaleCents += o.netCents;
    chOrders[o.channel] += 1;
    if (key === curKey) daily[w.getUTCDate() - 1]! += o.netCents;
  }
  for (const m of months)
    m.status = m.state === "future" ? "no_plan" : planStatus(m.actualCents, m.planToDateCents);

  const actual = months.filter((m) => m.state !== "future");
  const sum = (ms: RevenueMonth[], f: (m: RevenueMonth) => number) =>
    ms.reduce((a, m) => a + f(m), 0);
  const actualCents = sum(actual, (m) => m.actualCents);
  const planToDateCents = sum(actual, (m) => m.planToDateCents);
  const totals = {
    actualCents,
    planCents: sum(months, (m) => m.planCents),
    planToDateCents,
    orders: sum(actual, (m) => m.orders),
    status: planStatus(actualCents, planToDateCents),
  };

  const channels: RevenueChannelRow[] = SALES_CHANNELS.map((c) => {
    const a = sum(actual, (m) => m.byChannel[c].actualCents);
    const ptd = sum(actual, (m) =>
      planToDate(m.byChannel[c].planCents, m.daysElapsed, m.daysInMonth),
    );
    return {
      channel: c,
      ...SALES_CHANNEL_INFO[c],
      actualCents: a,
      planToDateCents: ptd,
      planCents: sum(months, (m) => m.byChannel[c].planCents),
      orders: chOrders[c],
      status: planStatus(a, ptd),
    };
  }).filter((r) => r.actualCents || r.planCents || r.orders);

  // ── Products (direct to consumer) ──
  const dtcOrders = new Map(
    input.orders
      .filter((o) => SALES_CHANNEL_INFO[o.channel].segment === "dtc")
      .map((o) => [o.id, o]),
  );
  const grossByOrder = new Map<string, number>();
  for (const it of input.items)
    grossByOrder.set(it.orderId, (grossByOrder.get(it.orderId) ?? 0) + it.grossCents);
  const lines = input.items.flatMap((it) => {
    const o = dtcOrders.get(it.orderId);
    if (!o) return [];
    const gross = grossByOrder.get(it.orderId) ?? 0;
    const netCents = gross > 0 ? Math.round((o.netCents * it.grossCents) / gross) : 0;
    return [{ ...it, netCents, placedAt: o.placedAt, month: orderMonth.get(o.id) }];
  });
  type Line = (typeof lines)[number];
  const rollup = (pred: (l: Line) => boolean): ProductSalesRow[] => {
    const m = new Map<string, ProductSalesRow>();
    for (const l of lines.filter(pred)) {
      const r = m.get(l.product) ?? {
        product: l.product,
        species: l.species,
        units: 0,
        netCents: 0,
      };
      r.units += l.quantity;
      r.netCents += l.netCents;
      m.set(l.product, r);
    }
    return [...m.values()].sort(
      (a, b) => b.netCents - a.netCents || a.product.localeCompare(b.product),
    );
  };
  const prev = months[months.indexOf(current) - 1];
  const sameDays = (l: Line) => easternWallClock(l.placedAt).getUTCDate() <= current.daysElapsed;
  const periods: ProductPeriod[] = [
    {
      key: "month",
      label: `${current.short} to date`,
      rows: rollup((l) => l.month === current.key),
      prevRows: prev ? rollup((l) => l.month === prev.key && sameDays(l)) : null,
      prevLabel: prev ? `${prev.short} 1-${Math.min(current.daysElapsed, prev.daysInMonth)}` : null,
    },
  ];
  if (prev)
    periods.push({
      key: "prev",
      label: prev.short,
      rows: rollup((l) => l.month === prev.key),
      prevRows: null,
      prevLabel: null,
    });
  periods.push({
    key: "all",
    label: `${months[0]!.short}-${current.short}`,
    rows: rollup((l) => l.month != null),
    prevRows: null,
    prevLabel: null,
  });

  // Whole Monday-to-Sunday weeks, the last one ending before this week.
  const dayNum = (wall: Date) =>
    Math.floor(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()) / DAY);
  const todayNum = dayNum(today);
  const monday = todayNum - ((new Date(todayNum * DAY).getUTCDay() + 6) % 7);
  const firstWeek = monday - WEEKS * 7;
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const d = new Date((firstWeek + i * 7) * DAY);
    return `${MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}`;
  });
  const series = new Map<string, { product: string; species: Species; units: number[] }>();
  for (const l of lines) {
    const i = Math.floor((dayNum(easternWallClock(l.placedAt)) - firstWeek) / 7);
    if (i < 0 || i >= WEEKS) continue;
    const r = series.get(l.product) ?? {
      product: l.product,
      species: l.species,
      units: Array.from({ length: WEEKS }, () => 0),
    };
    r.units[i]! += l.quantity;
    series.set(l.product, r);
  }

  const through = `${MONTH_SHORT[today.getUTCMonth()]} ${today.getUTCDate()}, ${today.getUTCFullYear()}`;
  return {
    throughLabel: through,
    periodLabel: `${months[0]!.short} 1 - ${through}`,
    planSpanLabel: `${months[0]!.short}-${months.at(-1)!.short}`,
    hasPlan: input.plan.some((p) => p.cents > 0),
    months,
    totals,
    current: { month: current, daily },
    channels,
    products: {
      periods,
      weekly: {
        weeks,
        series: [...series.values()].sort((a, b) => sumArr(b.units) - sumArr(a.units)),
      },
    },
  };
}

// ── Loading ────────────────────────────────────────────────────────────

async function loadPlan(): Promise<RevenuePlanRow[]> {
  return getDb()
    .select({
      month: s.revenuePlan.month,
      channel: s.revenuePlan.channel,
      cents: s.revenuePlan.cents,
    })
    .from(s.revenuePlan)
    .orderBy(asc(s.revenuePlan.month));
}

export async function getRevenueReport(
  ctx: StaffContext,
  now = new Date(),
): Promise<RevenueReport> {
  requirePermission(ctx, "dashboard.view");
  const plan = await loadPlan();
  const span = reportMonths(
    plan.map((p) => p.month),
    now,
  );
  const from = easternMidnight(span[0]!.y, span[0]!.m0);
  // The weekly chart can reach back before the first month.
  const weeksFrom = new Date(now.getTime() - (WEEKS + 1) * 7 * DAY);
  const a = (weeksFrom < from ? weeksFrom : from).toISOString();
  const b = now.toISOString();
  const db = getDb();
  const [orders, items] = await Promise.all([
    db.execute<{
      id: string;
      placed_at: string;
      net: number;
      source: string;
      tags: string[] | null;
      source_name: string | null;
      account_channel: SalesChannel | null;
    }>(sql`
      select o.id, o.placed_at, (o.total_cents - o.tax_cents - o.shipping_cents)::int as net, o.source,
             o.shopify_tags as tags, o.shopify_source_name as source_name, wa.channel as account_channel
      from orders o left join wholesale_accounts wa on wa.id = o.wholesale_account_id
      where o.placed_at >= ${a}::timestamptz and o.placed_at < ${b}::timestamptz and o.status not in ('cancelled', 'refunded')`),
    db.execute<{
      order_id: string;
      product: string;
      species: Species;
      quantity: number;
      gross: number;
    }>(sql`
      select oi.order_id, p.name as product, p.species, oi.quantity, (oi.quantity * oi.unit_price_cents)::int as gross
      from order_items oi join orders o on o.id = oi.order_id join products p on p.id = oi.product_id
      where o.placed_at >= ${a}::timestamptz and o.placed_at < ${b}::timestamptz and o.status not in ('cancelled', 'refunded')`),
  ]);
  return buildRevenueReport({
    now,
    plan,
    orders: orders.map((r) => ({
      id: r.id,
      placedAt: new Date(r.placed_at),
      netCents: Math.max(0, Number(r.net)),
      channel: salesChannelFor({
        source: r.source,
        shopifyTags: r.tags,
        shopifySourceName: r.source_name,
        accountChannel: r.account_channel,
      }),
    })),
    items: items.map((r) => ({
      orderId: r.order_id,
      product: r.product,
      species: r.species,
      quantity: Number(r.quantity),
      grossCents: Number(r.gross),
    })),
  });
}

// ── Editing the plan ───────────────────────────────────────────────────

/** The plan editor: every month of the report span through six months ahead, each channel's target, and the wholesale accounts' channels. */
export async function getRevenuePlan(ctx: StaffContext, now = new Date()) {
  requirePermission(ctx, "acquisition.view");
  const plan = await loadPlan();
  const t = easternWallClock(now);
  const span = reportMonths(
    [...plan.map((p) => p.month), `${ymKey(t.getUTCFullYear(), t.getUTCMonth() + 6)}-01`],
    now,
  );
  const cells = new Map(plan.map((p) => [`${p.month.slice(0, 7)}|${p.channel}`, p.cents]));
  const accounts = await getDb()
    .select({
      id: s.wholesaleAccounts.id,
      name: s.wholesaleAccounts.name,
      channel: s.wholesaleAccounts.channel,
    })
    .from(s.wholesaleAccounts)
    .orderBy(asc(s.wholesaleAccounts.name));
  return {
    months: span.map(({ y, m0 }) => {
      const key = ymKey(y, m0);
      return {
        key,
        label: `${MONTH_SHORT[m0]} ${y}`,
        cents: channelMap((c) => cells.get(`${key}|${c}`) ?? 0),
      };
    }),
    accounts,
  };
}

export const revenuePlanInputSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, "Pick a month."),
  /** Dollars as typed per channel; zero removes the target. */
  targets: z.partialRecord(
    z.enum(SALES_CHANNELS),
    z.coerce
      .number()
      .min(0, "A target can't be negative.")
      .max(100_000_000, "That looks too high for one month."),
  ),
});

/** Set one month's targets. Channels left out are unchanged; a zero removes the target. */
export async function setRevenuePlanMonth(ctx: StaffContext, input: unknown) {
  requirePermission(ctx, "acquisition.manage");
  const v = revenuePlanInputSchema.parse(input);
  const month = `${v.month}-01`;
  return getDb().transaction(async (tx) => {
    const before = await tx.select().from(s.revenuePlan).where(eq(s.revenuePlan.month, month));
    let changed = 0;
    for (const [channel, dollars] of Object.entries(v.targets) as [
      SalesChannel,
      number | undefined,
    ][]) {
      if (dollars === undefined) continue;
      const cents = Math.round(dollars * 100);
      const old = before.find((r) => r.channel === channel)?.cents ?? 0;
      if (old === cents) continue;
      const [row] =
        cents === 0
          ? await tx
              .delete(s.revenuePlan)
              .where(and(eq(s.revenuePlan.month, month), eq(s.revenuePlan.channel, channel)))
              .returning({ id: s.revenuePlan.id })
          : await tx
              .insert(s.revenuePlan)
              .values({ month, channel, cents, updatedByStaffId: ctx.staffId })
              .onConflictDoUpdate({
                target: [s.revenuePlan.month, s.revenuePlan.channel],
                set: { cents, updatedByStaffId: ctx.staffId },
              })
              .returning({ id: s.revenuePlan.id });
      changed++;
      await recordEvent(tx, {
        entityType: "revenue_plan",
        entityId: row!.id,
        type: "revenue_plan.set",
        ...actorFields(ctx),
        payload: { month: v.month, channel, fromCents: old, toCents: cents },
      });
    }
    return { changed };
  });
}

/** Which plan line a wholesale company's orders count towards. */
export async function setWholesaleAccountChannel(ctx: StaffContext, input: unknown) {
  requirePermission(ctx, "acquisition.manage");
  const v = z.object({ id: z.uuid(), channel: z.enum(SALES_CHANNELS) }).parse(input);
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .update(s.wholesaleAccounts)
      .set({ channel: v.channel })
      .where(eq(s.wholesaleAccounts.id, v.id))
      .returning();
    if (!row) throw notFound("Wholesale account");
    await recordEvent(tx, {
      entityType: "wholesale_account",
      entityId: row.id,
      type: "wholesale_account.channel_set",
      ...actorFields(ctx),
      payload: { name: row.name, channel: v.channel },
    });
    return row;
  });
}
