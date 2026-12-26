/**
 * Memberships against a real database. Run with:
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Shopify is a fake fetch; ids are random, so it can run repeatedly without reseeding.
 */
import { readFileSync } from "node:fs";
import { randomInt, randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, getDb, schema as s } from "@petwealth/db";
import type { Panel, TargetResult } from "@petwealth/domain";
import type { ShopifyTopic } from "@petwealth/integrations/shopify";
import type { CustomerContext } from "./context";
import { freshKitCode } from "./test-kit-codes";
import { TestEmailSender, type EmailMessage, type EmailSender } from "@petwealth/integrations/email";
import {
  alertTeamOfShopifyCancels,
  appCheckoutUrl,
  checkoutFormFor,
  checkoutPath,
  clearStoreCatalogCache,
  createDueMonth6Kits,
  membershipOffer,
  myMembershipDetail,
  myMemberships,
  myRenewingMemberships,
  pendingShopifyCancels,
  setMonth6Panel,
  shopOffer,
  type StoreOptions,
} from "./services/memberships";
import { deleteMyAccount } from "./services/portal";
import { processShopifyWebhook, type ShopifyIntakeOptions } from "./services/shopify";

const run = process.env.RUN_DB_TESTS === "1";
const opts: ShopifyIntakeOptions = { acceptTestOrders: false, smsConsentMode: "marketing_consent" };
const fixture = JSON.parse(readFileSync(new URL("../../integrations/src/shopify/__fixtures__/orders-paid.json", import.meta.url), "utf8")) as Record<string, any>;

const deliver = (payload: Record<string, any>, topic: ShopifyTopic = "orders/paid") =>
  processShopifyWebhook({ webhookId: randomUUID(), topic, shopDomain: "petwealth-test.myshopify.com", payload }, opts);

/** A customer with one dog, as the portal would have them. */
async function member() {
  const db = getDb();
  const email = `member.${randomInt(1e9)}@example.com`;
  const [customer] = await db.insert(s.customers).values({ email, firstName: "Sam", lastName: "Lee" }).returning();
  const [pet] = await db.insert(s.pets).values({ customerId: customer!.id, name: "Kaia", species: "dog" }).returning();
  return { customer: customer!, pet: pet! };
}

/** A paid membership order: one line, the given SKU, `_pet_id` set (unless null). */
function membershipOrder(email: string, sku: string, petId: string | null, placedAt = "2026-06-01T15:00:00Z") {
  const o = structuredClone(fixture);
  o.id = 9_100_000_000_000 + randomInt(1e9);
  o.name = `#M${o.id}`;
  o.customer.id = 8_100_000_000_000 + randomInt(1e9);
  o.email = o.customer.email = email;
  o.created_at = o.processed_at = placedAt;
  o.line_items = [
    {
      id: 7_000_000_000 + randomInt(1e9),
      variant_id: null,
      product_id: null,
      sku,
      title: sku.includes("COMPLETE") ? "Complete Membership" : "Essentials Membership",
      variant_title: "Dog",
      quantity: 1,
      price: sku.includes("COMPLETE") ? "349.00" : "219.00",
      requires_shipping: true,
      properties: petId ? [{ name: "_pet_id", value: petId }] : [],
    },
  ];
  return o;
}

const ctxFor = (customerId: string, email: string): CustomerContext => ({ kind: "customer", customerId, email, needsOnboarding: false });

/** A completed kit for the pet with a released result: `detected` of 10 targets found. */
async function releasedResult(customerId: string, petId: string, panel: Panel, detected: number, releasedAt: Date) {
  const db = getDb();
  const [kit] = await db
    .insert(s.kits)
    .values({ code: await freshKitCode("dog", panel), customerId, petId, species: "dog", panel, status: "completed", statusChangedAt: releasedAt })
    .returning();
  const targets: TargetResult[] = Array.from({ length: 10 }, (_, i) => {
    const call = i < detected ? "detected" : "not_detected";
    return { labCode: `T${i}`, name: `T${i}`, cq: call === "detected" ? 28 : null, ampStatus: call === "detected" ? "Amp" : "No Amp", call, wells: [] };
  });
  await db
    .insert(s.labResults)
    .values({ kitId: kit!.id, status: "released", healthStatus: detected ? "needs_attention" : "clean", raw: {}, targets, reportedAt: releasedAt, releasedAt });
}

