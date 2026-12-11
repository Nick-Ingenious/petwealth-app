/**
 * What a kit costs us, and what an order earns after those costs. Pure: the
 * profit report feeds it orders, their items and kits, and the cost book.
 *
 * Unit costs live in the database (admin Costs page), not here, because the
 * repo is public. Each cost applies to orders placed on or after its
 * effective date, so a price change is a new entry and older months keep the
 * cost they had.
 *
 * Shipping uses what FedEx actually charged where we know it (each shipment's
 * cost, split evenly across the kits inside), and the unit cost estimate
 * where we don't. Return shipping counts once the customer ships the kit
 * back and FedEx has priced that mailer (that's when FedEx charges us), or
 * at the estimate once the kit reaches the lab. Lab processing counts once a
 * kit reaches the lab, and a rerun costs processing again. A Complete Health
 * Kit with its own processing cost on file is charged that once per kit (when
 * any of its tubes reaches the lab) instead of each panel's cost; reruns
 * still cost the panel's own processing. Kits that never come back cost
 * neither. Kits still out with customers are reported as
 * pending cost.
 */
import { panelsForTestType, type Panel, type TestType } from "./catalog";

export const UNIT_COST_COMPONENTS = ["unit", "air_freight", "ship_to_customer", "return_ship", "lab_processing"] as const;
export type UnitCostComponent = (typeof UNIT_COST_COMPONENTS)[number];

export const UNIT_COST_COMPONENT_LABEL: Record<UnitCostComponent, string> = {
  unit: "Landed unit cost",
  air_freight: "Air freight",
  ship_to_customer: "Shipping to customer (estimate)",
  return_ship: "Return shipping (estimate)",
  lab_processing: "Lab processing per test",
};

/**
 * Kit and shipping costs are per product bought. Lab processing is per panel
 * tested, or per Complete Health Kit where the lab prices the bundle.
 */
export const COSTED_ITEMS: { item: TestType | Panel; components: UnitCostComponent[] }[] = [
  { item: "complete", components: ["unit", "air_freight", "ship_to_customer", "return_ship", "lab_processing"] },
  { item: "fecal", components: ["unit", "air_freight", "ship_to_customer", "return_ship", "lab_processing"] },
  { item: "oral", components: ["unit", "air_freight", "ship_to_customer", "return_ship", "lab_processing"] },
  { item: "respiratory", components: ["unit", "air_freight", "ship_to_customer", "return_ship", "lab_processing"] },
];

export interface UnitCostEntry {
  item: string;
  component: UnitCostComponent;
  /** YYYY-MM-DD, the first order date this cost applies to. */
  effectiveFrom: string;
  cents: number;
}

/** Card processing on Shopify orders: an estimate at Shopify Payments' standard online rate. */
export const PAYMENT_FEE = { basisPoints: 290, fixedCents: 30 } as const;
export const paymentFeeCents = (totalCents: number) => (totalCents > 0 ? Math.round((totalCents * PAYMENT_FEE.basisPoints) / 10_000) + PAYMENT_FEE.fixedCents : 0);

/** The costs that apply to an item, in form order; empty for an item we don't cost. */
export const componentsForItem = (item: string): UnitCostComponent[] => COSTED_ITEMS.find((c) => c.item === item)?.components ?? [];

/** Unit costs by item and component, looked up by order date. */
export class CostBook {
  private readonly byKey = new Map<string, UnitCostEntry[]>();
  /** "item component" pairs asked for that have no cost on file. */
  readonly missing = new Set<string>();

  constructor(entries: UnitCostEntry[]) {
    for (const e of entries) {
      const k = `${e.item} ${e.component}`;
      this.byKey.set(k, [...(this.byKey.get(k) ?? []), e]);
    }
    for (const list of this.byKey.values()) list.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  }

  /** Whether any cost is on file for the item and component. */
  has(item: string, component: UnitCostComponent): boolean {
    return !!this.byKey.get(`${item} ${component}`)?.length;
  }

  /** The cost in effect on the order date; the earliest entry for orders before it; 0 (and noted as missing) if none. */
  cents(item: string, component: UnitCostComponent, placedAt: Date): number {
    const list = this.byKey.get(`${item} ${component}`);
    if (!list?.length) {
      this.missing.add(`${item} ${component}`);
      return 0;
    }
    const day = placedAt.toISOString().slice(0, 10);
    let pick = list[0]!;
    for (const e of list) if (e.effectiveFrom <= day) pick = e;
    return pick.cents;
  }
}

