import { IN_PROGRESS_STATUSES, KIT_STATUSES, type KitStatus, type Panel, type Species } from "@petwealth/domain";
import { and, count, getDb, gte, inArray, lt, ne, schema as s, sql } from "@petwealth/db";
import { z } from "zod";
import { requirePermission, type StaffContext } from "../context";
import { kitsOrderedByPanel } from "./kits-ordered";
import { REPORT_TIME_ZONE, dayRangeLabel, easternMidnight, easternWallClock, monthKey, resolvePeriod } from "./report-periods";

export const DASHBOARD_RANGES = ["this_month", "last_month", "yesterday", "7", "30", "90", "365", "custom"] as const;
export type DashboardRange = (typeof DASHBOARD_RANGES)[number];

export const dashboardRangeSchema = z.object({
  /** Yesterday or a calendar month (US Eastern), a rolling window in days, or "custom" with `from` and `to`. Default: this month. */
  range: z.enum(DASHBOARD_RANGES).optional().catch(undefined),
  /** First and last day (YYYY-MM-DD, US Eastern, both included) when range is "custom". */
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  /** Older form, still accepted by the API and assistant: a rolling window. */
  days: z.coerce
    .number()
    .refine((d) => [7, 30, 90, 365].includes(d))
    .optional()
    .catch(undefined),
});

const DAY = 86_400_000;
/** Average order value of consumer orders: wholesale orders are a different kind of sale and would skew it. */
const aov = (r: { consumerRevenue: number; paid: number } | undefined) =>
  r && Number(r.paid) > 0 ? Math.round(Number(r.consumerRevenue) / Number(r.paid)) : 0;
const pctChange = (cur: number, prev: number) => (prev === 0 ? null : Math.round(((cur - prev) / prev) * 100));

export interface DashboardPeriod {
  range: DashboardRange;
  label: string;
  dates: string;
  compareLabel: string;
  from: Date;
  to: Date;
  prevFrom: Date;
  prevTo: Date;
  bucket: "hour" | "day" | "week" | "month";
}

/** "2026-12-05": the Eastern calendar day `d` falls on. */
const dayKey = (d: Date) => easternWallClock(d).toISOString().slice(0, 10);
/** Midnight Eastern at the start of a YYYY-MM-DD day, `plus` days later. */
const dayStart = (day: string, plus = 0) => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return easternMidnight(y, m - 1, d + plus);
};

/** "Dec 3", "Dec 3-9" or "Nov 28 to Dec 4", with years when the days aren't all in this year. */
function daysLabel(from: Date, to: Date, now: Date) {
  const [a, b] = [dayKey(from), dayKey(new Date(to.getTime() - 1))];
  const year = dayKey(now).slice(0, 4);
  const showYear = a.slice(0, 4) !== year || b.slice(0, 4) !== year;
  if (a.slice(0, 7) === b.slice(0, 7)) return `${dayRangeLabel(from, to)}${showYear ? `, ${a.slice(0, 4)}` : ""}`;
  const one = (d: Date, key: string) => `${dayLabel(d)}${showYear ? `, ${key.slice(0, 4)}` : ""}`;
  return `${one(from, a)} to ${one(new Date(to.getTime() - 1), b)}`;
}

/**
 * Whole Eastern calendar days, both ends included, compared with the same
 * number of days just before. A range that includes today stops at now, and its
 * comparison stops at the same time of day.
 */
function calendarDays(first: string, last: string, now: Date) {
  const days = Math.round((Date.parse(last) - Date.parse(first)) / DAY) + 1;
  const from = dayStart(first);
  const end = dayStart(last, 1);
  const isPartial = now < end;
  const to = isPartial ? now : end;
  const prevFrom = dayStart(first, -days);
  const prevTo = isPartial ? new Date(Math.min(from.getTime(), prevFrom.getTime() + (to.getTime() - from.getTime()))) : from;
  return {
    dates: daysLabel(from, to, now),
    compareLabel: daysLabel(prevFrom, prevTo, now),
    from,
    to,
    prevFrom,
    prevTo,
    // A single day has one daily point, which draws no line, so it goes by hour.
    bucket: days === 1 ? ("hour" as const) : days <= 31 ? ("day" as const) : days <= 90 ? ("week" as const) : ("month" as const),
  };
}

/**
 * The period a range covers, and the one it is compared with. `to` is exclusive.
 * A custom range with a missing date, or one entirely in the future, falls back to this month.
 */
