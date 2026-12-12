import { describe, expect, it } from "vitest";
import { buildRevenueReport, reportMonths, type RevenueOrderRow } from "./services/revenue";

// Dec 6, 2026, noon Eastern.
const now = new Date("2026-12-06T17:00:00Z");
const at = (iso: string) => new Date(iso);

describe("reportMonths", () => {
  it("covers five months with no plan", () => {
    expect(reportMonths([], now).map((m) => m.m0 + 1)).toEqual([8, 9, 10, 11, 12]);
  });
  it("starts at the first planned month and runs to the last", () => {
    const m = reportMonths(["2026-10-01", "2027-02-01"], now);
    expect(m.map((x) => `${x.y}-${x.m0 + 1}`)).toEqual([
      "2026-10",
      "2026-11",
      "2026-12",
      "2027-1",
      "2027-2",
    ]);
  });
  it("ignores plans more than a year old and falls back to five months", () => {
    expect(reportMonths(["2025-01-01"], now)).toHaveLength(5);
  });
});

describe("buildRevenueReport", () => {
  const orders: RevenueOrderRow[] = [
    { id: "a", placedAt: at("2026-11-10T15:00:00Z"), netCents: 10_000, channel: "dtc" },
    { id: "b", placedAt: at("2026-11-20T15:00:00Z"), netCents: 5_000, channel: "independents" },
    // 11:30pm Eastern on Nov 30 is still November.
    { id: "c", placedAt: at("2026-12-01T04:30:00Z"), netCents: 1_000, channel: "dtc" },
    { id: "d", placedAt: at("2026-12-03T15:00:00Z"), netCents: 20_000, channel: "retail" },
    { id: "e", placedAt: at("2026-12-05T15:00:00Z"), netCents: 9_000, channel: "dtc" },
  ];
  const r = buildRevenueReport({
    now,
    orders,
    plan: [
      { month: "2026-11-01", channel: "dtc", cents: 30_000 },
      { month: "2026-12-01", channel: "dtc", cents: 31_000 },
      { month: "2026-12-01", channel: "retail", cents: 31_000 },
      { month: "2027-01-01", channel: "dtc", cents: 50_000 },
    ],
    items: [
      {
        orderId: "e",
        product: "Dog Fecal Health Kit",
        species: "dog",
        quantity: 1,
        grossCents: 6_000,
      },
      {
        orderId: "e",
        product: "Cat Oral Health Kit",
        species: "cat",
        quantity: 2,
        grossCents: 4_000,
      },
      {
        orderId: "d",
        product: "Dog Fecal Health Kit",
        species: "dog",
        quantity: 100,
        grossCents: 20_000,
      },
    ],
  });

  it("spans the plan, with future months plan only", () => {
    expect(r.months.map((m) => [m.key, m.state])).toEqual([
      ["2026-11", "past"],
      ["2026-12", "current"],
      ["2027-01", "future"],
    ]);
    expect(r.totals.planCents).toBe(30_000 + 62_000 + 50_000);
  });

  it("buckets orders by Eastern month and splits DTC from wholesale", () => {
    const [nov, dec] = r.months;
    expect(nov).toMatchObject({
      actualCents: 16_000,
      dtcCents: 11_000,
      wholesaleCents: 5_000,
      orders: 3,
    });
    expect(dec).toMatchObject({ actualCents: 29_000, orders: 2, daysElapsed: 6 });
    expect(r.current.daily).toEqual([0, 0, 20_000, 0, 9_000, 0]);
  });

  it("compares a partial month with its plan to date", () => {
    const dec = r.months[1]!;
    expect(dec.planToDateCents).toBe(12_000);
    expect(dec.status).toBe("ahead");
    expect(r.totals.planToDateCents).toBe(30_000 + 12_000);
  });

  it("rolls up channels and leaves out channels with nothing", () => {
    expect(r.channels.map((c) => [c.channel, c.actualCents, c.planToDateCents, c.orders])).toEqual([
      ["dtc", 20_000, 30_000 + 6_000, 3],
      ["retail", 20_000, 6_000, 1],
      ["independents", 5_000, 0, 1],
    ]);
  });

  it("shares a DTC order's net sales across its products and skips wholesale lines", () => {
    const month = r.products.periods.find((p) => p.key === "month")!;
    expect(month.rows).toEqual([
      { product: "Dog Fecal Health Kit", species: "dog", units: 1, netCents: 5_400 },
      { product: "Cat Oral Health Kit", species: "cat", units: 2, netCents: 3_600 },
    ]);
    expect(month.prevLabel).toBe("Nov 1-6");
    expect(r.products.weekly.weeks).toHaveLength(8);
  });
});
