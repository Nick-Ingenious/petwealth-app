/**
 * Shopify intake against a real database. Run with:
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Uses random Shopify ids, so it can run repeatedly without reseeding.
 */
import { readFileSync } from "node:fs";
import { randomInt, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { and, eq, getDb, schema as s } from "@petwealth/db";
import type { ShopifyTopic } from "@petwealth/integrations/shopify";
import { ALL_PERMISSIONS } from "@petwealth/domain";
import type { StaffContext } from "./context";
import { backfillOrderAttribution, backfillShopifyFulfillments, processShopifyWebhook, syncShopifyOrders, type ShopifyIntakeOptions } from "./services/shopify";

const run = process.env.RUN_DB_TESTS === "1";
const opts: ShopifyIntakeOptions = { acceptTestOrders: false, smsConsentMode: "marketing_consent" };
const fixture = JSON.parse(
  readFileSync(new URL("../../integrations/src/shopify/__fixtures__/orders-paid.json", import.meta.url), "utf8"),
) as Record<string, any>;

/** A fresh copy of the fixture with unique ids so each test is independent. */
function makeOrder(patch: (o: Record<string, any>) => void = () => {}) {
  const o = structuredClone(fixture);
  o.id = 9_000_000_000_000 + randomInt(1e9);
  o.name = `#T${o.id}`;
  o.customer.id = 8_000_000_000_000 + randomInt(1e9);
  o.email = o.customer.email = `shopify.test.${o.customer.id}@example.com`;
  patch(o);
  return o;
}
const deliver = (payload: Record<string, any>, topic: ShopifyTopic = "orders/paid", webhookId = randomUUID()) =>
  processShopifyWebhook({ webhookId, topic, shopDomain: "petwealth-test.myshopify.com", payload }, opts);

describe.skipIf(!run)("shopify intake (db)", () => {
  afterAll(async () => {
    await getDb().$client.end();
  });

  it("creates customer, order and one kit per panel", async () => {
    const out = await deliver(makeOrder());
    expect(out.outcome).toBe("processed");
    if (out.result?.status !== "created") throw new Error("expected created");
    expect(out.result.kitCount).toBe(4); // Cat Complete (3 panels) + Dog Fecal (1)
    expect(out.result.unmapped).toEqual([]);

    const db = getDb();
    const order = await db.query.orders.findFirst({
      where: eq(s.orders.id, out.result.orderId),
      with: { customer: true, kits: true, items: true, shippingAddress: true },
    });
    expect(order).toMatchObject({ totalCents: 36486, source: "shopify", status: "open" });
    expect(order!.customer).toMatchObject({ phone: "+14155550142", smsOptIn: true, firstName: "Jordan" });
    expect(order!.shippingAddress).toMatchObject({ city: "San Francisco", region: "CA" });
    expect(order!.kits.map((k) => `${k.species}:${k.panel}:${k.status}`).sort()).toEqual([
      "cat:fecal:ordered",
      "cat:oral:ordered",
      "cat:respiratory:ordered",
      "dog:fecal:ordered",
    ]);
    const kitEvents = await db.select().from(s.events).where(and(eq(s.events.type, "kit.created"), eq(s.events.entityId, order!.kits[0]!.id)));
    expect(kitEvents).toHaveLength(1);
  });

  it("stores first-visit attribution from the landing page", async () => {
    const out = await deliver(makeOrder((o) => Object.assign(o, { landing_site: "/products/dog-fecal?gclid=Cj0KTEST&utm_campaign=search-fecal", referring_site: "https://www.google.com/" })));
    if (out.result?.status !== "created") throw new Error("expected created");
    const order = await getDb().query.orders.findFirst({ where: eq(s.orders.id, out.result.orderId) });
    expect(order).toMatchObject({ acquisitionChannel: "google_ads", gclid: "Cj0KTEST", utmCampaign: "search-fecal", referringSite: "https://www.google.com/" });
  });

  it("is idempotent across redeliveries and duplicate events", async () => {
    const payload = makeOrder();
    const webhookId = randomUUID();
    expect((await deliver(payload, "orders/paid", webhookId)).outcome).toBe("processed");
    expect((await deliver(payload, "orders/paid", webhookId)).outcome).toBe("duplicate"); // same delivery retried
    const again = await deliver(payload); // same order, new delivery id
    expect(again.result?.status).toBe("duplicate");
    const orders = await getDb().select().from(s.orders).where(eq(s.orders.shopifyOrderId, String(payload.id)));
    expect(orders).toHaveLength(1);
  });

  it("reuses an existing customer matched by email", async () => {
    const first = makeOrder();
    await deliver(first);
    const second = makeOrder((o) => {
      o.customer.id = first.customer.id;
      o.email = o.customer.email = first.email.toUpperCase();
    });
    const out = await deliver(second);
    if (out.result?.status !== "created") throw new Error("expected created");
    const rows = await getDb().select().from(s.customers).where(eq(s.customers.shopifyCustomerId, String(first.customer.id)));
    expect(rows).toHaveLength(1);
  });

  it("flags unrecognised physical products instead of guessing", async () => {
    const out = await deliver(
      makeOrder((o) => {
        o.line_items.push({ ...o.line_items[1], id: 14003, variant_id: 1, sku: null, title: "Mystery Box", price: "10.00" });
        o.line_items.push({ ...o.line_items[1], id: 14004, variant_id: 2, sku: null, title: "Gift Card", requires_shipping: false });
      }),
    );
    if (out.result?.status !== "created") throw new Error("expected created");
    expect(out.result.unmapped).toEqual(["Mystery Box"]);
    const flags = await getDb().select().from(s.events).where(and(eq(s.events.entityId, out.result.orderId), eq(s.events.type, "order.needs_attention")));
    expect(flags).toHaveLength(1);
  });

  it("cancels unshipped kits and is idempotent", async () => {
    const payload = makeOrder();
    const created = await deliver(payload);
    if (created.result?.status !== "created") throw new Error("expected created");
    const cancelled = await deliver({ ...payload, cancelled_at: "2026-11-21T18:00:00Z", cancel_reason: "customer" }, "orders/cancelled");
    expect(cancelled.result).toMatchObject({ status: "cancelled", alreadyShipped: [] });
    if (cancelled.result?.status !== "cancelled") throw new Error("expected cancelled");
    expect(cancelled.result.cancelledKits).toHaveLength(4);
    const kits = await getDb().select().from(s.kits).where(eq(s.kits.orderId, created.result.orderId));
    expect(kits.every((k) => k.status === "cancelled")).toBe(true);
    expect((await deliver({ ...payload, cancelled_at: "2026-11-21T18:00:00Z" }, "orders/cancelled")).result?.status).toBe("duplicate");
  });

  it("ignores test orders and rejects malformed payloads", async () => {
    expect((await deliver(makeOrder((o) => (o.test = true)))).result).toMatchObject({ status: "ignored" });
    const bad = await deliver({ id: 1, nonsense: true });
    expect(bad.outcome).toBe("rejected");
    const [row] = await getDb().select().from(s.webhookEvents).where(eq(s.webhookEvents.status, "failed")).limit(1);
    expect(row?.error).toMatch(/Unrecognised Shopify order payload/);
  });
  it("ships kits from Shopify fulfilments, then marks them delivered", async () => {
    const order = makeOrder();
    const intake = await deliver(order);
    if (intake.result?.status !== "created") throw new Error("expected created");
    const fulfillment = (patch: Record<string, any>) => ({
      id: 7_000_000_000_000 + randomInt(1e9),
      order_id: order.id,
      name: `${order.name}.1`,
      status: "success",
      shipment_status: null,
      tracking_company: "USPS",
      tracking_number: `9400${randomInt(1e9)}`,
      tracking_url: "https://tools.usps.com/go/TrackConfirmAction?tLabels=x",
      created_at: "2026-11-20T15:00:00-05:00",
      updated_at: "2026-11-20T15:00:00-05:00",
      line_items: [{ id: 14001, variant_id: 44000000001, sku: "PW-CAT-COMPLETE", title: "Cat Complete Health Kit", quantity: 1 }],
      ...patch,
    });

    // Partial fulfilment: only the Cat Complete line (3 kits) ships.
    const first = fulfillment({});
    const out = await deliver(first, "fulfillments/create");
    expect(out.result).toMatchObject({ status: "fulfilment_synced", created: true, kitsShipped: 3, kitsDelivered: 0 });
    const db = getDb();
    const orderId = intake.result.orderId;
    const kits = () => db.select().from(s.kits).where(eq(s.kits.orderId, orderId));
    expect((await kits()).map((k) => `${k.species}:${k.status}`).sort()).toEqual(["cat:shipped", "cat:shipped", "cat:shipped", "dog:ordered"]);
    const [ship] = await db.select().from(s.shipments).where(eq(s.shipments.shopifyFulfillmentId, String(first.id)));
    expect(ship).toMatchObject({ direction: "outbound", carrier: "usps", status: "in_transit", trackingNumber: first.tracking_number });
    const [o1] = await db.select().from(s.orders).where(eq(s.orders.id, intake.result.orderId));
    expect(o1!.status).toBe("open");

    // Same delivery again is a no-op.
    expect((await deliver(first, "fulfillments/create")).outcome).toBe("processed");
    expect((await kits()).filter((k) => k.status === "shipped")).toHaveLength(3);

    // Carrier reports delivery through Shopify.
    const delivered = await deliver({ ...first, shipment_status: "delivered", updated_at: "2026-11-22T10:00:00-05:00" }, "fulfillments/update");
    expect(delivered.result).toMatchObject({ status: "fulfilment_synced", created: false, kitsDelivered: 3 });

    // Second fulfilment with no line items ships what's left; the order is then fulfilled.
    const second = await deliver(fulfillment({ name: `${order.name}.2`, tracking_company: "FedEx", tracking_number: `7${randomInt(1e9)}`, line_items: [] }), "fulfillments/create");
    expect(second.result).toMatchObject({ kitsShipped: 1 });
    expect((await kits()).map((k) => k.status).sort()).toEqual(["delivered", "delivered", "delivered", "shipped"]);
    const [o2] = await db.select().from(s.orders).where(eq(s.orders.id, intake.result.orderId));
    expect(o2!.status).toBe("fulfilled");
    // Kits keep no customer email for shipping (the old app never sent one).
    const emails = await db.select().from(s.notifications).where(eq(s.notifications.customerId, o2!.customerId!));
    expect(emails).toHaveLength(0);
  });

  it("ignores fulfilments for orders we never imported", async () => {
    const out = await deliver(
      { id: randomInt(1e9), order_id: 1, status: "success", created_at: "2026-11-20T15:00:00Z", line_items: [] },
      "fulfillments/create",
    );
    expect(out.result).toMatchObject({ status: "ignored", reason: "Order was never imported" });
  });
  it("backfills fulfilments from the Admin API", async () => {
    const order = makeOrder();
    const intake = await deliver(order);
    if (intake.result?.status !== "created") throw new Error("expected created");
    const staff: StaffContext = { kind: "staff", staffId: randomUUID(), email: "ops@petwealth.com", name: null, role: "super_admin", permissions: new Set(ALL_PERMISSIONS), via: "admin_ui" };
    const calls: string[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      if (String(url).endsWith("/admin/oauth/access_token")) {
        const body = new URLSearchParams(String(init.body));
        expect(body.get("grant_type")).toBe("client_credentials");
        return new Response(JSON.stringify({ access_token: "shpat_test", scope: "read_orders,read_fulfillments", expires_in: 86399 }), { status: 200 });
      }
      expect((init.headers as Record<string, string>)["x-shopify-access-token"]).toBe("shpat_test");
      const { variables } = JSON.parse(String(init.body)) as { variables: { id: string } };
      calls.push(variables.id);
      const isOurs = variables.id === `gid://shopify/Order/${order.id}`;
      return new Response(
        JSON.stringify({
          data: {
            order: {
              id: variables.id,
              fulfillments: isOurs
                ? [
                    {
                      id: `gid://shopify/Fulfillment/${randomInt(1e9)}`,
                      name: `${order.name}.1`,
                      status: "SUCCESS",
                      displayStatus: "DELIVERED",
                      createdAt: "2026-11-20T20:00:00Z",
                      updatedAt: "2026-11-22T20:00:00Z",
                      trackingInfo: [{ company: "USPS", number: `9400${randomInt(1e9)}`, url: null }],
                      fulfillmentLineItems: { nodes: [] },
                    },
                  ]
                : [],
            },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    await expect(backfillShopifyFulfillments(staff, { shopDomain: null, accessToken: null })).rejects.toThrow(/SHOPIFY_CLIENT_ID/);
    const out = await backfillShopifyFulfillments(staff, { shopDomain: "petwealth-test.myshopify.com", clientId: "id", clientSecret: "secret", limit: 500, fetchImpl });
    expect(calls).toContain(`gid://shopify/Order/${order.id}`);
    expect(out.errors).toEqual([]);
    const kits = await getDb().select().from(s.kits).where(eq(s.kits.orderId, intake.result.orderId));
    expect(kits.map((k) => k.status)).toEqual(["delivered", "delivered", "delivered", "delivered"]);
  });

  it("takes orders/create for orders that arrive already paid (Faire) or free, and never twice", async () => {
    const faire = makeOrder((o) => (o.name = `#F${o.id}`));
    expect((await deliver(faire, "orders/create")).result?.status).toBe("created");
    expect((await deliver(faire, "orders/paid")).result?.status).toBe("duplicate");

    const pending = makeOrder((o) => (o.financial_status = "pending"));
    expect((await deliver(pending, "orders/create")).result).toMatchObject({ status: "ignored" });
    expect((await deliver(pending, "orders/paid")).result?.status).toBe("created");

    const sample = makeOrder((o) => {
      o.financial_status = "pending";
      o.total_price = "0.00";
    });
    expect((await deliver(sample, "orders/create")).result?.status).toBe("created");
  });

  it("marks fully refunded orders refunded and cancels kits that haven't shipped", async () => {
    const order = makeOrder();
    const intake = await deliver(order);
    if (intake.result?.status !== "created") throw new Error("expected created");

    expect((await deliver({ ...order, financial_status: "partially_refunded" }, "orders/updated")).result).toMatchObject({ status: "ignored" });
    const out = await deliver({ ...order, financial_status: "refunded" }, "orders/updated");
    expect(out.result).toMatchObject({ status: "refunded", alreadyShipped: [] });
    if (out.result?.status !== "refunded") throw new Error("expected refunded");
    expect(out.result.cancelledKits).toHaveLength(4);
    const [row] = await getDb().select().from(s.orders).where(eq(s.orders.id, intake.result.orderId));
    expect(row?.status).toBe("refunded");
    const kits = await getDb().select().from(s.kits).where(eq(s.kits.orderId, intake.result.orderId));
    expect(new Set(kits.map((k) => k.status))).toEqual(new Set(["cancelled"]));
    expect((await deliver({ ...order, financial_status: "refunded" }, "orders/updated")).result?.status).toBe("duplicate");
  });

  it("brings in a paid order on orders/updated if create and paid never arrived", async () => {
    expect((await deliver(makeOrder(), "orders/updated")).result?.status).toBe("created");
    expect((await deliver(makeOrder((o) => (o.financial_status = "refunded")), "orders/updated")).result?.status).toBe("ignored");
  });

  it("syncs orders Shopify has and we don't, with their shipping, and is safe to run again", async () => {
    const staff: StaffContext = { kind: "staff", staffId: randomUUID(), email: "ops@petwealth.com", name: null, role: "super_admin", permissions: new Set(ALL_PERMISSIONS), via: "admin_ui" };
    const already = makeOrder();
    await deliver(already);
    const refundedHere = makeOrder();
    await deliver(refundedHere);
    refundedHere.financial_status = "refunded";
    const missing = makeOrder((o) => (o.name = `#M${o.id}`));
    const unpaid = makeOrder((o) => (o.financial_status = "pending"));
    const cancelled = makeOrder((o) => (o.cancelled_at = "2026-11-20T10:00:00Z"));
    const toGql = (o: Record<string, any>) => ({
      id: `gid://shopify/Order/${o.id}`,
      name: o.name,
      email: o.email,
      phone: null,
      createdAt: o.created_at,
      processedAt: o.processed_at ?? null,
      cancelledAt: o.cancelled_at ?? null,
      cancelReason: o.cancelled_at ? "CUSTOMER" : null,
      test: false,
      displayFinancialStatus: String(o.financial_status).toUpperCase(),
      currencyCode: "USD",
      subtotalPriceSet: { shopMoney: { amount: o.subtotal_price } },
      totalDiscountsSet: { shopMoney: { amount: o.total_discounts } },
      totalTaxSet: { shopMoney: { amount: o.total_tax } },
      totalPriceSet: { shopMoney: { amount: o.total_price } },
      totalShippingPriceSet: { shopMoney: { amount: "0.00" } },
      shippingAddress: o.shipping_address
        ? { ...o.shipping_address, provinceCode: o.shipping_address.province_code, countryCodeV2: o.shipping_address.country_code, firstName: o.shipping_address.first_name, lastName: o.shipping_address.last_name }
        : null,
      billingAddress: null,
      lineItems: {
        nodes: o.line_items.map((li: Record<string, any>) => ({
          id: `gid://shopify/LineItem/${li.id}`,
          sku: li.sku,
          title: li.title,
          quantity: li.quantity,
          requiresShipping: true,
          originalUnitPriceSet: { shopMoney: { amount: li.price } },
        })),
      },
    });
    const tracking = `9400${randomInt(1e9)}`;
    const fetchImpl = (async (url: string, init: RequestInit) => {
      if (String(url).endsWith("/admin/oauth/access_token")) return new Response(JSON.stringify({ access_token: "shpat_test" }), { status: 200 });
      const { query, variables } = JSON.parse(String(init.body)) as { query: string; variables: Record<string, string> };
      if (query.includes("OrdersCreated")) {
        // Order fields only: the app has read_orders, not read_customers or read_products.
        expect(query).not.toMatch(/customer \{|variant \{|product \{/);
        expect(variables.query).toBe("created_at:>='2026-11-01' created_at:<'2026-12-01'");
        return Response.json({ data: { orders: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [already, refundedHere, missing, unpaid, cancelled].map(toGql) } } });
      }
      const ours = variables.id === `gid://shopify/Order/${missing.id}`;
      return Response.json({
        data: {
          order: {
            id: variables.id,
            fulfillments: ours
              ? [{ id: `gid://shopify/Fulfillment/${randomInt(1e9)}`, name: `${missing.name}.1`, status: "SUCCESS", displayStatus: "IN_TRANSIT", createdAt: "2026-11-21T20:00:00Z", updatedAt: "2026-11-21T20:00:00Z", trackingInfo: [{ company: "USPS", number: tracking, url: null }], fulfillmentLineItems: { nodes: [] } }]
              : [],
          },
        },
      });
    }) as unknown as typeof fetch;
    const args = { from: "2026-11-01", to: "2026-12-01", intake: opts, shopDomain: "petwealth-test.myshopify.com", clientId: "id", clientSecret: "secret", fetchImpl };

    const out = await syncShopifyOrders(staff, args);
    expect(out).toMatchObject({ found: 5, alreadyHere: 2, errors: [] });
    expect(out.refunded).toEqual([{ name: refundedHere.name, totalCents: Math.round(Number(refundedHere.total_price) * 100), kitsCancelled: 4 }]);
    expect(out.created.map((c) => c.name)).toEqual([missing.name]);
    expect(out.created[0]!.kits).toBe(4);
    expect(out.skipped.map((x) => x.name).sort()).toEqual([cancelled.name, unpaid.name].sort());
    const [order] = await getDb().select().from(s.orders).where(eq(s.orders.shopifyOrderId, String(missing.id)));
    const kits = await getDb().select().from(s.kits).where(eq(s.kits.orderId, order!.id));
    expect(kits.map((k) => k.status)).toEqual(["shipped", "shipped", "shipped", "shipped"]);

    const again = await syncShopifyOrders(staff, args);
    expect(again).toMatchObject({ alreadyHere: 3, created: [], refunded: [] });
    await expect(syncShopifyOrders(staff, { ...args, to: "2026-11-01" })).rejects.toThrow(/start date/);
  });

  it("backfills first-visit attribution only on orders with none recorded, and is safe to run again", async () => {
    const blank = makeOrder();
    const recorded = makeOrder((o) => Object.assign(o, { landing_site: "/?utm_source=klaviyo&utm_medium=email", referring_site: null }));
    const noVisit = makeOrder();
    const meta = makeOrder();
    const googleOrganicOrPaid = makeOrder();
    const googleFeed = makeOrder();
    for (const o of [blank, recorded, noVisit, meta, googleOrganicOrPaid, googleFeed]) await deliver(o);
    const notHere = makeOrder();
    const visits: Record<string, unknown> = {
      [blank.id]: { landingPage: "https://petwealth.com/products/dog-fecal?gclid=Cj0KBACK", referrerUrl: "https://www.google.com/", utmParameters: { source: "google", medium: "cpc", campaign: "search-fecal" } },
      // Shopify shows a different first visit; ours came from the webhook and must stay.
      [recorded.id]: { landingPage: "https://petwealth.com/?gclid=OVERWRITE", referrerUrl: null, utmParameters: null },
      [noVisit.id]: null,
      [meta.id]: { landingPage: "https://petwealth.com/", referrerUrl: "https://l.facebook.com/", utmParameters: { source: "facebook", medium: "paid", campaign: "bf" } },
      [notHere.id]: { landingPage: "https://petwealth.com/?gclid=X", referrerUrl: null, utmParameters: null },
      // Shopify drops gclid from the stored landing page, so these can't be split into paid and organic.
      [googleOrganicOrPaid.id]: { landingPage: "https://petwealth.com/products/dog-fecal-health-kit", referrerUrl: "https://www.google.com/", source: "Google", utmParameters: null },
      [googleFeed.id]: { landingPage: "https://petwealth.com/", referrerUrl: null, source: "Google", utmParameters: { source: "google", medium: "product_sync", campaign: null } },
    };
    const orders = [blank, recorded, noVisit, meta, notHere, googleOrganicOrPaid, googleFeed];
    const gql = (o: Record<string, any>) => ({
      id: `gid://shopify/Order/${o.id}`,
      name: o.name,
      email: o.email,
      createdAt: o.created_at,
      displayFinancialStatus: "PAID",
      totalPriceSet: { shopMoney: { amount: o.total_price } },
      customerJourneySummary: visits[o.id] === null ? null : { firstVisit: visits[o.id] },
      lineItems: { nodes: [] },
    });
    const fetchImpl = (async (url: string, init: RequestInit) => {
      if (String(url).endsWith("/admin/oauth/access_token")) return new Response(JSON.stringify({ access_token: "shpat_test" }), { status: 200 });
      const { query, variables } = JSON.parse(String(init.body)) as { query: string; variables: { after: string | null; query: string } };
      expect(query).toContain("OrdersCreated");
      expect(variables.query).toBe("created_at:>='2026-11-01' created_at:<'2026-12-01'");
      // Two pages, to exercise the cursor.
      const first = variables.after == null;
      return Response.json({ data: { orders: { pageInfo: { hasNextPage: first, endCursor: first ? "p2" : null }, nodes: (first ? orders.slice(0, 4) : orders.slice(4)).map(gql) } } });
    }) as unknown as typeof fetch;
    const args = { from: "2026-11-01", to: "2026-12-01", shopDomain: "petwealth-test.myshopify.com", clientId: "id", clientSecret: "secret", fetchImpl };
    const row = async (o: Record<string, any>) => (await getDb().select().from(s.orders).where(eq(s.orders.shopifyOrderId, String(o.id))))[0];

    const dry = await backfillOrderAttribution({ ...args, dryRun: true });
    expect(dry).toMatchObject({ checked: 7, notHere: 1, alreadyRecorded: 1, nothingRecorded: 1, googleUnclear: 2, updated: 2, byChannel: { google_ads: 1, meta_ads: 1 }, errors: [] });
    expect(await row(blank)).toMatchObject({ landingSite: null, acquisitionChannel: null });

    const out = await backfillOrderAttribution(args);
    expect(out).toMatchObject({ checked: 7, notHere: 1, alreadyRecorded: 1, nothingRecorded: 1, googleUnclear: 2, updated: 2, byChannel: { google_ads: 1, meta_ads: 1 }, errors: [] });
    expect(await row(blank)).toMatchObject({
      acquisitionChannel: "google_ads",
      landingSite: "https://petwealth.com/products/dog-fecal?gclid=Cj0KBACK",
      referringSite: "https://www.google.com/",
      utmSource: "google",
      utmMedium: "cpc",
      utmCampaign: "search-fecal",
      gclid: "Cj0KBACK",
      fbclid: null,
    });
    expect(await row(meta)).toMatchObject({ acquisitionChannel: "meta_ads", utmCampaign: "bf", referringSite: "https://l.facebook.com/" });
    expect(await row(recorded)).toMatchObject({ acquisitionChannel: "email", landingSite: "/?utm_source=klaviyo&utm_medium=email", gclid: null });
    expect(await row(noVisit)).toMatchObject({ acquisitionChannel: null, landingSite: null });
    expect(await row(googleOrganicOrPaid)).toMatchObject({ acquisitionChannel: null, landingSite: null });
    expect(await row(googleFeed)).toMatchObject({ acquisitionChannel: null, landingSite: null });

    const again = await backfillOrderAttribution(args);
    expect(again).toMatchObject({ updated: 0, alreadyRecorded: 3, nothingRecorded: 1, googleUnclear: 2, notHere: 1 });
    await expect(backfillOrderAttribution({ ...args, to: "2026-11-01" })).rejects.toThrow(/start date/);
  });
});