export function dashboardPeriod(range: DashboardRange, now: Date, custom: { from?: string; to?: string } = {}): DashboardPeriod {
  if (range === "yesterday") {
    const day = dayKey(todayWindow(now).prevFrom);
    return { range, label: "Yesterday", ...calendarDays(day, day, now) };
  }
  if (range === "custom") {
    const today = dayKey(now);
    const [first, last] = [custom.from, custom.to].sort(); // either order; YYYY-MM-DD sorts by date
    if (!first || !last || first > today) return dashboardPeriod("this_month", now);
    const p = calendarDays(first, last > today ? today : last, now);
    return { range, label: p.dates, ...p };
  }
  if (range === "this_month" || range === "last_month") {
    const thisMonth = resolvePeriod(undefined, now);
    const p = range === "this_month" ? thisMonth : resolvePeriod(monthKey(thisMonth.prevFrom), now);
    return {
      range,
      label: range === "this_month" ? "This month" : "Last month",
      dates: p.label,
      compareLabel: p.prevLabel,
      from: p.from,
      to: p.to,
      prevFrom: p.prevFrom,
      prevTo: p.prevTo,
      bucket: "day" as const,
    };
  }
  const days = Number(range);
  const from = new Date(now.getTime() - days * DAY);
  const prevFrom = new Date(from.getTime() - days * DAY);
  return {
    range,
    label: days === 365 ? "Last 12 months" : `Last ${days} days`,
    dates: `${dayLabel(from)} to ${dayLabel(now)}`,
    compareLabel: `previous ${days === 365 ? "12 months" : `${days} days`}`,
    from,
    to: now,
    prevFrom,
    prevTo: from,
    bucket: days <= 7 ? ("day" as const) : days <= 90 ? ("week" as const) : ("month" as const),
  };
}
/**
 * Today so far (Eastern calendar day, up to now), compared with yesterday up
 * to the same time of day, so a morning never reads as "down" against a full day.
 */
export function todayWindow(now: Date) {
  const w = easternWallClock(now);
  const from = easternMidnight(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate());
  const prevFrom = easternMidnight(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate() - 1);
  // Days can be 23 or 25 hours long around daylight saving, so offset by the time elapsed today.
  return { from, to: now, prevFrom, prevTo: new Date(prevFrom.getTime() + (now.getTime() - from.getTime())) };
}

const dayLabel = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: REPORT_TIME_ZONE });

/**
 * Every number on the dashboard is computed here, from the same tables the
 * list pages read — so the dashboard and the lists can never disagree.
 */