export interface ProfitKit {
  /** The order line it was sent for; null on kits from the old app, matched by panel instead. */
  orderItemId: string | null;
  panel: Panel;
  /** Reached the lab. */
  returned: boolean;
  /** Still with the customer and expected back (not cancelled or closed out). */
  pending: boolean;
  /** Times the lab ran it again. */
  reruns: number;
  /** This kit's share of what its return shipment cost, once that shipped and FedEx priced it. */
  returnShipCents?: number | null;
}

export interface ProfitItem {
  id: string;
  testType: TestType;
  quantity: number;
  unitPriceCents: number;
}

export interface ProfitOrderInput {
  placedAt: Date;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  /** Paid by card through Shopify (wholesale and old-app orders are not). */
  cardFee: boolean;
  items: ProfitItem[];
  kits: ProfitKit[];
  /** What sending this order's kits out cost, when every outbound shipment is priced. */
  outboundShipCents?: number | null;
}

export interface CostBreakdown {
  productCents: number;
  shipToCustomerCents: number;
  returnShipCents: number;
  labCents: number;
  paymentFeeCents: number;
}

export interface OrderProfit extends CostBreakdown {
  /** What we keep from the customer: items after discounts, plus shipping charged. Tax excluded. */
  revenueCents: number;
  costCents: number;
  grossProfitCents: number;
  /** Return shipping and lab processing still to come for kits not shipped back yet. */
  pendingCents: number;
  /** Shipping (both ways) that came from FedEx prices rather than the unit cost estimate. */
  actualShipCents: number;
  /** Counts behind the average cost of each line (see `CostCounts`). */
  counts: CostCounts;
  items: { testType: TestType; units: number; revenueCents: number; costCents: number }[];
}

/** What each cost line was spread over, to show its average. */
export interface CostCounts {
  /** Kits sold (a Complete Health Kit is one). */
  unitsSold: number;
  /** 1 when FedEx priced every outbound shipment of the order, with what it charged. */
  shipOutPricedOrders: number;
  shipOutPricedCents: number;
  /** Kits counted as shipped back, and those whose return mailer FedEx priced, with what it charged. */
  returnUnits: number;
  returnPricedUnits: number;
  returnPricedCents: number;
  /** Times the lab charged us: each kit tested (a Complete Health Kit priced as a bundle is one), plus each rerun. */
  labRuns: number;
  /** 1 when the order paid a card fee. */
  cardOrders: number;
}

export const emptyCostCounts = (): CostCounts => ({
  unitsSold: 0,
  shipOutPricedOrders: 0,
  shipOutPricedCents: 0,
  returnUnits: 0,
  returnPricedUnits: 0,
  returnPricedCents: 0,
  labRuns: 0,
  cardOrders: 0,
});

