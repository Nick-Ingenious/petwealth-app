import { describe, expect, it } from "vitest";
import { COSTED_ITEMS, CostBook, componentsForItem, orderProfit, paymentFeeCents, type ProfitKit, type ProfitOrderInput, type UnitCostEntry } from "./unit-economics";

// Made-up costs: the real ones live in the database, not in this public repo.
const FROM = "2024-01-01";
const entries: UnitCostEntry[] = [
  ...(["unit", "air_freight", "ship_to_customer", "return_ship"] as const).map((component, i) => ({
    item: "complete",
    component,
    effectiveFrom: FROM,
    cents: [3000, 500, 1500, 1500][i]!,
  })),
  ...(["fecal", "oral", "respiratory"] as const).flatMap((item) =>
    (["unit", "air_freight", "ship_to_customer", "return_ship"] as const).map((component, i) => ({ item, component, effectiveFrom: FROM, cents: [800, 300, 1000, 1000][i]! })),
  ),
  { item: "fecal", component: "lab_processing", effectiveFrom: FROM, cents: 3000 },
  { item: "oral", component: "lab_processing", effectiveFrom: FROM, cents: 2000 },
  { item: "respiratory", component: "lab_processing", effectiveFrom: FROM, cents: 1500 },
];
const book = () => new CostBook(entries);

const placedAt = new Date("2026-11-10T15:00:00Z");
const kit = (panel: ProfitKit["panel"], state: "returned" | "pending" | "gone", extra: Partial<ProfitKit> = {}): ProfitKit => ({
  orderItemId: "i1",
  panel,
  returned: state === "returned",
  pending: state === "pending",
  reruns: 0,
  ...extra,
});
const order = (o: Partial<ProfitOrderInput>): ProfitOrderInput => ({
  placedAt,
  subtotalCents: 29900,
  discountCents: 0,
  shippingCents: 0,
  totalCents: 29900,
  cardFee: true,
  items: [{ id: "i1", testType: "complete", quantity: 1, unitPriceCents: 29900 }],
  kits: [],
  ...o,
});
const allBack = [kit("fecal", "returned"), kit("oral", "returned"), kit("respiratory", "returned")];

