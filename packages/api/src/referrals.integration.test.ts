/**
 * Refer a friend against a real database. Run with:
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Shopify is a fake fetch; ids are random, so it can run repeatedly without reseeding.
 */
import { readFileSync } from "node:fs";
import { randomInt, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { and, eq, getDb, schema as s } from "@petwealth/db";
import { TestEmailSender } from "@petwealth/integrations/email";
import type { PushMessage, PushSender } from "@petwealth/integrations/push";
import type { ShopifyTopic } from "@petwealth/integrations/shopify";
import type { CustomerContext } from "./context";
import type { StoreOptions } from "./services/memberships";
import { deliverQueuedPushes } from "./services/push";
import { ensureReferralCode, getReferralSummary, issueReferralRewards } from "./services/referrals";
import { processShopifyWebhook, type ShopifyIntakeOptions } from "./services/shopify";

const run = process.env.RUN_DB_TESTS === "1";
const opts: ShopifyIntakeOptions = { acceptTestOrders: false, smsConsentMode: "marketing_consent" };
const fixture = JSON.parse(readFileSync(new URL("../../integrations/src/shopify/__fixtures__/orders-paid.json", import.meta.url), "utf8")) as Record<string, any>;

const deliver = (payload: Record<string, any>, topic: ShopifyTopic = "orders/paid") =>
  processShopifyWebhook({ webhookId: randomUUID(), topic, shopDomain: "petwealth-test.myshopify.com", payload }, opts);

/** Shopify's Admin GraphQL, faked: records every call by operation name. */
function fakeShopify() {
  const calls: { op: string; variables: Record<string, any> }[] = [];
  const existing = new Map<string, string>();
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    const { query, variables } = JSON.parse(String(init.body)) as { query: string; variables: Record<string, any> };
    const op = /(?:query|mutation)\s+(\w+)/.exec(query)![1]!;
    calls.push({ op, variables });
    const data = (() => {
      switch (op) {
        case "FindCode":
          return { codeDiscountNodeByCode: existing.has(variables.code) ? { id: existing.get(variables.code) } : null };
        case "CreateCode": {
          const id = `gid://shopify/DiscountCodeNode/${randomInt(1e9)}`;
          existing.set(variables.input.code, id);
          return { discountCodeBasicCreate: { codeDiscountNode: { id }, userErrors: [] } };
        }
        default:
          throw new Error(`unexpected ${op}`);
      }
    })();
    return new Response(JSON.stringify({ data }), { status: 200 });
  }) as unknown as typeof fetch;
  const store: StoreOptions = { shopDomain: "petwealth-test.myshopify.com", accessToken: "shpat_test", storefrontUrl: "https://petwealth.com", fetchImpl };
  return { calls, store, ops: () => calls.map((c) => c.op) };
}

async function customerWithPet(petName: string | null, firstName = "Nick") {
  const db = getDb();
  const [customer] = await db.insert(s.customers).values({ email: `referrer.${randomInt(1e9)}@example.com`, firstName, lastName: "Ingram" }).returning();
  if (petName) await db.insert(s.pets).values({ customerId: customer!.id, name: petName, species: "dog" });
  return customer!;
}

/** A paid kit order from a new customer (or `email`), using `codes`. */
function friendOrder(codes: string[], email?: string) {
  const o = structuredClone(fixture);
  o.id = 9_200_000_000_000 + randomInt(1e9);
  o.name = `#R${o.id}`;
  o.customer.id = 8_200_000_000_000 + randomInt(1e9);
  o.email = o.customer.email = email ?? `friend.${o.customer.id}@example.com`;
  o.customer.first_name = "Sam";
  o.customer.last_name = "rivera";
  o.discount_codes = codes.map((code) => ({ code, amount: "20.00", type: "percentage" }));
  return o;
}

const shipped = (order: Record<string, any>) => ({
  id: 7_200_000_000_000 + randomInt(1e9),
  order_id: order.id,
  name: `${order.name}.1`,
  status: "success",
  shipment_status: null,
  tracking_company: "USPS",
  tracking_number: `9400${randomInt(1e9)}`,
  created_at: "2026-12-10T15:00:00-05:00",
  updated_at: "2026-12-10T15:00:00-05:00",
  line_items: [],
});

