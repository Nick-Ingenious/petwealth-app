import { describe, expect, it } from "vitest";
import { splitTotal, wholesaleOrderInputSchema, wholesalePlacedAt } from "./services/wholesale";

describe("wholesale orders", () => {
  it("places an order at midnight US Eastern on its date, like the report month boundaries", () => {
    expect(wholesalePlacedAt("2026-11-01").toISOString()).toBe("2026-11-01T04:00:00.000Z"); // EDT
    expect(wholesalePlacedAt("2026-12-01").toISOString()).toBe("2026-12-01T05:00:00.000Z"); // EST
    expect(wholesalePlacedAt("2026-11-30").toISOString()).toBe("2026-11-30T05:00:00.000Z");
  });

  it("spreads the total evenly over the kits", () => {
    expect(splitTotal(100_000, 40)).toBe(2500);
    expect(splitTotal(1000, 3)).toBe(333);
    expect(splitTotal(1000, 0)).toBe(0);
  });

  it("drops empty kit rows and needs at least one kit", () => {
    const base = { newAccountName: "Test Wholesale Co", orderDate: "2026-11-15", total: "1234.56" };
    const ok = wholesaleOrderInputSchema.parse({
      ...base,
      items: [
        { species: "dog", panel: "fecal", quantity: "10" },
        { species: "cat", panel: "oral", quantity: "0" },
      ],
    });
    expect(ok.items).toEqual([{ species: "dog", panel: "fecal", quantity: 10 }]);
    expect(ok.total).toBe(1234.56);
    expect(() => wholesaleOrderInputSchema.parse({ ...base, items: [{ species: "dog", panel: "fecal", quantity: 0 }] })).toThrow();
  });

  it("needs a company, a positive total and whole kits", () => {
    const items = [{ species: "cat", panel: "respiratory", quantity: 5 }];
    expect(() => wholesaleOrderInputSchema.parse({ accountId: "", newAccountName: "", orderDate: "2026-11-15", total: 100, items })).toThrow();
    expect(() => wholesaleOrderInputSchema.parse({ newAccountName: "Test Co", orderDate: "2026-11-15", total: 0, items })).toThrow();
    expect(() => wholesaleOrderInputSchema.parse({ newAccountName: "Test Co", orderDate: "2026-11-15", total: 100, items: [{ ...items[0], quantity: 1.5 }] })).toThrow();
    expect(() => wholesaleOrderInputSchema.parse({ newAccountName: "Test Co", orderDate: "11/15/2026", total: 100, items })).toThrow();
  });
});
