import { describe, expect, it } from "vitest";
import { describeCancel, shopifyCancelAlertEmail, type ShopifyCancelAlertItem } from "./shopify-cancel-alert";

const item: ShopifyCancelAlertItem = {
  plan: "complete",
  species: "dog",
  shopifyOrderName: "#1234",
  shopifyOrderId: "5550001",
  shopifySubscriptionContractId: "gid://shopify/SubscriptionContract/77",
  orderUrl: "https://admin.petwealth.com/orders/abc",
};

describe("shopifyCancelAlertEmail", () => {
  it("names the plan, order and contract, and links to the order", () => {
    expect(describeCancel(item)).toBe("Complete membership (dog), order #1234, contract gid://shopify/SubscriptionContract/77");
    const e = shopifyCancelAlertEmail([item], "https://admin.petwealth.com/");
    expect(e.subject).toBe("1 Shopify subscription to cancel");
    expect(e.text).toContain("Please cancel this subscription in Shopify so it doesn't renew.");
    expect(e.text).toContain("1. Complete membership (dog), order #1234, contract gid://shopify/SubscriptionContract/77 https://admin.petwealth.com/orders/abc");
    expect(e.html).toContain('href="https://admin.petwealth.com/orders/abc"');
    expect(e.html).toContain('href="https://admin.petwealth.com/"');
  });

  it("lists several in one email, falling back to the Shopify order id", () => {
    const other = { ...item, plan: "essentials" as const, species: "cat" as const, shopifyOrderName: null, shopifySubscriptionContractId: null, orderUrl: null };
    const e = shopifyCancelAlertEmail([item, other], "https://admin.petwealth.com/");
    expect(e.subject).toBe("2 Shopify subscriptions to cancel");
    expect(e.text).toContain("2. Essentials membership (cat), order Shopify order 5550001");
    expect(e.text).toContain("Please cancel these subscriptions");
  });

  it("escapes values and never uses em dashes", () => {
    const e = shopifyCancelAlertEmail([{ ...item, shopifyOrderName: "<b>#1</b>" }], "https://admin.petwealth.com/");
    expect(e.html).not.toContain("<b>#1</b>");
    expect(e.html + e.text).not.toMatch(/[–—]/);
  });
});
