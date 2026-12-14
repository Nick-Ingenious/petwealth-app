import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  createFreeOrderFromDraft,
  fetchAdminVariantsBySku,
  fetchStorefrontCatalog,
  findSellingPlan,
  normalizeSubscriptionContract,
  parseStorefrontProduct,
  type DraftOrderInput,
} from "./catalog";
import { normalizeShopifyOrder } from "./order";
import { graphqlOrderToWebhookPayload } from "./orders-query";

/** The shape of `/products/essentials-membership.js` (synthetic ids). */
const essentials = {
  id: 111,
  handle: "essentials-membership",
  requires_selling_plan: true,
  variants: [
    { id: 201, sku: "PW-MEMBER-ESSENTIALS-DOG-FECAL", title: "Dog / Fecal", price: 21900, available: true, selling_plan_allocations: [{ selling_plan_id: 901 }] },
    { id: 202, sku: "PW-MEMBER-ESSENTIALS-CAT-ORAL", title: "Cat / Oral", price: 21900, available: true, selling_plan_allocations: [{ selling_plan_id: 901 }] },
    { id: 203, sku: null, title: "No SKU", price: 21900, available: true },
  ],
  selling_plan_groups: [{ name: "Essentials yearly", selling_plans: [{ id: 901, name: "Deliver every year" }] }],
};
const kit = { id: 112, variants: [{ id: 301, sku: "PW-FECAL-CAN-IND", price: 13900, available: true, selling_plan_allocations: [{ selling_plan_id: 777 }] }], selling_plan_groups: [{ name: "Subscribe & save", selling_plans: [{ id: 777, name: "Monthly" }] }] };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("storefront catalog", () => {
  it("indexes variants by SKU with their plans, never by option names", () => {
    const [dog, cat] = parseStorefrontProduct(essentials);
    expect(dog).toEqual({
      sku: "PW-MEMBER-ESSENTIALS-DOG-FECAL",
      variantId: "201",
      productId: "111",
      priceCents: 21900,
      available: true,
      sellingPlans: [{ id: "901", name: "Deliver every year", groupName: "Essentials yearly" }],
    });
    expect(cat!.sku).toBe("PW-MEMBER-ESSENTIALS-CAT-ORAL");
    expect(findSellingPlan(dog, "essentials YEARLY")?.id).toBe("901");
    expect(findSellingPlan(dog, "Complete yearly")).toBeNull();
  });

  it("reads several products and skips one that fails", async () => {
    const urls: string[] = [];
    const fetchImpl = (async (url: string) => {
      urls.push(url);
      if (url.endsWith("/essentials-membership.js")) return json(essentials);
      if (url.endsWith("/dog-fecal-health-kit.js")) return json(kit);
      return new Response("nope", { status: 404 });
    }) as typeof fetch;
    const catalog = await fetchStorefrontCatalog({ storefrontUrl: "https://shop.example/", handles: ["essentials-membership", "dog-fecal-health-kit", "gone"], fetchImpl });
    expect(urls[0]).toBe("https://shop.example/products/essentials-membership.js");
    expect([...catalog.keys()].sort()).toEqual(["PW-FECAL-CAN-IND", "PW-MEMBER-ESSENTIALS-CAT-ORAL", "PW-MEMBER-ESSENTIALS-DOG-FECAL"]);
    expect(catalog.get("PW-FECAL-CAN-IND")!.priceCents).toBe(13900);
  });

  it("retries a rate-limited product page", async () => {
    let calls = 0;
    const fetchImpl = (async () => (++calls === 1 ? new Response("slow down", { status: 429 }) : json(kit))) as unknown as typeof fetch;
    const catalog = await fetchStorefrontCatalog({ storefrontUrl: "https://shop.example", handles: ["dog-fecal-health-kit"], fetchImpl, retryDelayMs: 1 });
    expect(calls).toBe(2);
    expect(catalog.has("PW-FECAL-CAN-IND")).toBe(true);
  });

  it("fails when nothing can be read", async () => {
    const fetchImpl = (async () => new Response("down", { status: 503 })) as unknown as typeof fetch;
    await expect(fetchStorefrontCatalog({ storefrontUrl: "https://shop.example", handles: ["a"], fetchImpl })).rejects.toThrow(/Couldn't read/);
  });
});

describe("admin catalog", () => {
  it("queries by SKU and maps gids to ids", async () => {
    let body: { variables: { query: string } } | null = null;
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return json({
        data: {
          productVariants: {
            nodes: [
              {
                id: "gid://shopify/ProductVariant/44979580928063",
                sku: "PW-MEMBER-COMPLETE-DOG",
                price: "349.00",
                availableForSale: true,
                product: { id: "gid://shopify/Product/8626153357375" },
                sellingPlanGroups: { nodes: [{ name: "Complete yearly", sellingPlans: { nodes: [{ id: "gid://shopify/SellingPlan/3532849215", name: "Deliver every year" }] } }] },
              },
            ],
          },
        },
      });
    }) as unknown as typeof fetch;
    const catalog = await fetchAdminVariantsBySku({ shopDomain: "x.myshopify.com", accessToken: "t", fetchImpl }, ["PW-MEMBER-COMPLETE-DOG", "PW-MEMBER-COMPLETE-CAT"]);
    expect(body!.variables.query).toBe("sku:'PW-MEMBER-COMPLETE-DOG' OR sku:'PW-MEMBER-COMPLETE-CAT'");
    expect(catalog.get("PW-MEMBER-COMPLETE-DOG")).toMatchObject({ variantId: "44979580928063", priceCents: 34900, sellingPlans: [{ id: "3532849215", groupName: "Complete yearly" }] });
  });

  it("names the missing scope when Shopify denies access", async () => {
    const fetchImpl = (async () => json({ errors: [{ message: "Access denied for productVariants field.", extensions: { code: "ACCESS_DENIED" } }] })) as unknown as typeof fetch;
    await expect(fetchAdminVariantsBySku({ shopDomain: "x", accessToken: "t", fetchImpl }, ["A"])).rejects.toThrow(/read_products/);
  });
});