/** Revenue, costs and gross profit of one order. */
export function orderProfit(o: ProfitOrderInput, book: CostBook): OrderProfit {
  const revenueCents = o.subtotalCents - o.discountCents + o.shippingCents;
  const lineTotal = o.items.reduce((a, i) => a + i.unitPriceCents * i.quantity, 0);
  const cost = (item: string, c: UnitCostComponent) => book.cents(item, c, o.placedAt);

  // Kits from the old app have no order line: give each to the first line that has room for its panel.
  const kitsByItem = new Map<string, ProfitKit[]>(o.items.map((i) => [i.id, []]));
  const loose: ProfitKit[] = [];
  for (const k of o.kits) (k.orderItemId && kitsByItem.has(k.orderItemId) ? kitsByItem.get(k.orderItemId)! : loose).push(k);
  for (const k of loose) {
    const item = o.items.find((i) => panelsForTestType(i.testType).includes(k.panel) && kitsByItem.get(i.id)!.filter((x) => x.panel === k.panel).length < i.quantity);
    if (item) kitsByItem.get(item.id)!.push(k);
  }

  // Outbound: the real cost when known, split across lines like the estimate would be.
  const shipOutEstimates = o.items.map((i) => cost(i.testType, "ship_to_customer") * i.quantity);
  const estimateTotal = shipOutEstimates.reduce((a, b) => a + b, 0);
  const actualOut = o.outboundShipCents ?? null;
  const shipOutFor = (idx: number) => {
    if (actualOut == null) return shipOutEstimates[idx]!;
    const share = estimateTotal > 0 ? shipOutEstimates[idx]! / estimateTotal : 1 / o.items.length;
    return Math.round(actualOut * share);
  };

  const totals: CostBreakdown = { productCents: 0, shipToCustomerCents: 0, returnShipCents: 0, labCents: 0, paymentFeeCents: 0 };
  let pendingCents = 0;
  let actualShipCents = actualOut ?? 0;
  const counts = emptyCostCounts();
  if (actualOut != null) {
    counts.shipOutPricedOrders = 1;
    counts.shipOutPricedCents = actualOut;
  }
  const items = o.items.map((i, idx) => {
    const kits = kitsByItem.get(i.id)!;
    const panels = panelsForTestType(i.testType);
    const returnEstimate = cost(i.testType, "return_ship");
    // A unit counts as sent back once any of its tubes reaches the lab.
    const perPanel = (f: (k: ProfitKit) => boolean) => Math.max(0, ...panels.map((p) => kits.filter((k) => k.panel === p && f(k)).length));
    // Shipped back: its mailer is on the way (FedEx priced it) or it reached the lab.
    const priced = (k: ProfitKit) => k.returnShipCents != null;
    const backUnits = Math.min(i.quantity, perPanel((k) => k.returned || priced(k)));
    const pendingUnits = Math.min(i.quantity - backUnits, perPanel((k) => k.pending && !priced(k)));
    // What FedEx charged for mailers that shipped, whether or not they've arrived; units back at the lab with no priced mailer use the estimate.
    const knownCents = kits.filter(priced).reduce((a, k) => a + k.returnShipCents!, 0);
    const unitsKnown = Math.min(backUnits, perPanel(priced));
    const returnShip = knownCents + returnEstimate * (backUnits - unitsKnown);
    actualShipCents += knownCents;
    counts.unitsSold += i.quantity;
    counts.returnUnits += backUnits;
    counts.returnPricedUnits += unitsKnown;
    counts.returnPricedCents += unitsKnown > 0 ? knownCents : 0;

    const product = (cost(i.testType, "unit") + cost(i.testType, "air_freight")) * i.quantity;
    const shipOut = shipOutFor(idx);
    let lab: number;
    if (i.testType === "complete" && book.has("complete", "lab_processing")) {
      // The lab prices the whole kit: once per unit back at the lab, plus each panel's own cost for a rerun.
      const perKit = cost("complete", "lab_processing");
      const labUnits = Math.min(i.quantity, perPanel((k) => k.returned));
      const labPendingUnits = Math.min(i.quantity - labUnits, perPanel((k) => k.pending));
      lab = perKit * labUnits + kits.reduce((a, k) => a + (k.returned && k.reruns > 0 ? cost(k.panel, "lab_processing") * k.reruns : 0), 0);
      counts.labRuns += labUnits + kits.reduce((a, k) => a + (k.returned ? k.reruns : 0), 0);
      pendingCents += returnEstimate * pendingUnits + perKit * labPendingUnits;
    } else {
      lab = kits.reduce((a, k) => a + (k.returned ? cost(k.panel, "lab_processing") * (1 + k.reruns) : 0), 0);
      counts.labRuns += kits.reduce((a, k) => a + (k.returned ? 1 + k.reruns : 0), 0);
      pendingCents += returnEstimate * pendingUnits + kits.reduce((a, k) => a + (k.pending ? cost(k.panel, "lab_processing") : 0), 0);
    }
    totals.productCents += product;
    totals.shipToCustomerCents += shipOut;
    totals.returnShipCents += returnShip;
    totals.labCents += lab;
    const share = lineTotal > 0 ? (i.unitPriceCents * i.quantity) / lineTotal : 1 / o.items.length;
    return { testType: i.testType, units: i.quantity, revenueCents: Math.round(revenueCents * share), costCents: product + shipOut + returnShip + lab };
  });

  totals.paymentFeeCents = o.cardFee ? paymentFeeCents(o.totalCents) : 0;
  if (totals.paymentFeeCents > 0) counts.cardOrders = 1;
  const costCents = totals.productCents + totals.shipToCustomerCents + totals.returnShipCents + totals.labCents + totals.paymentFeeCents;
  return { revenueCents, ...totals, costCents, grossProfitCents: revenueCents - costCents, pendingCents, actualShipCents, counts, items };
}
