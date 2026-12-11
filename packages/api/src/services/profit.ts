/**
 * Profit report: revenue, product and fulfilment costs, gross profit, ad
 * spend and profit after ads, for a month and the five before it. Costs come
 * from `orderProfit` in the domain package, with unit costs from the
 * `unit_costs` table and shipping from what FedEx charged where we know it
 * (see shipping-costs.ts). Return shipping counts once the customer ships a
 * kit back, and lab work once it reaches the lab.
 */
import { emptyCostCounts, orderProfit, panelsForTestType, type CostBreakdown, type CostCounts, type Panel, type ProfitItem, type ProfitKit, type TestType } from "@petwealth/domain";
import { getDb, schema as s, sql } from "@petwealth/db";
import { z } from "zod";
import { requirePermission, type StaffContext } from "../context";
import { easternDate } from "./ad-spend";
import { easternMidnight, easternWallClock, monthKey, recentMonths, resolvePeriod } from "./report-periods";
import { loadCostBook } from "./unit-costs";

export const profitReportSchema = z.object({ month: z.string().optional().catch(undefined) });

const TREND_MONTHS = 6;
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const margin = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);
const per = (cents: number, n: number) => (n > 0 ? Math.round(cents / n) : null);

interface Totals extends CostBreakdown {
  orders: number;
  revenueCents: number;
  costCents: number;
  grossProfitCents: number;
  pendingCents: number;
  actualShipCents: number;
  counts: CostCounts;
}
const emptyTotals = (): Totals => ({
  orders: 0,
  revenueCents: 0,
  costCents: 0,
  grossProfitCents: 0,
  pendingCents: 0,
  actualShipCents: 0,
  productCents: 0,
  shipToCustomerCents: 0,
  returnShipCents: 0,
  labCents: 0,
  paymentFeeCents: 0,
  counts: emptyCostCounts(),
});
const SUMMED = ["revenueCents", "costCents", "grossProfitCents", "pendingCents", "actualShipCents", "productCents", "shipToCustomerCents", "returnShipCents", "labCents", "paymentFeeCents"] as const;
const add = (t: Totals, o: Record<(typeof SUMMED)[number], number> & { counts: CostCounts }) => {
  t.orders++;
  for (const k of SUMMED) t[k] += o[k];
  for (const k of Object.keys(t.counts) as (keyof CostCounts)[]) t.counts[k] += o.counts[k];
};

/**
 * What each cost line came to on average in a month, and what it's spread
 * over. Shipping uses only what FedEx charged where it priced any packages,
 * so it shows the real price rather than the estimate.
 */
function averageCosts(t: Totals) {
  const c = t.counts;
  const out = c.shipOutPricedOrders
    ? { cents: per(c.shipOutPricedCents, c.shipOutPricedOrders), basis: `FedEx price for ${c.shipOutPricedOrders.toLocaleString("en-US")} of ${t.orders.toLocaleString("en-US")} orders`, estimated: false }
    : { cents: per(t.shipToCustomerCents, t.orders), basis: "Estimate, no FedEx prices yet", estimated: true };
  const back = c.returnPricedUnits
    ? { cents: per(c.returnPricedCents, c.returnPricedUnits), basis: `FedEx price for ${c.returnPricedUnits.toLocaleString("en-US")} of ${c.returnUnits.toLocaleString("en-US")} kits sent back`, estimated: false }
    : { cents: per(t.returnShipCents, c.returnUnits), basis: c.returnUnits ? "Estimate, no FedEx prices yet" : "No kits sent back yet", estimated: c.returnUnits > 0 };
  return [
    { key: "product", label: "Kits (landed cost + air freight)", per: "kit sold", cents: per(t.productCents, c.unitsSold), basis: `${c.unitsSold.toLocaleString("en-US")} kits sold`, estimated: false },
    { key: "ship_out", label: "Shipping to customers", per: "order", ...out },
    { key: "return_ship", label: "Return shipping", per: "kit sent back", ...back },
    { key: "lab", label: "Lab processing", per: "test", cents: per(t.labCents, c.labRuns), basis: c.labRuns ? `${c.labRuns.toLocaleString("en-US")} tests run, reruns included` : "No kits at the lab yet", estimated: false },
    { key: "card_fee", label: "Card fees (estimated)", per: "card order", cents: per(t.paymentFeeCents, c.cardOrders), basis: `${c.cardOrders.toLocaleString("en-US")} orders paid by card`, estimated: true },
  ];
}
type MonthRow = { all: Totals; d2c: Totals; wholesale: Totals; firstOrders: Totals };
const emptyMonth = (): MonthRow => ({ all: emptyTotals(), d2c: emptyTotals(), wholesale: emptyTotals(), firstOrders: emptyTotals() });