describe("free draft order", () => {
  const input: DraftOrderInput = {
    idempotencyTag: "pw-m6-abc",
    tags: ["membership"],
    note: "Month 6 fecal kit",
    email: "member@example.com",
    shopifyCustomerId: "555",
    shippingAddress: { firstName: "Sam", lastName: "Lee", address1: "1 Main St", address2: null, city: "Austin", provinceCode: "TX", zip: "78701", countryCode: "US" },
    variantId: "301",
    attributes: { _pet_id: "pet-1" },
  };

  function shopify(existing: { id: string; status: string; order: { id: string; name: string } | null } | null) {
    const calls: { query: string; variables: Record<string, any> }[] = [];
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      const b = JSON.parse(String(init.body));
      calls.push(b);
      if (b.query.includes("FindDraft")) return json({ data: { draftOrders: { nodes: existing ? [existing] : [] } } });
      if (b.query.includes("CreateDraft")) return json({ data: { draftOrderCreate: { draftOrder: { id: "gid://shopify/DraftOrder/70" }, userErrors: [] } } });
      if (b.query.includes("CompleteDraft"))
        return json({ data: { draftOrderComplete: { draftOrder: { id: b.variables.id, status: "COMPLETED", order: { id: "gid://shopify/Order/80", name: "#1080" } }, userErrors: [] } } });
      throw new Error("unexpected");
    }) as unknown as typeof fetch;
    return { calls, api: { shopDomain: "x.myshopify.com", accessToken: "t", fetchImpl } };
  }

  it("creates a 100% off draft with free shipping and completes it", async () => {
    const { calls, api } = shopify(null);
    const out = await createFreeOrderFromDraft(api, input);
    expect(out).toEqual({ draftOrderId: "70", orderId: "80", orderName: "#1080", existing: false });
    expect(calls.map((c) => c.query.match(/(FindDraft|CreateDraft|CompleteDraft)/)![1])).toEqual(["FindDraft", "CreateDraft", "CompleteDraft"]);
    const create = calls[1]!.variables.input;
    expect(create.tags).toEqual(["membership", "pw-m6-abc"]);
    expect(create.purchasingEntity).toEqual({ customerId: "gid://shopify/Customer/555" });
    expect(create.shippingLine.priceWithCurrency.amount).toBe("0.00");
    expect(create.lineItems[0]).toMatchObject({
      variantId: "gid://shopify/ProductVariant/301",
      quantity: 1,
      appliedDiscount: { value: 100, valueType: "PERCENTAGE" },
      customAttributes: [{ key: "_pet_id", value: "pet-1" }],
    });
  });

  it("reuses a completed draft from an earlier run", async () => {
    const { calls, api } = shopify({ id: "gid://shopify/DraftOrder/70", status: "COMPLETED", order: { id: "gid://shopify/Order/80", name: "#1080" } });
    expect(await createFreeOrderFromDraft(api, input)).toMatchObject({ orderId: "80", existing: true });
    expect(calls).toHaveLength(1);
  });

  it("completes a draft an earlier run left open", async () => {
    const { calls, api } = shopify({ id: "gid://shopify/DraftOrder/70", status: "OPEN", order: null });
    expect(await createFreeOrderFromDraft(api, input)).toMatchObject({ orderId: "80", existing: true });
    expect(calls.map((c) => c.query.match(/(FindDraft|CreateDraft|CompleteDraft)/)![1])).toEqual(["FindDraft", "CompleteDraft"]);
  });
});

describe("line item properties", () => {
  const fixture = JSON.parse(readFileSync(new URL("./__fixtures__/orders-paid.json", import.meta.url), "utf8"));

  it("reads `_pet_id` from webhook line items", () => {
    fixture.line_items[0].properties = [{ name: "_pet_id", value: "abc" }, { name: "empty", value: "" }];
    const order = normalizeShopifyOrder(fixture);
    expect(order.lineItems[0]!.properties).toEqual({ _pet_id: "abc" });
    expect(order.lineItems[1]!.properties).toEqual({});
  });

  it("reads custom attributes from the Admin API", () => {
    const payload = graphqlOrderToWebhookPayload({
      id: "gid://shopify/Order/1",
      name: "#1",
      createdAt: "2026-12-14T00:00:00Z",
      lineItems: { nodes: [{ id: "gid://shopify/LineItem/2", sku: "PW-MEMBER-COMPLETE-DOG", title: "Complete Membership", quantity: 1, customAttributes: [{ key: "_pet_id", value: "abc" }] }] },
    } as never);
    expect((payload.line_items as { properties: unknown }[])[0]!.properties).toEqual([{ name: "_pet_id", value: "abc" }]);
  });
});

describe("subscription contracts", () => {
  it("reads the contract, its status and the order that started it", () => {
    expect(normalizeSubscriptionContract({ id: 42, status: "CANCELLED", admin_graphql_api_origin_order_id: "gid://shopify/Order/99" })).toEqual({
      contractId: "42",
      status: "cancelled",
      originOrderId: "99",
    });
    expect(normalizeSubscriptionContract({ id: "43", status: "active", origin_order_id: 100 }).originOrderId).toBe("100");
  });
});
