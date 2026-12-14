import { describe, expect, it } from "vitest";
import { parseShopifyTags, planStatus, planToDate, salesChannelFor } from "./revenue";

describe("parseShopifyTags", () => {
  it("splits, trims and de-duplicates", () => {
    expect(parseShopifyTags(" Wholesale, faire ,Wholesale,,")).toEqual(["Wholesale", "faire"]);
  });
  it("handles empty values", () => {
    expect(parseShopifyTags(null)).toEqual([]);
    expect(parseShopifyTags("")).toEqual([]);
  });
});

describe("salesChannelFor", () => {
  it("puts staff-entered wholesale orders on their account's channel", () => {
    expect(salesChannelFor({ source: "wholesale", accountChannel: "retail" })).toBe("retail");
    expect(salesChannelFor({ source: "wholesale", accountChannel: null })).toBe("independents");
  });
  it("treats Shopify orders tagged Wholesale or from Faire as independents", () => {
    expect(salesChannelFor({ source: "shopify", shopifyTags: ["WHOLESALE"] })).toBe("independents");
    expect(
      salesChannelFor({ source: "shopify", shopifyTags: [], shopifySourceName: "Faire" }),
    ).toBe("independents");
  });
  it("treats Pawp-tagged orders as Pawp", () => {
    expect(salesChannelFor({ source: "shopify", shopifyTags: ["Pawp"] })).toBe("pawp");
  });
  it("defaults to direct to consumer", () => {
    expect(salesChannelFor({ source: "shopify", shopifyTags: ["vip"] })).toBe("dtc");
    expect(salesChannelFor({ source: "legacy" })).toBe("dtc");
    expect(salesChannelFor({ source: "manual", shopifyTags: null })).toBe("dtc");
  });
});

describe("planToDate", () => {
  it("prorates by days elapsed", () => {
    expect(planToDate(3_100_000, 6, 31)).toBe(600_000);
    expect(planToDate(3_100_000, 40, 31)).toBe(3_100_000);
    expect(planToDate(100, 3, 0)).toBe(0);
  });
});

describe("planStatus", () => {
  it("grades attainment", () => {
    expect(planStatus(100, 100)).toBe("ahead");
    expect(planStatus(85, 100)).toBe("close");
    expect(planStatus(84, 100)).toBe("behind");
    expect(planStatus(50, 0)).toBe("no_plan");
  });
});