export async function getDashboard(ctx: StaffContext, input: unknown) {
  requirePermission(ctx, "dashboard.view");
  const q = dashboardRangeSchema.parse(input ?? {});
  const now = new Date();
  const period = dashboardPeriod(q.range ?? (q.days ? (String(q.days) as DashboardRange) : "this_month"), now, q);
  const { from, to, prevFrom, prevTo, bucket } = period;
  const db = getDb();

  // Orders, revenue and kits include wholesale orders; average order value doesn't (see `aov`).
  const isWholesale = sql`${s.orders.source} = 'wholesale'`;
  const ordersIn = (a: Date, b: Date) =>
    db
      .select({
        n: count(),
        revenue: sql<number>`coalesce(sum(${s.orders.totalCents}), 0)::int`,
        wholesale: sql<number>`count(*) filter (where ${isWholesale})::int`,
        wholesaleRevenue: sql<number>`coalesce(sum(${s.orders.totalCents}) filter (where ${isWholesale}), 0)::int`,
        consumerRevenue: sql<number>`coalesce(sum(${s.orders.totalCents}) filter (where not ${isWholesale}), 0)::int`,
        // Free orders (samples, $0 Faire) would drag the average down, so AOV counts paid orders only.
        paid: sql<number>`count(*) filter (where ${s.orders.totalCents} > 0 and not ${isWholesale})::int`,
      })
      .from(s.orders)
      .where(and(gte(s.orders.placedAt, a), lt(s.orders.placedAt, b), ne(s.orders.status, "refunded")));
  const customersIn = (a: Date, b: Date) =>
    db.select({ n: count() }).from(s.customers).where(and(gte(s.customers.createdAt, a), lt(s.customers.createdAt, b)));

  const today = todayWindow(now);
  const [[cur], [prev], [todayRow], [yesterdayRow], [newCust], [prevCust], [allCust], [inProgress], pipelineRows, series, byPanel] =
    await Promise.all([
      ordersIn(from, to),
      ordersIn(prevFrom, prevTo),
      ordersIn(today.from, today.to),
      ordersIn(today.prevFrom, today.prevTo),
      customersIn(from, to),
      customersIn(prevFrom, prevTo),
      db.select({ n: count() }).from(s.customers),
      db.select({ n: count() }).from(s.kits).where(inArray(s.kits.status, [...IN_PROGRESS_STATUSES])),
      db.select({ status: s.kits.status, n: count() }).from(s.kits).groupBy(s.kits.status),
      // Buckets on Eastern hours, calendar days, weeks and months, like the Reports page.
      db.execute<{ bucket: string; orders: number; revenue: number }>(sql`
        select to_char(b.bucket, ${bucket === "hour" ? 'YYYY-MM-DD"T"HH24:MI' : "YYYY-MM-DD"}) as bucket,
               count(o.id)::int as orders,
               coalesce(sum(o.total_cents), 0)::int as revenue
        from generate_series(date_trunc(${bucket}, ${from.toISOString()}::timestamptz at time zone ${REPORT_TIME_ZONE}),
                             date_trunc(${bucket}, ${new Date(to.getTime() - 1).toISOString()}::timestamptz at time zone ${REPORT_TIME_ZONE}),
                             ${`1 ${bucket}`}::interval) as b(bucket)
        left join ${s.orders} o
          on date_trunc(${bucket}, o.placed_at at time zone ${REPORT_TIME_ZONE}) = b.bucket and o.status <> 'refunded'
          and o.placed_at >= ${from.toISOString()}::timestamptz and o.placed_at < ${to.toISOString()}::timestamptz -- partial edges; totals equal the KPI
        group by b.bucket order by b.bucket`),
      // Kits in the same orders the Orders KPI counts (old-app orders count their items), so "N kits in M orders" adds up.
      kitsOrderedByPanel(from, to),
    ]);

  const pipeline = Object.fromEntries(KIT_STATUSES.map((st) => [st, 0])) as Record<KitStatus, number>;
  for (const r of pipelineRows) pipeline[r.status] = r.n;
  const kitsInRange = byPanel.reduce((sum, r) => sum + r.n, 0);

  return {
    range: {
      range: period.range,
      label: period.label,
      /** "Nov 1-30, 2026" or "Nov 1 to Dec 1" */
      dates: period.dates,
      /** What the % changes compare with: "Oct 1-31", "previous 30 days" */
      compareLabel: period.compareLabel,
      from: from.toISOString(),
      to: to.toISOString(),
      /** First and last Eastern day covered, and today, as YYYY-MM-DD: what the date picker shows. */
      firstDay: dayKey(from),
      lastDay: dayKey(new Date(to.getTime() - 1)),
      today: dayKey(now),
      bucket,
    },
    kpis: {
      /** Includes wholesale orders (`wholesale` of them). */
      orders: { value: cur?.n ?? 0, kits: kitsInRange, wholesale: Number(cur?.wholesale ?? 0), changePct: pctChange(cur?.n ?? 0, prev?.n ?? 0) },
      /** Includes wholesale orders (`wholesaleCents` of it). */
      revenueCents: {
        value: cur?.revenue ?? 0,
        wholesaleCents: Number(cur?.wholesaleRevenue ?? 0),
        changePct: pctChange(cur?.revenue ?? 0, prev?.revenue ?? 0),
      },
      /**
       * Today so far (US Eastern), whatever the range. `value` includes wholesale.
       * The comparison with yesterday up to the same time leaves wholesale out on
       * both sides: a wholesale order has a date but no time, so it always falls
       * inside "yesterday by now" and one large order would swamp the change.
       */
      todayRevenueCents: {
        value: todayRow?.revenue ?? 0,
        wholesaleCents: Number(todayRow?.wholesaleRevenue ?? 0),
        orders: todayRow?.n ?? 0,
        /** Consumer (non-wholesale) revenue yesterday up to this time of day. */
        yesterdaySoFar: Number(yesterdayRow?.consumerRevenue ?? 0),
        yesterdayWholesaleCents: Number(yesterdayRow?.wholesaleRevenue ?? 0),
        changePct: pctChange(Number(todayRow?.consumerRevenue ?? 0), Number(yesterdayRow?.consumerRevenue ?? 0)),
      },
      /** Average order value of consumer (non-wholesale) orders: their revenue / paid orders, in cents. */
      aovCents: { value: aov(cur), paidOrders: Number(cur?.paid ?? 0), changePct: aov(prev) ? pctChange(aov(cur), aov(prev)) : null },
      customers: { value: allCust?.n ?? 0, newInRange: newCust?.n ?? 0, changePct: pctChange(newCust?.n ?? 0, prevCust?.n ?? 0) },
      inProgressKits: { value: inProgress?.n ?? 0 },
    },
    pipeline,
    series: [...series].map((r) => ({ bucket: r.bucket, orders: Number(r.orders), revenueCents: Number(r.revenue) })),
    kitsByPanel: byPanel as { species: Species; panel: Panel; n: number }[],
  };
}
