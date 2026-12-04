import { PANELS, type Panel } from "@petwealth/domain";
import { and, count, eq, getDb, gte, inArray, lt, ne, schema as s, sql } from "@petwealth/db";
import { z } from "zod";
import { requirePermission, type StaffContext } from "../context";
import { kitsOrderedByPanel } from "./kits-ordered";
import { PROMISE_HOURS, binTurnarounds, median, pctChange, recentMonths, resolvePeriod, weekBuckets } from "./report-periods";

export const monthlyReportSchema = z.object({
  month: z.string().optional().catch(undefined),
});

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const SOURCE_LABEL: Record<string, string> = { shopify: "Shopify", wholesale: "Wholesale", manual: "Manual", legacy: "Legacy" };

export type AttentionTone = "nudge" | "check" | "escalated" | "ready" | "retry";
export interface AttentionItem {
  key: string;
  n: number;
  title: string;
  detail: string;
  tone: AttentionTone;
  href?: string;
  cta?: string;
}

const iso = (d: Date) => d.toISOString();
const num = (v: unknown) => (v == null ? null : Number(v));

/**
 * The default monthly report: the kit journey from order to answer, demand,
 * lab turnaround, what results show, and what is stuck right now. Reads the
 * same tables as the list pages and the dashboard.
 */