export async function getProfitReport(ctx: StaffContext, input: unknown, now = new Date()) {
  requirePermission(ctx, "acquisition.view");
  const { month } = profitReportSchema.parse(input ?? {});
  const p = resolvePeriod(month, now);
  const w = easternWallClock(p.from);
  const trendFrom = easternMidnight(w.getUTCFullYear(), w.getUTCMonth() - (TREND_MONTHS - 1));
  const [a, b] = [trendFrom.toISOString(), p.to.toISOString()];
  const db = getDb();

  const inRange = sql`o.placed_at >= ${a}::timestamptz and o.placed_at < ${b}::timestamptz and o.status not in ('cancelled', 'refunded')`;
  const [book, orders, items, kits, firsts, spend, outbound] = await Promise.all([
    loadCostBook(),
    db.execute<{ id: string; source: string; subtotal: number; discount: number; shipping: number; total: number; placed_at: string }>(sql`
      select o.id, o.source, o.subtotal_cents as subtotal, o.discount_cents as discount, o.shipping_cents as shipping,
             o.total_cents as total, o.placed_at
      from ${s.orders} o where ${inRange}`),
    db.execute<{ id: string; order_id: string; quantity: number; unit_price: number; test_type: TestType }>(sql`
      select oi.id, oi.order_id, oi.quantity, oi.unit_price_cents as unit_price, p.test_type
      from ${s.orderItems} oi
      join ${s.orders} o on o.id = oi.order_id
      join ${s.products} p on p.id = oi.product_id
      where ${inRange}`),
    db.execute<{ order_id: string; order_item_id: string | null; panel: Panel; status: string; received: boolean; reruns: number; return_ship: number | null }>(sql`
      select k.order_id, k.order_item_id, k.panel, k.status, k.received_at is not null as received,
             coalesce((select sum(r.attempts) from ${s.rerunQueue} r where r.kit_id = k.id), 0)::int as reruns,
             -- This kit's share of its return mailer's cost: the latest one that shipped, split evenly across its kits.
             (select round(sh.cost_cents::numeric / (select count(*) from ${s.shipmentKits} x where x.shipment_id = sh.id))::int
                from ${s.shipmentKits} sk join ${s.shipments} sh on sh.id = sk.shipment_id
                where sk.kit_id = k.id and sh.direction = 'return' and sh.status in ('in_transit', 'delivered')
                order by sh.created_at desc limit 1) as return_ship
      from ${s.kits} k
      join ${s.orders} o on o.id = k.order_id
      where ${inRange}`),
    // Each customer's first order, as the Acquisition page counts new customers.
    db.execute<{ id: string }>(sql`
      select f.id from (
        select distinct on (o.customer_id) o.id, o.source, o.placed_at
        from ${s.orders} o
        where o.source <> 'wholesale' and o.status not in ('cancelled', 'refunded')
          and o.customer_id in (select o.customer_id from ${s.orders} o where ${inRange})
        order by o.customer_id, o.placed_at, o.number
      ) f
      where f.source = 'shopify' and f.placed_at >= ${a}::timestamptz and f.placed_at < ${b}::timestamptz`),
    db.execute<{ m: string; spend: number }>(sql`
      select to_char(date, 'YYYY-MM') as m, sum(spend_cents)::int as spend
      from ${s.adSpendDaily}
      where date >= ${easternDate(trendFrom)} and date <= ${easternDate(new Date(p.to.getTime() - 1))}
      group by 1`),
    // What sending each order out cost, known only when FedEx priced every outbound shipment for it.
    db.execute<{ order_id: string; cents: number; all_known: boolean }>(sql`
      select sh.order_id, coalesce(sum(sh.cost_cents), 0)::int as cents, bool_and(sh.cost_cents is not null) as all_known
      from ${s.shipments} sh
      join ${s.orders} o on o.id = sh.order_id
      where sh.direction = 'outbound' and sh.status not in ('voided', 'failed') and ${inRange}
      group by sh.order_id`),
  ]);

  const itemsByOrder = new Map<string, ProfitItem[]>();
  for (const i of items) {
    const list = itemsByOrder.get(i.order_id) ?? [];
    list.push({ id: i.id, testType: i.test_type, quantity: Number(i.quantity), unitPriceCents: Number(i.unit_price) });
    itemsByOrder.set(i.order_id, list);
  }
  const kitsByOrder = new Map<string, ProfitKit[]>();
  for (const k of kits) {
    const list = kitsByOrder.get(k.order_id) ?? [];
    list.push({
      orderItemId: k.order_item_id,
      panel: k.panel,
      returned: Boolean(k.received),
      pending: !k.received && k.status !== "cancelled" && k.status !== "closed",
      reruns: Number(k.reruns),
      returnShipCents: k.return_ship == null ? null : Number(k.return_ship),
    });
    kitsByOrder.set(k.order_id, list);
  }
  const firstOrderIds = new Set(firsts.map((f) => f.id));
  const spendByMonth = new Map(spend.map((r) => [r.m, Number(r.spend)]));
  const outboundByOrder = new Map(outbound.map((r) => [r.order_id, r.all_known ? Number(r.cents) : null]));

  const months = new Map<string, MonthRow>();
  const productRows = new Map<TestType, { units: number; revenueCents: number; costCents: number }>();
  for (const o of orders) {
    const placedAt = new Date(o.placed_at);
    const m = monthKey(placedAt);
    const row = months.get(m) ?? emptyMonth();
    months.set(m, row);
    const r = orderProfit({
      placedAt,
      subtotalCents: Number(o.subtotal),
      discountCents: Number(o.discount),
      shippingCents: Number(o.shipping),
      totalCents: Number(o.total),
      cardFee: o.source === "shopify",
      items: itemsByOrder.get(o.id) ?? [],
      kits: kitsByOrder.get(o.id) ?? [],
      outboundShipCents: outboundByOrder.get(o.id) ?? null,
    }, book);
    add(row.all, r);
    add(o.source === "wholesale" ? row.wholesale : row.d2c, r);
    if (firstOrderIds.has(o.id)) add(row.firstOrders, r);
    if (m === p.month) {
      for (const l of r.items) {
        const pr = productRows.get(l.testType) ?? { units: 0, revenueCents: 0, costCents: 0 };
        pr.units += l.units;
        pr.revenueCents += l.revenueCents;
        pr.costCents += l.costCents;
        productRows.set(l.testType, pr);
      }
    }
  }

  const summarize = (key: string) => {
    const row = months.get(key) ?? emptyMonth();
    const adSpendCents = spendByMonth.get(key) ?? 0;
    const newCustomers = row.firstOrders.orders;
    const cacCents = per(adSpendCents, newCustomers);
    const firstOrderProfit = per(row.firstOrders.grossProfitCents, newCustomers);
    return {
      ...row.all,
      averageCosts: averageCosts(row.all),
      grossMarginPct: margin(row.all.grossProfitCents, row.all.revenueCents),
      adSpendCents,
      profitAfterAdsCents: row.all.grossProfitCents - adSpendCents,
      marginAfterAdsPct: margin(row.all.grossProfitCents - adSpendCents, row.all.revenueCents),
      profitPerOrderCents: per(row.all.grossProfitCents - adSpendCents, row.all.orders),
      /** Share of shipping (both ways) that is what FedEx charged rather than the estimate. */
      shippingActualPct: margin(row.all.actualShipCents, row.all.shipToCustomerCents + row.all.returnShipCents),
      newCustomers,
      cacCents,
      /** Average gross profit of a new customer's first order, before ads. */
      firstOrderProfitCents: firstOrderProfit,
      /** What a new customer's first order leaves after paying back what ads cost per new customer. */
      firstOrderAfterCacCents: firstOrderProfit != null && cacCents != null ? firstOrderProfit - cacCents : null,
      channels: (["d2c", "wholesale"] as const).map((k) => ({
        key: k,
        label: k === "d2c" ? "Direct to consumer" : "Wholesale",
        orders: row[k].orders,
        revenueCents: row[k].revenueCents,
        grossProfitCents: row[k].grossProfitCents,
        grossMarginPct: margin(row[k].grossProfitCents, row[k].revenueCents),
      })),
    };
  };

  const trendKeys = Array.from({ length: TREND_MONTHS }, (_, i) => monthKey(easternMidnight(w.getUTCFullYear(), w.getUTCMonth() - (TREND_MONTHS - 1) + i)));
  const PRODUCT_ORDER: TestType[] = ["complete", "fecal", "oral", "respiratory"];

  return {
    period: { month: p.month, monthLabel: p.monthLabel, label: p.label, isPartial: p.isPartial },
    months: recentMonths(now),
    current: summarize(p.month),
    products: PRODUCT_ORDER.filter((t) => productRows.has(t)).map((t) => {
      const r = productRows.get(t)!;
      return {
        testType: t,
        panels: panelsForTestType(t).length,
        ...r,
        grossProfitCents: r.revenueCents - r.costCents,
        grossMarginPct: margin(r.revenueCents - r.costCents, r.revenueCents),
      };
    }),
    trend: trendKeys.map((k) => {
      const t = summarize(k);
      return {
        month: k,
        label: MONTH_SHORT[Number(k.slice(5)) - 1]!,
        revenueCents: t.revenueCents,
        grossProfitCents: t.grossProfitCents,
        adSpendCents: t.adSpendCents,
        profitAfterAdsCents: t.profitAfterAdsCents,
        marginAfterAdsPct: t.marginAfterAdsPct,
        pendingCents: t.pendingCents,
      };
    }),
    /** Unit costs the report needed but the Costs page doesn't have yet (counted as $0). */
    missingCosts: [...book.missing].sort(),
    generatedAt: now.toISOString(),
  };
}

export type ProfitReport = Awaited<ReturnType<typeof getProfitReport>>;