const ctxFor = (c: { id: string; email: string }): CustomerContext => ({ kind: "customer", customerId: c.id, email: c.email, needsOnboarding: false });

async function referralFor(orderShopifyId: number) {
  const db = getDb();
  const order = await db.query.orders.findFirst({ where: eq(s.orders.shopifyOrderId, String(orderShopifyId)) });
  return order ? db.query.referrals.findFirst({ where: eq(s.referrals.orderId, order.id) }) : undefined;
}

async function referralEvents(orderShopifyId: number) {
  const db = getDb();
  const order = await db.query.orders.findFirst({ where: eq(s.orders.shopifyOrderId, String(orderShopifyId)) });
  const rows = await db.select({ type: s.events.type, payload: s.events.payload }).from(s.events).where(and(eq(s.events.entityType, "order"), eq(s.events.entityId, order!.id)));
  return rows.filter((r) => r.type.startsWith("referral."));
}

describe.skipIf(!run)("refer a friend (db)", () => {
  afterAll(async () => {
    await getDb().$client.end();
  });

  it("makes the customer's code once, named for their pet, as a 20% once-per-customer Shopify code", async () => {
    const referrer = await customerWithPet("Biscuit");
    const shop = fakeShopify();

    const first = await ensureReferralCode(referrer.id, shop.store, { now: new Date("2026-12-15T12:00:00Z") });
    expect(first.ready).toBe(true);
    expect(first.code).toMatch(/^BISCUIT-[A-HJ-NP-Z2-9]{3}$/);
    expect(shop.ops()).toEqual(["FindCode", "CreateCode"]);
    expect(shop.calls.at(-1)!.variables.input).toMatchObject({
      code: first.code,
      startsAt: "2026-12-15T12:00:00.000Z",
      context: { all: "ALL" },
      customerGets: { value: { percentage: 0.2 }, items: { all: true }, appliesOnOneTimePurchase: true, appliesOnSubscription: true },
      recurringCycleLimit: 1,
      appliesOncePerCustomer: true,
    });

    // Second visit: same code, Shopify isn't asked again.
    expect(await ensureReferralCode(referrer.id, shop.store)).toEqual({ code: first.code, ready: true });
    expect(shop.calls).toHaveLength(2);
  });

  it("keeps the code but isn't ready without the Admin API, and falls back to the first name", async () => {
    const referrer = await customerWithPet(null, "Angelo");
    const out = await ensureReferralCode(referrer.id, { storefrontUrl: "https://petwealth.com" });
    expect(out).toMatchObject({ ready: false, error: "Shopify Admin API isn't configured" });
    expect(out.code).toMatch(/^ANGELO-/);
  });

  it("credits the referrer when the friend's first order ships, then issues one $20 code", async () => {
    const referrer = await customerWithPet("Mochi");
    const shop = fakeShopify();
    const { code } = await ensureReferralCode(referrer.id, shop.store);
    const db = getDb();
    const newPhone = `ExponentPushToken[${randomUUID()}]`;
    await db.insert(s.pushTokens).values([
      { customerId: referrer.id, token: newPhone, platform: "ios", appVersion: "1.0.2" },
      // An older app has no Refer a friend screen, so the push skips it.
      { customerId: referrer.id, token: `ExponentPushToken[${randomUUID()}]`, platform: "ios", appVersion: null },
    ]);

    // Typed in lower case at checkout: still theirs.
    const order = friendOrder([code.toLowerCase()]);
    expect((await deliver(order)).result?.status).toBe("created");
    expect(await referralFor(order.id)).toMatchObject({ referrerCustomerId: referrer.id, status: "joined", code });
    expect((await referralEvents(order.id)).map((e) => e.type)).toEqual(["referral.joined"]);

    // Nothing to reward until it ships.
    const sender = new TestEmailSender();
    await issueReferralRewards({ store: shop.store, sender });
    expect(sender.sent.filter((m) => m.to === referrer.email)).toHaveLength(0);

    await deliver(shipped(order), "fulfillments/create");
    expect(await referralFor(order.id)).toMatchObject({ status: "earned" });

    const before = shop.calls.length;
    await issueReferralRewards({ store: shop.store, sender });
    const r = await referralFor(order.id);
    expect(r).toMatchObject({ status: "rewarded" });
    expect(r!.rewardCode).toMatch(/^THANKS-[A-HJ-NP-Z2-9]{6}$/);
    const reward = shop.calls.slice(before).find((c) => c.op === "CreateCode" && c.variables.input.code === r!.rewardCode)!.variables.input;
    expect(reward).toMatchObject({
      context: { all: "ALL" },
      customerGets: { value: { discountAmount: { amount: "20.00", appliesOnEachItem: false } } },
      usageLimit: 1,
      appliesOncePerCustomer: true,
    });
    const mail = sender.sent.find((m) => m.to === referrer.email)!;
    expect(mail.subject).toBe("Thank you! Here's $20 off your next order");
    expect(mail.text).toContain("Sam R. used your code");
    expect(mail.text).toContain(r!.rewardCode!);

    // The push reads as a thank you and opens Refer a friend.
    const [queued] = await db
      .select()
      .from(s.notifications)
      .where(and(eq(s.notifications.customerId, referrer.id), eq(s.notifications.template, "referral_reward")));
    const pushes: PushMessage[] = [];
    const push: PushSender = { name: "test", send: async (m) => (pushes.push(m), m.to.map((token) => ({ token, ok: true as const, id: randomUUID() }))) };
    await deliverQueuedPushes({ sender: push, ids: [queued!.id], now: () => Date.now() + 10 * 60_000 });
    expect(pushes).toEqual([
      expect.objectContaining({ to: [newPhone], title: "You earned $20", body: "Your friend's order is on its way. Your $20 code is in the app.", data: { path: "/v2/refer" } }),
    ]);

    // Running again issues nothing more.
    await issueReferralRewards({ store: shop.store, sender });
    expect(sender.sent.filter((m) => m.to === referrer.email)).toHaveLength(1);

    // The referrer sees their friend and their code.
    const summary = await getReferralSummary(ctxFor(referrer), shop.store);
    expect(summary).toMatchObject({ code, ready: true, link: `https://petwealth.com/discount/${code}`, earnedCents: 2000 });
    expect(summary.friends).toEqual([expect.objectContaining({ name: "Sam R.", status: "rewarded", statusLabel: "Reward earned" })]);
    expect(summary.rewards).toEqual([expect.objectContaining({ code: r!.rewardCode, amountCents: 2000 })]);
    expect(summary.shareMessage).toContain(`my code ${code}`);
  });

  it("doesn't count self-referrals, existing customers or a second referral", async () => {
    const referrer = await customerWithPet("Pepper");
    const shop = fakeShopify();
    const { code } = await ensureReferralCode(referrer.id, shop.store);

    const self = friendOrder([code], referrer.email);
    await deliver(self);
    expect(await referralFor(self.id)).toBeUndefined();
    expect((await referralEvents(self.id))[0]).toMatchObject({ type: "referral.not_counted", payload: { reason: "Used their own referral code" } });

    // A friend's first order counts; their second order with the same code doesn't.
    const first = friendOrder([code]);
    await deliver(first);
    expect(await referralFor(first.id)).toMatchObject({ status: "joined" });
    const second = friendOrder([code], first.email);
    await deliver(second);
    expect(await referralFor(second.id)).toBeUndefined();
    expect((await referralEvents(second.id))[0]).toMatchObject({ type: "referral.not_counted", payload: { reason: "Already a customer before this order" } });

    // Someone else's code: no referral at all.
    const other = friendOrder(["SPRING30"]);
    await deliver(other);
    expect(await referralEvents(other.id)).toEqual([]);
  });

  it("earns nothing when the order is cancelled before it ships", async () => {
    const referrer = await customerWithPet("Olive");
    const shop = fakeShopify();
    const { code } = await ensureReferralCode(referrer.id, shop.store);
    const order = friendOrder([code]);
    await deliver(order);
    await deliver({ ...order, cancelled_at: "2026-12-11T18:00:00Z", cancel_reason: "customer" }, "orders/cancelled");
    expect(await referralFor(order.id)).toMatchObject({ status: "void", voidReason: "Order cancelled before it shipped" });

    const sender = new TestEmailSender();
    await issueReferralRewards({ store: shop.store, sender });
    expect(sender.sent.filter((m) => m.to === referrer.email)).toHaveLength(0);
    expect((await getReferralSummary(ctxFor(referrer), shop.store)).friends).toEqual([]);
  });
});