describe("orderProfit", () => {
  it("adds up a Pack whose three tests all came back", () => {
    const p = orderProfit(order({ kits: allBack }), book());
    // 30 + 5 + 15 + 15 + lab (30 + 20 + 15) = 130
    expect(p.productCents + p.shipToCustomerCents + p.returnShipCents + p.labCents).toBe(13000);
    expect(p.paymentFeeCents).toBe(paymentFeeCents(29900));
    expect(p.paymentFeeCents).toBe(897);
    expect(p).toMatchObject({ revenueCents: 29900, costCents: 13000 + 897, grossProfitCents: 29900 - 13000 - 897, pendingCents: 0, actualShipCents: 0 });
  });

  it("only counts return shipping and lab work once a kit reaches the lab", () => {
    const p = orderProfit(order({ kits: [kit("fecal", "pending"), kit("oral", "pending"), kit("respiratory", "pending")] }), book());
    expect(p).toMatchObject({ returnShipCents: 0, labCents: 0, pendingCents: 1500 + 6500 });
    const lost = orderProfit(order({ kits: [kit("fecal", "gone"), kit("oral", "gone"), kit("respiratory", "gone")] }), book());
    expect(lost).toMatchObject({ returnShipCents: 0, labCents: 0, pendingCents: 0, productCents: 3500, shipToCustomerCents: 1500 });
  });

  it("counts return shipping once the mailer ships, before the kit reaches the lab", () => {
    // On its way back in one $9.00 mailer: shipping is a cost now, lab work is still to come.
    const p = orderProfit(order({ kits: [kit("fecal", "pending"), kit("oral", "pending"), kit("respiratory", "pending")].map((k) => ({ ...k, returnShipCents: 300 })) }), book());
    expect(p).toMatchObject({ returnShipCents: 900, labCents: 0, pendingCents: 6500, actualShipCents: 900 });
  });

  it("charges the lab again for each rerun, and return shipping once per unit", () => {
    const p = orderProfit(
      order({
        items: [{ id: "i1", testType: "fecal", quantity: 2, unitPriceCents: 13900 }],
        subtotalCents: 27800,
        totalCents: 27800,
        kits: [kit("fecal", "returned", { reruns: 1 }), kit("fecal", "pending")],
      }),
      book(),
    );
    expect(p).toMatchObject({ productCents: 2 * 1100, shipToCustomerCents: 2000, returnShipCents: 1000, labCents: 2 * 3000, pendingCents: 1000 + 3000 });
  });

  it("uses what FedEx charged instead of the estimate when it's known", () => {
    // One mailer carried all three tubes for $9.00, so each kit's share is $3.00.
    const p = orderProfit(order({ outboundShipCents: 1234, kits: allBack.map((k) => ({ ...k, returnShipCents: 300 })) }), book());
    expect(p).toMatchObject({ shipToCustomerCents: 1234, returnShipCents: 900, actualShipCents: 1234 + 900 });
  });

  it("counts what each cost line is spread over, for the averages", () => {
    const p = orderProfit(
      order({
        items: [{ id: "i1", testType: "fecal", quantity: 2, unitPriceCents: 13900 }],
        subtotalCents: 27800,
        totalCents: 27800,
        outboundShipCents: 1100,
        kits: [kit("fecal", "returned", { reruns: 1, returnShipCents: 700 }), kit("fecal", "returned")],
      }),
      book(),
    );
    expect(p.counts).toEqual({
      unitsSold: 2,
      shipOutPricedOrders: 1,
      shipOutPricedCents: 1100,
      returnUnits: 2,
      returnPricedUnits: 1,
      returnPricedCents: 700,
      labRuns: 3, // two kits tested, one of them twice
      cardOrders: 1,
    });
    // A Complete Health Kit priced as a bundle is one lab run, plus its reruns.
    const bundle = orderProfit(
      order({ kits: [kit("fecal", "returned", { reruns: 1 }), kit("oral", "returned"), kit("respiratory", "returned")] }),
      new CostBook([...entries, { item: "complete", component: "lab_processing", effectiveFrom: FROM, cents: 5000 }]),
    );
    expect(bundle.counts).toMatchObject({ unitsSold: 1, labRuns: 2, shipOutPricedOrders: 0, cardOrders: 1 });
    expect(orderProfit(order({ cardFee: false }), book()).counts.cardOrders).toBe(0);
  });

  it("splits a known outbound cost across lines and estimates unpriced returns", () => {
    const p = orderProfit(
      order({
        items: [
          { id: "i1", testType: "complete", quantity: 1, unitPriceCents: 29900 },
          { id: "i2", testType: "oral", quantity: 1, unitPriceCents: 12900 },
        ],
        outboundShipCents: 2500,
        kits: [kit("fecal", "returned", { returnShipCents: 400 }), kit("oral", "returned", { orderItemId: "i2" })],
      }),
      book(),
    );
    // Estimates 1500 and 1000 put 60% and 40% of the real 2500 on each line.
    expect(p.items.map((i) => i.costCents)).toEqual([3500 + 1500 + 400 + 3000, 1100 + 1000 + 1000 + 2000]);
    expect(p).toMatchObject({ shipToCustomerCents: 2500, returnShipCents: 400 + 1000, actualShipCents: 2500 + 400 });
  });

  it("takes discounts off revenue, adds shipping charged, and splits revenue across lines", () => {
    const p = orderProfit(
      order({
        items: [
          { id: "i1", testType: "fecal", quantity: 1, unitPriceCents: 13900 },
          { id: "i2", testType: "oral", quantity: 1, unitPriceCents: 12900 },
        ],
        subtotalCents: 26800,
        discountCents: 2680,
        shippingCents: 500,
        totalCents: 24620,
      }),
      book(),
    );
    expect(p.revenueCents).toBe(26800 - 2680 + 500);
    expect(p.items.map((i) => i.revenueCents)).toEqual([Math.round(24620 * (13900 / 26800)), Math.round(24620 * (12900 / 26800))]);
  });

  it("matches old-app kits to lines by panel, and skips card fees off Shopify", () => {
    const p = orderProfit(
      order({
        cardFee: false,
        items: [
          { id: "a", testType: "oral", quantity: 1, unitPriceCents: 12900 },
          { id: "b", testType: "fecal", quantity: 1, unitPriceCents: 13900 },
        ],
        kits: [kit("fecal", "returned", { orderItemId: null }), kit("oral", "pending", { orderItemId: null })],
      }),
      book(),
    );
    expect(p).toMatchObject({ paymentFeeCents: 0, labCents: 3000, returnShipCents: 1000, pendingCents: 1000 + 2000 });
  });

  describe("Complete Health Kit lab processing", () => {
    // Made-up bundle price: $50.00 a kit, against $65.00 for the three panels priced one by one.
    const withKitCost = () => new CostBook([...entries, { item: "complete", component: "lab_processing", effectiveFrom: FROM, cents: 5000 }]);

    it("charges the kit's own processing cost once, instead of each panel's", () => {
      const p = orderProfit(order({ kits: allBack }), withKitCost());
      expect(p.labCents).toBe(5000);
      expect(p.items[0]!.costCents).toBe(3500 + 1500 + 1500 + 5000);
    });

    it("counts it once any tube reaches the lab, and as pending until then", () => {
      const part = orderProfit(order({ kits: [kit("fecal", "returned"), kit("oral", "pending"), kit("respiratory", "pending")] }), withKitCost());
      expect(part).toMatchObject({ labCents: 5000, pendingCents: 0 });
      const out = orderProfit(order({ kits: [kit("fecal", "pending"), kit("oral", "pending"), kit("respiratory", "pending")] }), withKitCost());
      expect(out).toMatchObject({ labCents: 0, pendingCents: 1500 + 5000 });
    });

    it("charges once per kit on a line of two, and a rerun at the panel's own cost", () => {
      const p = orderProfit(
        order({
          items: [{ id: "i1", testType: "complete", quantity: 2, unitPriceCents: 29900 }],
          kits: [...allBack, kit("fecal", "returned", { reruns: 1 }), kit("oral", "returned"), kit("respiratory", "returned")],
        }),
        withKitCost(),
      );
      expect(p.labCents).toBe(2 * 5000 + 3000);
    });

    it("leaves single-panel lines on their panel cost", () => {
      const p = orderProfit(order({ items: [{ id: "i1", testType: "oral", quantity: 1, unitPriceCents: 12900 }], kits: [kit("oral", "returned")] }), withKitCost());
      expect(p.labCents).toBe(2000);
    });

    it("falls back to each panel's cost when the kit has none on file, without noting it missing", () => {
      const b = book();
      expect(orderProfit(order({ kits: allBack }), b).labCents).toBe(3000 + 2000 + 1500);
      expect(b.missing.has("complete lab_processing")).toBe(false);
    });
  });

  it("makes no card fee on a free order", () => {
    expect(paymentFeeCents(0)).toBe(0);
  });
});