function hash(v: string) {
  let h = 7;
  for (const c of v) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

/** Storefront product JSON for every handle the catalog reads, with ids derived from SKUs. */
function fakeStore(): StoreOptions {
  const variant = (sku: string, price: number, plan?: string) => ({
    id: hash(sku),
    sku,
    price,
    available: true,
    ...(plan ? { selling_plan_allocations: [{ selling_plan_id: hash(plan) }] } : {}),
  });
  const products: Record<string, unknown> = {
    "complete-membership": {
      id: 1,
      variants: ["DOG", "CAT"].map((sp) => variant(`PW-MEMBER-COMPLETE-${sp}`, 34900, "Complete yearly")),
      selling_plan_groups: [{ name: "Complete yearly", selling_plans: [{ id: hash("Complete yearly"), name: "Deliver every year" }] }],
    },
    "essentials-membership": {
      id: 2,
      variants: ["DOG", "CAT"].flatMap((sp) => ["FECAL", "ORAL", "RESPIRATORY"].map((p) => variant(`PW-MEMBER-ESSENTIALS-${sp}-${p}`, 21900, "Essentials yearly"))),
      selling_plan_groups: [{ name: "Essentials yearly", selling_plans: [{ id: hash("Essentials yearly"), name: "Deliver every year" }] }],
    },
  };
  for (const [sp, code] of [
    ["dog", "CAN"],
    ["cat", "FEL"],
  ] as const) {
    for (const [t, sku, price] of [
      ["fecal", "FECAL", 13900],
      ["oral", "ORAL", 12900],
      ["respiratory", "RESP", 12900],
      ["complete", "COMBO", 29900],
    ] as const) {
      products[`${sp}-${t}-health-kit`] = { id: 3, variants: [variant(`PW-${sku}-${code}-${t === "complete" ? "3PK" : "IND"}`, price)] };
    }
  }
  const fetchImpl = (async (url: string) => {
    const handle = /\/products\/(.+)\.js$/.exec(url)?.[1];
    return handle && products[handle] ? new Response(JSON.stringify(products[handle])) : new Response("not found", { status: 404 });
  }) as typeof fetch;
  return { storefrontUrl: "https://shop.example", fetchImpl };
}

/** Shopify for the month 6 kit: drafts are recorded, tags make retries find them. */
function fakeShopify() {
  const store = fakeStore();
  const drafts: Record<string, any>[] = [];
  const tags = new Set<string>();
  const shopify = (async (url: string, init?: RequestInit) => {
    if (url.includes("/oauth/access_token")) return new Response(JSON.stringify({ access_token: "tok" }));
    if (url.includes("/products/")) return store.fetchImpl!(url, init);
    const body = JSON.parse(String(init!.body));
    if (body.query.includes("FindDraft")) {
      const tag = /tag:'(.+)'/.exec(body.variables.query)![1]!;
      const nodes = tags.has(tag) ? [{ id: "gid://shopify/DraftOrder/1", status: "COMPLETED", order: { id: "gid://shopify/Order/2", name: "#2" } }] : [];
      return new Response(JSON.stringify({ data: { draftOrders: { nodes } } }));
    }
    if (body.query.includes("CreateDraft")) {
      drafts.push(body.variables.input);
      for (const t of body.variables.input.tags) tags.add(t);
      return new Response(JSON.stringify({ data: { draftOrderCreate: { draftOrder: { id: "gid://shopify/DraftOrder/1" }, userErrors: [] } } }));
    }
    if (body.query.includes("CompleteDraft")) {
      const draftOrder = { id: "gid://shopify/DraftOrder/1", status: "COMPLETED", order: { id: "gid://shopify/Order/2", name: "#2" } };
      return new Response(JSON.stringify({ data: { draftOrderComplete: { draftOrder, userErrors: [] } } }));
    }
    // The Admin catalog query: say read_products is missing, so the storefront is used.
    return new Response(JSON.stringify({ errors: [{ message: "Access denied", extensions: { code: "ACCESS_DENIED" } }] }));
  }) as typeof fetch;
  const o = { ...store, shopDomain: "x.myshopify.com", clientId: "id", clientSecret: "secret", fetchImpl: shopify, limit: 500 };
  return { o, drafts };
}

const forPet = (drafts: Record<string, any>[], petId: string) => drafts.filter((d) => d.lineItems[0].customAttributes.some((a: { value: string }) => a.value === petId));

describe.skipIf(!run)("memberships (db)", () => {
  beforeEach(() => clearStoreCatalogCache());
  afterAll(async () => {
    await getDb().$client.end();
  });

  it("starts a membership for the pet and ships the first kit", async () => {
    const { customer, pet } = await member();
    const out = await deliver(membershipOrder(customer.email, "PW-MEMBER-ESSENTIALS-DOG-ORAL", pet.id));
    if (out.result?.status !== "created") throw new Error(`expected created, got ${JSON.stringify(out.result)}`);
    expect(out.result.unmapped).toEqual([]);
    expect(out.result.memberships).toEqual([{ membershipId: expect.any(String), change: "started" }]);

    const order = await getDb().query.orders.findFirst({ where: eq(s.orders.id, out.result.orderId), with: { kits: true } });
    expect(order!.kits.map((k) => `${k.species}:${k.panel}`)).toEqual(["dog:oral"]);

    const [m] = await myMemberships(ctxFor(customer.id, customer.email));
    expect(m).toMatchObject({
      petId: pet.id,
      plan: "essentials",
      firstPanel: "oral",
      startedAt: "2026-06-01T15:00:00.000Z",
      renewsAt: "2027-06-01T15:00:00.000Z",
      month6At: "2026-12-01T15:00:00.000Z",
      month6Panel: "oral",
      month6Sent: false,
    });
  });

  it("ships the Complete Health Kit for Complete", async () => {
    const { customer, pet } = await member();
    const out = await deliver(membershipOrder(customer.email, "PW-MEMBER-COMPLETE-DOG", pet.id));
    if (out.result?.status !== "created") throw new Error("expected created");
    const kits = await getDb().select().from(s.kits).where(eq(s.kits.orderId, out.result.orderId));
    expect(kits.map((k) => k.panel).sort()).toEqual(["fecal", "oral", "respiratory"]);
  });

  it("renews the same membership a year later, even without `_pet_id`", async () => {
    const { customer, pet } = await member();
    await deliver(membershipOrder(customer.email, "PW-MEMBER-COMPLETE-DOG", pet.id, "2025-06-01T15:00:00Z"));
    const renewal = await deliver(membershipOrder(customer.email, "PW-MEMBER-COMPLETE-DOG", null, "2026-06-01T15:00:00Z"));
    if (renewal.result?.status !== "created") throw new Error("expected created");
    expect(renewal.result.memberships?.[0]?.change).toBe("renewed");
    const rows = await getDb().select().from(s.memberships).where(eq(s.memberships.petId, pet.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ startedAt: new Date("2025-06-01T15:00:00Z"), renewsAt: new Date("2027-06-01T15:00:00Z") });
  });

  it("flags an order whose pet can't be found", async () => {
    const { customer } = await member();
    const out = await deliver(membershipOrder(customer.email, "PW-MEMBER-COMPLETE-DOG", randomUUID()));
    if (out.result?.status !== "created") throw new Error("expected created");
    expect(out.result.memberships).toEqual([{ membershipId: null, change: "needs_attention", reason: "The membership's pet wasn't found" }]);
    const flagged = await getDb()
      .select()
      .from(s.events)
      .where(and(eq(s.events.entityId, out.result.orderId), eq(s.events.type, "order.needs_attention")));
    expect(flagged).toHaveLength(1);
  });

  it("keeps the membership with the pet's owner when checkout used another email", async () => {
    const { customer, pet } = await member();
    await deliver(membershipOrder(`other.${randomInt(1e9)}@example.com`, "PW-MEMBER-COMPLETE-DOG", pet.id));
    const [m] = await getDb().select().from(s.memberships).where(eq(s.memberships.petId, pet.id));
    expect(m!.customerId).toBe(customer.id);
  });

  it("cancels when the order is cancelled, and links a subscription contract", async () => {
    const { customer, pet } = await member();
    const order = membershipOrder(customer.email, "PW-MEMBER-COMPLETE-DOG", pet.id);
    await deliver(order);
    const linked = await deliver({ id: 5_000 + randomInt(1e9), status: "ACTIVE", origin_order_id: order.id }, "subscription_contracts/create");
    expect(linked.result).toMatchObject({ status: "membership_updated", change: "contract_linked" });

    await deliver({ ...order, cancelled_at: "2026-06-02T00:00:00Z", cancel_reason: "customer" }, "orders/cancelled");
    const [m] = await getDb().select().from(s.memberships).where(eq(s.memberships.petId, pet.id));
    expect(m).toMatchObject({ status: "cancelled", cancelReason: "Order cancelled in Shopify (customer)" });
    expect((await myMemberships(ctxFor(customer.id, customer.email)))[0]!.state).toBe("cancelled");
  });

  it("cancels when Shopify cancels the subscription contract", async () => {
    const { customer, pet } = await member();
    const order = membershipOrder(customer.email, "PW-MEMBER-ESSENTIALS-DOG-FECAL", pet.id);
    await deliver(order);
    const contractId = 6_000 + randomInt(1e9);
    await deliver({ id: contractId, status: "ACTIVE", origin_order_id: order.id }, "subscription_contracts/create");
    const out = await deliver({ id: contractId, status: "CANCELLED", origin_order_id: order.id }, "subscription_contracts/cancel");
    expect(out.result).toMatchObject({ change: "cancelled" });
  });

  it("ends the membership when the account is deleted, and lists its subscription until Shopify cancels it", async () => {
    const { customer, pet } = await member();
    const ctx = ctxFor(customer.id, customer.email);
    const order = membershipOrder(customer.email, "PW-MEMBER-COMPLETE-DOG", pet.id);
    await deliver(order);
    const contractId = 7_000 + randomInt(1e9);
    await deliver({ id: contractId, status: "ACTIVE", origin_order_id: order.id }, "subscription_contracts/create");
    expect(await myRenewingMemberships(ctx, { storefrontUrl: "https://petwealth.com" })).toEqual({
      petNames: ["Kaia"],
      accountUrl: "https://petwealth.com/account",
    });

    const deleted = await deleteMyAccount(ctx, { confirm: "DELETE" });
    expect(deleted.membershipsEnded).toBe(1);
    const [m] = await getDb().select().from(s.memberships).where(eq(s.memberships.shopifyOrderId, String(order.id)));
    expect(m).toMatchObject({ status: "cancelled", cancelReason: "Account deleted", petId: null });
    expect(m!.shopifyCancelPendingAt).toBeInstanceOf(Date);
    const pending = (await pendingShopifyCancels()).find((p) => p.membershipId === m!.id);
    expect(pending).toMatchObject({ plan: "complete", shopifyOrderName: order.name });
    expect(pending!.shopifySubscriptionContractId).toContain(String(contractId));
    const [mine] = await getDb().select().from(s.orders).where(eq(s.orders.shopifyOrderId, String(order.id)));
    const flags = await getDb()
      .select()
      .from(s.events)
      .where(and(eq(s.events.entityId, mine!.id), eq(s.events.type, "order.needs_attention")));
    expect(flags).toHaveLength(1);

    // The team gets one email for it; a failed send leaves it for the next cron run.
    const adminUrl = "https://admin.example.test";
    const failing: EmailSender = { name: "test", send: async (_: EmailMessage) => Promise.reject(new Error("Resend is down")) };
    await expect(alertTeamOfShopifyCancels({ sender: failing, adminUrl })).rejects.toThrow("Resend is down");
    const [stillDue] = await getDb().select().from(s.memberships).where(eq(s.memberships.id, m!.id));
    expect(stillDue!.shopifyCancelAlertedAt).toBeNull();

    const sender = new TestEmailSender();
    const alert = await alertTeamOfShopifyCancels({ sender, adminUrl });
    expect(alert.alerted).toBeGreaterThanOrEqual(1);
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]!.to).toBe("support@petwealth.com");
    expect(sender.sent[0]!.subject).toMatch(/^\d+ Shopify subscriptions? to cancel$/);
    expect(sender.sent[0]!.text).toContain(`Complete membership (dog), order ${order.name}, contract `);
    expect(sender.sent[0]!.html).toContain(`href="${adminUrl}/orders/${mine!.id}"`);
    const [alerted] = await getDb().select().from(s.memberships).where(eq(s.memberships.id, m!.id));
    expect(alerted!.shopifyCancelAlertedAt).toBeInstanceOf(Date);
    const again = new TestEmailSender();
    await alertTeamOfShopifyCancels({ sender: again, adminUrl, to: "ops@example.test" });
    expect(again.sent.every((e) => !e.text.includes(String(order.name)))).toBe(true);

    // The team cancels it in Shopify: it leaves the list.
    const out = await deliver({ id: contractId, status: "CANCELLED", origin_order_id: order.id }, "subscription_contracts/cancel");
    expect(out.result).toMatchObject({ change: "cancel_confirmed" });
    expect((await pendingShopifyCancels()).some((p) => p.membershipId === m!.id)).toBe(false);
  });

  it("builds checkout forms with the variant, the yearly plan and `_pet_id`", async () => {
    const { customer, pet } = await member();
    const store = fakeStore();
    const offer = await membershipOffer(ctxFor(customer.id, customer.email), pet.id, store);
    expect(offer.complete!.forms.complete).toEqual({
      action: "https://shop.example/cart/add",
      fields: {
        id: String(hash("PW-MEMBER-COMPLETE-DOG")),
        quantity: "1",
        selling_plan: String(hash("Complete yearly")),
        "properties[_pet_id]": pet.id,
        return_to: "/checkout",
      },
    });
    expect(Object.keys(offer.essentials!.forms).sort()).toEqual(["fecal", "oral", "respiratory"]);
    expect(offer.essentials!.forms.oral!.fields.id).toBe(String(hash("PW-MEMBER-ESSENTIALS-DOG-ORAL")));

    // Someone else's pet is not found.
    const other = await member();
    await expect(membershipOffer(ctxFor(other.customer.id, other.customer.email), pet.id, store)).rejects.toThrow(/not found/);

    const shop = await shopOffer("cat", store);
    expect(shop.map((i) => `${i.testType}:${i.priceCents}`)).toEqual(["complete:29900", "fecal:13900", "oral:12900", "respiratory:12900"]);
    expect(shop[0]!.form.fields).not.toHaveProperty("selling_plan");
  });

  it("makes an in-app checkout with tracking off, filled in from the customer's own account", async () => {
    const { customer, pet } = await member();
    await getDb().insert(s.addresses).values([
      { customerId: customer.id, line1: "9 Old Rd", city: "Tampa", region: "FL", postalCode: "33601" },
      { customerId: customer.id, line1: "1 Main St", city: "Miami", region: "FL", postalCode: "33101", isDefault: true },
    ]);
    const ctx = ctxFor(customer.id, customer.email);
    const store = fakeStore();
    const carts: { query: string; variables: { input: Record<string, any> } }[] = [];
    let refuseBuyer = false;
    const o: StoreOptions = {
      ...store,
      fetchImpl: (async (url: string, init?: RequestInit) => {
        if (!url.includes("/graphql.json")) return store.fetchImpl!(url, init);
        const body = JSON.parse(String(init!.body));
        carts.push(body);
        const refused = refuseBuyer && body.variables.input.buyerIdentity;
        return new Response(JSON.stringify({ data: { cartCreate: { cart: refused ? null : { checkoutUrl: "https://shop.example/c?_cs=x" }, userErrors: refused ? [{ message: "Email is invalid" }] : [] } } }));
      }) as typeof fetch,
    };
    const f = (await membershipOffer(ctx, pet.id, store)).complete!.forms.complete!.fields;
    const q = { variant: f.id, plan: f.selling_plan, pet: pet.id };

    expect(await appCheckoutUrl(ctx, o, q)).toBe("https://shop.example/c?_cs=x");
    expect(carts[0]!.query).toContain("marketing: false");
    expect(carts[0]!.variables.input.lines[0].attributes).toEqual([{ key: "_pet_id", value: pet.id }]);
    expect(carts[0]!.variables.input.buyerIdentity.email).toBe(customer.email);
    expect(carts[0]!.variables.input.delivery.addresses[0].address.deliveryAddress).toMatchObject({ firstName: "Sam", address1: "1 Main St", zip: "33101" });

    // Details Shopify refuses: still a checkout, still without tracking.
    refuseBuyer = true;
    carts.length = 0;
    expect(await appCheckoutUrl(ctx, o, q)).toBe("https://shop.example/c?_cs=x");
    expect(carts).toHaveLength(2);
    expect(carts[1]!.query).toContain("marketing: false");
    expect(carts[1]!.variables.input).not.toHaveProperty("buyerIdentity");

    // Someone else's pet, or a product we don't sell: no cart at all.
    carts.length = 0;
    const other = await member();
    await expect(appCheckoutUrl(ctxFor(other.customer.id, other.customer.email), o, q)).rejects.toThrow(/not found/);
    await expect(appCheckoutUrl(ctx, o, { variant: "123" })).rejects.toThrow(/not found/);
    expect(carts).toHaveLength(0);
  });

  it("rebuilds a checkout link from the app only for real variants with their own plan", async () => {
    const { customer, pet } = await member();
    const store = fakeStore();
    const offer = await membershipOffer(ctxFor(customer.id, customer.email), pet.id, store);
    const form = offer.essentials!.forms.oral!;
    const q = Object.fromEntries(new URL(`https://x${checkoutPath(form)}`).searchParams);
    expect(q).toEqual({ variant: form.fields.id, plan: form.fields.selling_plan, pet: pet.id });
    expect(await checkoutFormFor(store, q)).toEqual(form);

    const kit = (await shopOffer("dog", store))[1]!.form;
    expect(await checkoutFormFor(store, { variant: kit.fields.id })).toEqual(kit);

    // Wrong plan, missing or bad pet, a plan on a kit, or an unknown variant: nothing.
    expect(await checkoutFormFor(store, { ...q, plan: String(hash("Complete yearly")) })).toBeNull();
    expect(await checkoutFormFor(store, { ...q, pet: null })).toBeNull();
    expect(await checkoutFormFor(store, { ...q, pet: "not-a-uuid" })).toBeNull();
    expect(await checkoutFormFor(store, { variant: kit.fields.id, plan: q.plan })).toBeNull();
    expect(await checkoutFormFor(store, { variant: "123" })).toBeNull();
  });

  it("orders the month 6 kit once per membership year", async () => {
    const { customer, pet } = await member();
    await deliver(membershipOrder(customer.email, "PW-MEMBER-ESSENTIALS-DOG-RESPIRATORY", pet.id, "2026-01-10T15:00:00Z"));
    const { o, drafts } = fakeShopify();

    // Five months in: not yet.
    await createDueMonth6Kits({ ...o, now: new Date("2026-06-09T00:00:00Z") });
    expect(forPet(drafts, pet.id)).toHaveLength(0);

    const first = await createDueMonth6Kits({ ...o, now: new Date("2026-07-11T00:00:00Z") });
    const mine = forPet(drafts, pet.id);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.lineItems[0].variantId).toBe(`gid://shopify/ProductVariant/${hash("PW-RESP-CAN-IND")}`);
    expect(mine[0]!.lineItems[0].appliedDiscount).toMatchObject({ value: 100, valueType: "PERCENTAGE" });
    expect(first.created.some((c) => c.shopifyOrderName === "#2")).toBe(true);

    // Running again changes nothing.
    await createDueMonth6Kits({ ...o, now: new Date("2026-07-12T00:00:00Z") });
    expect(forPet(drafts, pet.id)).toHaveLength(1);
    const [m] = await myMemberships(ctxFor(customer.id, customer.email));
    expect(m!.month6Sent).toBe(true);
  });

  it("orders the month 6 test the customer picked, and locks it once it's on its way", async () => {
    const { customer, pet } = await member();
    const ctx = ctxFor(customer.id, customer.email);
    await deliver(
      membershipOrder(customer.email, "PW-MEMBER-COMPLETE-DOG", pet.id, "2026-01-12T15:00:00Z"),
    );
    const { o, drafts } = fakeShopify();

    const before = (await myMemberships(ctx))[0]!;
    expect(before).toMatchObject({
      month6Panel: "fecal",
      month6Picked: false,
      month6Changeable: true,
    });

    const picked = await setMonth6Panel(ctx, { petId: pet.id, panel: "oral" });
    expect(picked).toMatchObject({
      month6Panel: "oral",
      month6Picked: true,
      month6Changeable: true,
    });
    await expect(setMonth6Panel(ctx, { petId: pet.id, panel: "teeth" })).rejects.toMatchObject({
      status: 422,
    });

    // Another customer can't change it.
    const other = await member();
    await expect(
      setMonth6Panel(ctxFor(other.customer.id, other.customer.email), {
        petId: pet.id,
        panel: "fecal",
      }),
    ).rejects.toMatchObject({ status: 404 });

    await createDueMonth6Kits({ ...o, now: new Date("2026-07-13T00:00:00Z") });
    const mine = forPet(drafts, pet.id);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.lineItems[0].variantId).toBe(
      `gid://shopify/ProductVariant/${hash("PW-ORAL-CAN-IND")}`,
    );

    const after = (await myMemberships(ctx))[0]!;
    expect(after).toMatchObject({ month6Panel: "oral", month6Sent: true, month6Changeable: false });
    await expect(
      setMonth6Panel(ctx, { petId: pet.id, panel: "respiratory" }),
    ).rejects.toMatchObject({ status: 409 });
    const row = await getDb().query.memberships.findFirst({
      where: eq(s.memberships.petId, pet.id),
    });
    expect(row!.month6PanelChoice).toBe("oral");
  });

  it("follows up a Complete member's oral findings at month 6, unless they pick another test", async () => {
    const { customer, pet } = await member();
    const ctx = ctxFor(customer.id, customer.email);
    await deliver(membershipOrder(customer.email, "PW-MEMBER-COMPLETE-DOG", pet.id, "2026-01-15T15:00:00Z"));
    // The Complete Health Kit's results: oral found 2, fecal and respiratory all clear.
    await releasedResult(customer.id, pet.id, "oral", 2, new Date("2026-02-01T15:00:00Z"));
    await releasedResult(customer.id, pet.id, "fecal", 0, new Date("2026-02-01T15:00:00Z"));
    await releasedResult(customer.id, pet.id, "respiratory", 0, new Date("2026-02-01T15:00:00Z"));

    expect((await myMemberships(ctx))[0]).toMatchObject({ month6Panel: "oral", month6Picked: false });
    expect((await myMembershipDetail(ctx, pet.id, { storefrontUrl: "https://shop.example" })).membership).toMatchObject({ month6Panel: "oral" });

    const { o, drafts } = fakeShopify();
    await createDueMonth6Kits({ ...o, now: new Date("2026-07-16T00:00:00Z") });
    const mine = forPet(drafts, pet.id);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.lineItems[0].variantId).toBe(`gid://shopify/ProductVariant/${hash("PW-ORAL-CAN-IND")}`);

    // The month 6 kit's own result, after month 6, doesn't change what was sent.
    await releasedResult(customer.id, pet.id, "respiratory", 4, new Date("2026-08-01T15:00:00Z"));
    expect((await myMemberships(ctx))[0]).toMatchObject({ month6Panel: "oral", month6Sent: true });

    // A customer's pick still wins over the findings.
    const other = await member();
    const otherCtx = ctxFor(other.customer.id, other.customer.email);
    await deliver(membershipOrder(other.customer.email, "PW-MEMBER-COMPLETE-DOG", other.pet.id, "2026-01-15T15:00:00Z"));
    await releasedResult(other.customer.id, other.pet.id, "oral", 3, new Date("2026-02-01T15:00:00Z"));
    expect(await setMonth6Panel(otherCtx, { petId: other.pet.id, panel: "respiratory" })).toMatchObject({ month6Panel: "respiratory" });
  });

  it("can't change the pick while the month 6 kit is being made", async () => {
    const { customer, pet } = await member();
    const ctx = ctxFor(customer.id, customer.email);
    await deliver(
      membershipOrder(
        customer.email,
        "PW-MEMBER-ESSENTIALS-DOG-FECAL",
        pet.id,
        "2026-01-14T15:00:00Z",
      ),
    );
    // The cron's claim, before Shopify answers.
    const row = await getDb().query.memberships.findFirst({
      where: eq(s.memberships.petId, pet.id),
    });
    await getDb()
      .update(s.memberships)
      .set({ month6KitPeriodStart: row!.currentPeriodStart })
      .where(eq(s.memberships.id, row!.id));
    await expect(setMonth6Panel(ctx, { petId: pet.id, panel: "oral" })).rejects.toMatchObject({
      status: 409,
    });
    expect((await myMemberships(ctx))[0]).toMatchObject({
      month6Panel: "fecal",
      month6Sent: false,
      month6Changeable: false,
    });
  });

  it("starts each year with the default month 6 test again", async () => {
    const { customer, pet } = await member();
    const ctx = ctxFor(customer.id, customer.email);
    await deliver(
      membershipOrder(
        customer.email,
        "PW-MEMBER-ESSENTIALS-DOG-ORAL",
        pet.id,
        "2025-12-20T15:00:00Z",
      ),
    );
    await setMonth6Panel(ctx, { petId: pet.id, panel: "respiratory" });
    await deliver(
      membershipOrder(
        customer.email,
        "PW-MEMBER-ESSENTIALS-DOG-ORAL",
        pet.id,
        "2026-12-10T15:00:00Z",
      ),
    );
    expect((await myMemberships(ctx))[0]).toMatchObject({
      month6Panel: "oral",
      month6Picked: false,
      month6Changeable: true,
    });
  });

  it("shows one pet's membership with where its kits are", async () => {
    const { customer, pet } = await member();
    const ctx = ctxFor(customer.id, customer.email);
    const store = { storefrontUrl: "https://shop.example" };

    const none = await myMembershipDetail(ctx, pet.id, store);
    expect(none).toMatchObject({
      membership: null,
      firstKit: null,
      month6Kit: null,
      accountUrl: "https://shop.example/account",
    });

    const out = await deliver(membershipOrder(customer.email, "PW-MEMBER-COMPLETE-DOG", pet.id));
    if (out.result?.status !== "created") throw new Error("expected created");
    const fresh = await myMembershipDetail(ctx, pet.id, store);
    expect(fresh.membership).toMatchObject({ plan: "complete", state: "active" });
    expect(fresh.firstKit).toMatchObject({ status: "preparing", at: null });

    const kits = await getDb().select().from(s.kits).where(eq(s.kits.orderId, out.result.orderId));
    await getDb()
      .update(s.kits)
      .set({ status: "shipped", shippedAt: new Date("2026-06-03T12:00:00Z") })
      .where(eq(s.kits.orderId, out.result.orderId));
    expect((await myMembershipDetail(ctx, pet.id, store)).firstKit).toMatchObject({
      status: "sent",
      at: "2026-06-03T12:00:00.000Z",
    });

    await getDb()
      .update(s.kits)
      .set({ status: "completed", completedAt: new Date("2026-06-12T12:00:00Z") })
      .where(eq(s.kits.id, kits[0]!.id));
    expect((await myMembershipDetail(ctx, pet.id, store)).firstKit?.status).toBe("sent");
    await getDb()
      .update(s.kits)
      .set({ status: "completed", completedAt: new Date("2026-06-14T12:00:00Z") })
      .where(and(eq(s.kits.orderId, out.result.orderId), eq(s.kits.status, "shipped")));
    expect((await myMembershipDetail(ctx, pet.id, store)).firstKit).toMatchObject({
      status: "done",
      at: "2026-06-14T12:00:00.000Z",
    });

    const stranger = await member();
    await expect(
      myMembershipDetail(ctxFor(stranger.customer.id, stranger.customer.email), pet.id, store),
    ).rejects.toMatchObject({ status: 404 });
  });
});
