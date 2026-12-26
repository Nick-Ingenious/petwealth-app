import { describe, expect, it } from "vitest";
import { createCheckoutUrl } from "./storefront-cart";

function fakeFetch(reply: unknown, status = 200) {
  const calls: { url: string; body: { query: string; variables: { input: { lines: unknown[]; buyerIdentity?: unknown; delivery?: unknown } } } }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify(reply), { status });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

describe("createCheckoutUrl", () => {
  it("makes a new cart with just the one item, its plan and hidden pet id", async () => {
    const f = fakeFetch({ data: { cartCreate: { cart: { checkoutUrl: "https://petwealth.com/cart/c/abc?key=1" }, userErrors: [] } } });
    const url = await createCheckoutUrl(
      { storefrontUrl: "https://petwealth.com/", fetchImpl: f.fetchImpl },
      { variantId: "44979580928063", sellingPlanId: "3532849215", attributes: { _pet_id: "p1" } },
    );
    expect(url).toBe("https://petwealth.com/cart/c/abc?key=1");
    expect(f.calls[0]?.url).toBe("https://petwealth.com/api/2026-07/graphql.json");
    expect(f.calls[0]?.body.variables.input.lines).toEqual([
      { merchandiseId: "gid://shopify/ProductVariant/44979580928063", quantity: 1, sellingPlanId: "gid://shopify/SellingPlan/3532849215", attributes: [{ key: "_pet_id", value: "p1" }] },
    ]);
  });

  it("leaves the plan off a one-time kit", async () => {
    const f = fakeFetch({ data: { cartCreate: { cart: { checkoutUrl: "https://x/c" }, userErrors: [] } } });
    await createCheckoutUrl({ storefrontUrl: "https://petwealth.com", fetchImpl: f.fetchImpl }, { variantId: "1", sellingPlanId: null, attributes: {} });
    expect(f.calls[0]?.body.variables.input.lines).toEqual([{ merchandiseId: "gid://shopify/ProductVariant/1", quantity: 1, attributes: [] }]);
  });

  it("keeps the store's pixels on and sends no buyer unless asked", async () => {
    const f = fakeFetch({ data: { cartCreate: { cart: { checkoutUrl: "https://x/c" }, userErrors: [] } } });
    await createCheckoutUrl({ storefrontUrl: "https://petwealth.com", fetchImpl: f.fetchImpl }, { variantId: "1", sellingPlanId: null, attributes: {} });
    expect(f.calls[0]?.body.query).not.toContain("visitorConsent");
    expect(f.calls[0]?.body.variables.input).not.toHaveProperty("buyerIdentity");
    expect(f.calls[0]?.body.variables.input).not.toHaveProperty("delivery");
  });

  it("turns tracking off and fills in the buyer for the app", async () => {
    const f = fakeFetch({ data: { cartCreate: { cart: { checkoutUrl: "https://x/c?_cs=abc" }, userErrors: [] } } });
    const url = await createCheckoutUrl(
      { storefrontUrl: "https://petwealth.com", fetchImpl: f.fetchImpl },
      { variantId: "1", sellingPlanId: null, attributes: {} },
      {
        noTracking: true,
        buyer: { email: "sam@example.com", firstName: "Sam", lastName: "Lee", phone: null, address: { line1: "1 Main St", line2: null, city: "Miami", region: "FL", postalCode: "33101" } },
      },
    );
    expect(url).toBe("https://x/c?_cs=abc");
    expect(f.calls[0]?.body.query).toContain("analytics: false, marketing: false, saleOfData: false");
    expect(f.calls[0]?.body.variables.input.buyerIdentity).toEqual({ email: "sam@example.com", countryCode: "US" });
    expect(f.calls[0]?.body.variables.input.delivery).toEqual({
      addresses: [
        {
          selected: true,
          oneTimeUse: true,
          address: { deliveryAddress: { firstName: "Sam", lastName: "Lee", address1: "1 Main St", city: "Miami", provinceCode: "FL", zip: "33101", countryCode: "US" } },
        },
      ],
    });
  });

  it("throws on Shopify errors so checkout can fall back", async () => {
    const userErr = fakeFetch({ data: { cartCreate: { cart: null, userErrors: [{ message: "Sold out" }] } } });
    await expect(createCheckoutUrl({ storefrontUrl: "https://s", fetchImpl: userErr.fetchImpl }, { variantId: "1", sellingPlanId: null, attributes: {} })).rejects.toThrow("Sold out");
    const down = fakeFetch({}, 502);
    await expect(createCheckoutUrl({ storefrontUrl: "https://s", fetchImpl: down.fetchImpl }, { variantId: "1", sellingPlanId: null, attributes: {} })).rejects.toThrow("502");
  });
});