describe("CostBook", () => {
  it("uses the cost in effect on the order date, and notes costs it doesn't have", () => {
    const b = new CostBook([
      { item: "oral", component: "unit", effectiveFrom: "2026-01-01", cents: 700 },
      { item: "oral", component: "unit", effectiveFrom: "2026-06-01", cents: 900 },
    ]);
    expect(b.cents("oral", "unit", new Date("2025-12-01T12:00:00Z"))).toBe(700);
    expect(b.cents("oral", "unit", new Date("2026-05-31T12:00:00Z"))).toBe(700);
    expect(b.cents("oral", "unit", new Date("2026-06-01T12:00:00Z"))).toBe(900);
    expect(b.cents("oral", "air_freight", placedAt)).toBe(0);
    expect([...b.missing]).toEqual(["oral air_freight"]);
  });
});

describe("componentsForItem", () => {
  it("offers lab processing for every kit, the Complete Health Kit included", () => {
    for (const { item } of COSTED_ITEMS) expect(componentsForItem(item)).toContain("lab_processing");
    expect(componentsForItem("complete")).toEqual(["unit", "air_freight", "ship_to_customer", "return_ship", "lab_processing"]);
  });

  it("offers nothing for an item we don't cost", () => {
    expect(componentsForItem("hat")).toEqual([]);
  });
});