export async function getMonthlyReport(ctx: StaffContext, input: unknown, now = new Date()) {
  requirePermission(ctx, "dashboard.view");
  const { month } = monthlyReportSchema.parse(input ?? {});
  const p = resolvePeriod(month, now);
  const db = getDb();

  const orderTotals = (a: Date, b: Date) =>
    db
      .select({ n: count(), revenue: sql<number>`coalesce(sum(${s.orders.totalCents}), 0)::int` })
      .from(s.orders)
      .where(and(gte(s.orders.placedAt, a), lt(s.orders.placedAt, b), ne(s.orders.status, "refunded")));
  const kitsOrdered = kitsOrderedByPanel;
  const newCustomers = (a: Date, b: Date) =>
    db.select({ n: count() }).from(s.customers).where(and(gte(s.customers.createdAt, a), lt(s.customers.createdAt, b)));
  const weeklyRevenue = (a: Date, b: Date) =>
    db.execute<{ w: number; revenue: number }>(sql`
      select floor(((o.placed_at at time zone 'America/New_York')::date - (${iso(a)}::timestamptz at time zone 'America/New_York')::date) / 7.0)::int as w,
             coalesce(sum(o.total_cents), 0)::int as revenue
      from ${s.orders} o
      where o.placed_at >= ${iso(a)}::timestamptz and o.placed_at < ${iso(b)}::timestamptz and o.status <> 'refunded'
      group by 1`);
  // One row per kit whose result was released in the window: its latest health status and
  // the hours from arriving at the lab to its first release (re-releases don't reset the clock).
  const releasedKits = (a: Date, b: Date) =>
    db.execute<{ panel: Panel; pet_id: string | null; health: string | null; hours: number | null }>(sql`
      select k.panel, k.pet_id,
             (array_agg(lr.health_status order by lr.released_at desc))[1]::text as health,
             extract(epoch from (min(lr.released_at) - k.received_at)) / 3600 as hours
      from ${s.labResults} lr
      join ${s.kits} k on k.id = lr.kit_id
      where lr.released_at >= ${iso(a)}::timestamptz and lr.released_at < ${iso(b)}::timestamptz
        and lr.status <> 'discarded'
      group by k.id`);
  // Wholesale kits are counted from the order's items; they never ship to a pet parent, so the journey leaves them out.
  const wholesaleKits = (a: Date, b: Date) =>
    db.execute<{ n: number }>(sql`
      select coalesce(sum(oi.quantity), 0)::int as n
      from ${s.orders} o join ${s.orderItems} oi on oi.order_id = o.id
      where o.source = 'wholesale' and o.status not in ('refunded', 'cancelled')
        and o.placed_at >= ${iso(a)}::timestamptz and o.placed_at < ${iso(b)}::timestamptz
        and not exists (select 1 from ${s.kits} k where k.order_id = o.id)`);
  const staleKits = (status: "delivered" | "in_transit", days: number) =>
    db
      .select({
        n: count(),
        oldest: sql<Date | null>`min(${s.kits.statusChangedAt})`.mapWith(s.kits.statusChangedAt),
      })
      .from(s.kits)
      .where(and(eq(s.kits.status, status), lt(s.kits.statusChangedAt, new Date(now.getTime() - days * DAY))));

  const [
    [cur], [prev], kitRows, prevKitRows, [custCur], [custPrev], weeksCur, weeksPrev, channelRows,
    [journeyRow], released, releasedPrev, [rerunsCur], [receivedCur], [batchesCur],
    [deliveredStale], [transitStale], reruns, [pendingReview], [failedNotes], [wholesaleKitsCur],
  ] = await Promise.all([
    orderTotals(p.from, p.to),
    orderTotals(p.prevFrom, p.prevTo),
    kitsOrdered(p.from, p.to),
    kitsOrdered(p.prevFrom, p.prevTo),
    newCustomers(p.from, p.to),
    newCustomers(p.prevFrom, p.prevTo),
    weeklyRevenue(p.from, p.to),
    weeklyRevenue(p.prevFrom, p.prevTo),
    db
      .select({ source: s.orders.source, n: count(), revenue: sql<number>`coalesce(sum(${s.orders.totalCents}), 0)::int` })
      .from(s.orders)
      .where(and(gte(s.orders.placedAt, p.from), lt(s.orders.placedAt, p.to), ne(s.orders.status, "refunded")))
      .groupBy(s.orders.source),
    // Cohort: kits from orders placed this period, and how far each has got so far.
    // Ordered-set aggregates skip nulls, so each median only counts kits that reached both steps.
    db.execute<Record<string, number | string | null>>(sql`
      select count(*)::int as ordered,
             count(k.shipped_at)::int as shipped,
             count(k.activated_at)::int as activated,
             count(k.received_at)::int as received,
             count(k.completed_at)::int as released,
             percentile_cont(0.5) within group (order by extract(epoch from (k.shipped_at - o.placed_at))) / 3600 as h_shipped,
             percentile_cont(0.5) within group (order by extract(epoch from (k.activated_at - k.shipped_at))) / 3600 as h_activated,
             percentile_cont(0.5) within group (order by extract(epoch from (k.received_at - k.activated_at))) / 3600 as h_received,
             percentile_cont(0.5) within group (order by extract(epoch from (k.completed_at - k.received_at))) / 3600 as h_released,
             percentile_cont(0.5) within group (order by extract(epoch from (k.completed_at - o.placed_at))) / 3600 as h_total
      from ${s.kits} k
      join ${s.orders} o on o.id = k.order_id
      where o.placed_at >= ${iso(p.from)}::timestamptz and o.placed_at < ${iso(p.to)}::timestamptz
        and o.status <> 'refunded' and k.status <> 'cancelled'`),
    releasedKits(p.from, p.to),
    releasedKits(p.prevFrom, p.prevTo),
    db
      .select({ n: count() })
      .from(s.events)
      .where(and(eq(s.events.type, "lab_result.rerun"), gte(s.events.occurredAt, p.from), lt(s.events.occurredAt, p.to))),
    db.select({ n: count() }).from(s.kits).where(and(gte(s.kits.receivedAt, p.from), lt(s.kits.receivedAt, p.to))),
    db.select({ n: count() }).from(s.labBatches).where(and(gte(s.labBatches.releasedAt, p.from), lt(s.labBatches.releasedAt, p.to))),
    staleKits("delivered", 14),
    staleKits("in_transit", 7),
    db
      .select({ status: s.rerunQueue.status, n: count() })
      .from(s.rerunQueue)
      .where(inArray(s.rerunQueue.status, ["active", "escalated"]))
      .groupBy(s.rerunQueue.status),
    db.select({ n: count() }).from(s.labResults).where(eq(s.labResults.status, "pending")),
    db
      .select({ n: count() })
      .from(s.notifications)
      .where(and(eq(s.notifications.status, "failed"), gte(s.notifications.createdAt, new Date(now.getTime() - 7 * DAY)))),
    wholesaleKits(p.from, p.to),
  ]);

  // ── Headline and KPIs ──
  const kpi = (value: number, prevValue: number) => ({ value, prev: prevValue, changePct: pctChange(value, prevValue) });
  const sumN = (rows: { n: number }[]) => rows.reduce((total, r) => total + r.n, 0);
  const releasedRows = [...released];
  const releasedPrevRows = [...releasedPrev];
  const validHours = (rows: { hours: number | null }[]) =>
    rows.map((r) => num(r.hours)).filter((h): h is number => h != null && h >= 0);
  const hours = validHours(releasedRows);
  const onTimeN = hours.filter((h) => h <= PROMISE_HOURS).length;

  // ── Kit journey ──
  const j = journeyRow ?? {};
  const rawSteps = [
    { key: "ordered", label: "Ordered", n: Number(j.ordered ?? 0), medianHours: null },
    { key: "shipped", label: "Shipped", n: Number(j.shipped ?? 0), medianHours: num(j.h_shipped) },
    { key: "activated", label: "Activated", n: Number(j.activated ?? 0), medianHours: num(j.h_activated) },
    { key: "received", label: "At the lab", n: Number(j.received ?? 0), medianHours: num(j.h_received) },
    { key: "released", label: "Results released", n: Number(j.released ?? 0), medianHours: num(j.h_released) },
  ];
  const steps = rawSteps.map((st, i) => {
    const before = rawSteps[i - 1];
    return { ...st, ratePct: before?.n ? Math.round((st.n / before.n) * 100) : null };
  });
  let biggestDrop: { from: string; to: string; lost: number } | null = null;
  for (let i = 1; i < steps.length; i++) {
    const lost = steps[i - 1]!.n - steps[i]!.n;
    if (lost > (biggestDrop?.lost ?? 0)) biggestDrop = { from: steps[i - 1]!.label, to: steps[i]!.label, lost };
  }

  // ── Demand ──
  const byWeek = (rows: Iterable<{ w: number; revenue: number }>) => new Map([...rows].map((r) => [Number(r.w), Number(r.revenue)]));
  const curWeeks = byWeek(weeksCur);
  const prevWeeks = byWeek(weeksPrev);
  const weeks = weekBuckets(p.from, p.to).map((b, i) => ({
    label: b.label,
    /** A short final week, or the week still running. */
    isPartial: b.to.getTime() - b.from.getTime() < WEEK || b.to.getTime() === now.getTime(),
    revenueCents: curWeeks.get(i) ?? 0,
    // The same days of the month before; nothing to compare past the end of a shorter month.
    prevRevenueCents: p.prevFrom.getTime() + i * WEEK < p.prevTo.getTime() ? (prevWeeks.get(i) ?? 0) : null,
  }));
  const revenueTotal = cur?.revenue ?? 0;
  const wholesaleRow = channelRows.find((r) => r.source === "wholesale");
  const channels = channelRows
    .map((r) => ({
      source: r.source,
      label: SOURCE_LABEL[r.source] ?? r.source,
      orders: r.n,
      revenueCents: r.revenue,
      sharePct: revenueTotal ? Math.round((r.revenue / revenueTotal) * 100) : 0,
    }))
    .sort((a, b) => b.revenueCents - a.revenueCents);
  const kitsByTest = PANELS.map((panel) => ({
    panel,
    dog: kitRows.find((r) => r.panel === panel && r.species === "dog")?.n ?? 0,
    cat: kitRows.find((r) => r.panel === panel && r.species === "cat")?.n ?? 0,
  }));

  // ── What results show ──
  const outcomes = PANELS.map((panel) => {
    const rows = releasedRows.filter((r) => r.panel === panel);
    const by = (h: string) => rows.filter((r) => r.health === h).length;
    return { panel, n: rows.length, clean: by("clean"), needsAttention: by("needs_attention"), critical: by("critical") };
  });

  // ── Needs a look (live, whichever month is selected) ──
  const fmtDay = (d: Date | null) => (d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "");
  const rerunActive = reruns.find((r) => r.status === "active")?.n ?? 0;
  const rerunEscalated = reruns.find((r) => r.status === "escalated")?.n ?? 0;
  const candidates: AttentionItem[] = [
    {
      key: "delivered-not-activated",
      n: deliveredStale?.n ?? 0,
      title: "Delivered, not activated after 14 days",
      detail: `Oldest delivered ${fmtDay(deliveredStale?.oldest ?? null)}`,
      tone: "nudge",
      href: "/kits?status=delivered",
      cta: "View kits",
    },
    {
      key: "in-transit-to-lab",
      n: transitStale?.n ?? 0,
      title: "On the way to the lab for over 7 days",
      detail: `In transit since ${fmtDay(transitStale?.oldest ?? null)} at the oldest`,
      tone: "check",
      href: "/kits?status=in_transit",
      cta: "View kits",
    },
    {
      key: "reruns",
      n: rerunActive + rerunEscalated,
      title: "Samples waiting on a rerun",
      detail: rerunEscalated ? `${rerunEscalated} escalated after three tries` : "None escalated",
      tone: rerunEscalated ? "escalated" : "check",
      href: "/kits?status=rerun",
      cta: "View kits",
    },
    {
      key: "pending-review",
      n: pendingReview?.n ?? 0,
      title: "Lab results waiting on review",
      detail: "Uploaded, not yet released to pet parents",
      tone: "ready",
      href: "/lab-results",
      cta: "Review results",
    },
    {
      key: "failed-notifications",
      n: failedNotes?.n ?? 0,
      title: "Messages that failed to send",
      detail: "Email and SMS in the last 7 days",
      tone: "retry",
    },
  ];
  const attention = candidates.filter((a) => a.n > 0).sort((a, b) => b.n - a.n);

  return {
    period: {
      month: p.month,
      monthLabel: p.monthLabel,
      label: p.label,
      prevLabel: p.prevLabel,
      prevMonthLabel: p.prevMonthLabel,
      isPartial: p.isPartial,
    },
    months: recentMonths(now),
    headline: {
      pets: new Set(releasedRows.map((r) => r.pet_id).filter(Boolean)).size,
      results: releasedRows.length,
      resultsChangePct: pctChange(releasedRows.length, releasedPrevRows.length),
    },
    // Revenue, orders and kits include wholesale orders; `wholesale` says how much of each is wholesale.
    kpis: {
      revenueCents: { ...kpi(revenueTotal, prev?.revenue ?? 0), wholesale: wholesaleRow?.revenue ?? 0 },
      orders: { ...kpi(cur?.n ?? 0, prev?.n ?? 0), wholesale: wholesaleRow?.n ?? 0 },
      kits: { ...kpi(sumN(kitRows), sumN(prevKitRows)), wholesale: Number(wholesaleKitsCur?.n ?? 0) },
      newCustomers: kpi(custCur?.n ?? 0, custPrev?.n ?? 0),
    },
    journey: { steps, biggestDrop, medianOrderToResultHours: num(j.h_total) },
    weeks,
    channels,
    kitsByTest,
    lab: {
      released: releasedRows.length,
      timed: hours.length,
      bins: binTurnarounds(hours),
      medianHours: median(hours),
      prevMedianHours: median(validHours(releasedPrevRows)),
      onTimeN,
      onTimePct: hours.length ? Math.round((onTimeN / hours.length) * 100) : null,
      reruns: rerunsCur?.n ?? 0,
      receivedAtLab: receivedCur?.n ?? 0,
      rerunRatePct: receivedCur?.n ? Math.round(((rerunsCur?.n ?? 0) / receivedCur.n) * 1000) / 10 : null,
      batchesReleased: batchesCur?.n ?? 0,
    },
    outcomes,
    attention,
    generatedAt: now.toISOString(),
  };
}

export type MonthlyReport = Awaited<ReturnType<typeof getMonthlyReport>>;
