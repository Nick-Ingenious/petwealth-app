/**
 * Refer a friend.
 *
 *   customer opens Refer a friend ──► ensureReferralCode: "BISCUIT-7K2", 20% off once per
 *     customer, kits or a membership's first year (open to anyone at checkout: see discounts.ts)
 *   friend's order comes in with the code ──► recordReferralFromOrder (inside order intake)
 *     self-referral, an existing customer, or a second referral for the same friend ──► not counted
 *   friend's order ships ──► markReferralEarned (inside fulfilment sync)
 *   cancelled or refunded before shipping ──► voidReferralForOrder
 *   notifications cron ──► issueReferralRewards: single-use $20 code in Shopify, then email and push
 *
 * Shopify needs write_discounts (making codes) and read_discounts (finding a code again).
 */
import { and, asc, eq, getDb, inArray, isNull, ne, schema as s, sql, type DbOrTx } from "@petwealth/db";
import {
  REFERRAL_FRIEND_PERCENT,
  REFERRAL_REWARD_CENTS,
  REFERRAL_STATUS_LABEL,
  makeReferralCode,
  makeReferralRewardCode,
  referralFriendName,
  referralLink,
  referralShareMessage,
  type ReferralStatus,
} from "@petwealth/domain";
import type { EmailSender } from "@petwealth/integrations/email";
import { createReferralDiscount, createRewardDiscount, findDiscountIdByCode } from "@petwealth/integrations/shopify";
import type { NormalizedOrder } from "@petwealth/integrations/shopify";
import { SHOPIFY_ACTOR, recordEvent, type AuditActor } from "../audit";
import type { CustomerContext } from "../context";
import { referralRewardEmail } from "../emails/referral-reward";
import { portalUrl } from "../portal-url";
import { adminApi, hasAdmin, type StoreOptions } from "./memberships";
import { queuePush } from "./push";

const SYSTEM_ACTOR: AuditActor = { actorType: "system", actorId: "referrals", actorLabel: "Refer a friend" };

// ── The customer's code ────────────────────────────────────────────────

/** A name for the code: the customer's first pet, else their first name. */
async function codeName(db: DbOrTx, customerId: string): Promise<string | null> {
  const [pet] = await db.select({ name: s.pets.name }).from(s.pets).where(eq(s.pets.customerId, customerId)).orderBy(asc(s.pets.createdAt)).limit(1);
  if (pet?.name) return pet.name;
  const customer = await db.query.customers.findFirst({ where: eq(s.customers.id, customerId), columns: { firstName: true } });
  return customer?.firstName ?? null;
}

/**
 * The customer's referral code, made the first time. `ready` once Shopify has it; until then (no
 * Admin API, or Shopify refused) it's saved here and Shopify is tried again on the next visit.
 */
export async function ensureReferralCode(
  customerId: string,
  store: StoreOptions,
  opts: { now?: Date; random?: () => number } = {},
): Promise<{ code: string; ready: boolean; error?: string }> {
  const db = getDb();
  let row = await db.query.referralCodes.findFirst({ where: eq(s.referralCodes.customerId, customerId) });
  if (!row) {
    const name = await codeName(db, customerId);
    for (let attempt = 0; attempt < 8 && !row; attempt++) {
      const code = makeReferralCode(name, opts.random);
      const taken = await db.select({ id: s.referralCodes.id }).from(s.referralCodes).where(sql`upper(${s.referralCodes.code}) = ${code}`).limit(1);
      if (taken.length) continue;
      [row] = await db.insert(s.referralCodes).values({ customerId, code }).onConflictDoNothing().returning();
      // Lost a race: either this customer got a code meanwhile, or the code was just taken.
      row ??= await db.query.referralCodes.findFirst({ where: eq(s.referralCodes.customerId, customerId) });
    }
    if (!row) throw new Error("Couldn't make a referral code.");
  }
  if (row.shopifyDiscountId) return { code: row.code, ready: true };
  if (!hasAdmin(store)) return { code: row.code, ready: false, error: "Shopify Admin API isn't configured" };

  return db.transaction(async (tx) => {
    // One request at a time makes the Shopify code.
    const [locked] = await tx.select().from(s.referralCodes).where(eq(s.referralCodes.id, row!.id)).for("update");
    if (locked!.shopifyDiscountId) return { code: locked!.code, ready: true };
    try {
      const api = await adminApi(store);
      const id =
        (await findDiscountIdByCode(api, locked!.code)) ??
        (await createReferralDiscount(api, {
          code: locked!.code,
          percent: REFERRAL_FRIEND_PERCENT,
          startsAt: opts.now ?? new Date(),
        }));
      await tx.update(s.referralCodes).set({ shopifyDiscountId: id, updatedAt: new Date() }).where(eq(s.referralCodes.id, locked!.id));
      return { code: locked!.code, ready: true };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      console.error(`[referrals] Shopify code for ${locked!.id} failed: ${error}`);
      return { code: locked!.code, ready: false, error };
    }
  });
}

// ── Orders ─────────────────────────────────────────────────────────────

export type ReferralOutcome = { status: "joined"; code: string; referrerCustomerId: string } | { status: "not_counted"; code: string; reason: string };

/**
 * Order intake: if the order used someone's referral code, link the friend to them. Call in the
 * same transaction that created the order.
 */
export async function recordReferralFromOrder(
  tx: DbOrTx,
  order: Pick<NormalizedOrder, "discountCodes">,
  ids: { orderId: string; customerId: string },
): Promise<ReferralOutcome | null> {
  if (!order.discountCodes.length) return null;
  const [match] = await tx
    .select()
    .from(s.referralCodes)
    .where(inArray(sql`upper(${s.referralCodes.code})`, order.discountCodes))
    .limit(1);
  if (!match) return null;

  let reason: string | null = null;
  if (match.customerId === ids.customerId) reason = "Used their own referral code";
  else {
    const [earlier] = await tx
      .select({ n: sql<number>`count(*)`.mapWith(Number) })
      .from(s.orders)
      .where(and(eq(s.orders.customerId, ids.customerId), ne(s.orders.id, ids.orderId)));
    if (earlier?.n) reason = "Already a customer before this order";
    else if (await tx.query.referrals.findFirst({ where: eq(s.referrals.referredCustomerId, ids.customerId), columns: { id: true } }))
      reason = "Already referred";
  }

  if (!reason) {
    const [row] = await tx
      .insert(s.referrals)
      .values({ referrerCustomerId: match.customerId, referredCustomerId: ids.customerId, orderId: ids.orderId, code: match.code })
      .onConflictDoNothing()
      .returning({ id: s.referrals.id });
    if (!row) reason = "Already referred";
  }

  await recordEvent(tx, {
    entityType: "order",
    entityId: ids.orderId,
    type: reason ? "referral.not_counted" : "referral.joined",
    ...SHOPIFY_ACTOR,
    payload: { code: match.code, referrerCustomerId: match.customerId, ...(reason ? { reason } : {}) },
  });
  return reason ? { status: "not_counted", code: match.code, reason } : { status: "joined", code: match.code, referrerCustomerId: match.customerId };
}

/** The friend's order shipped: the referrer has earned their reward (issued by issueReferralRewards). */
export async function markReferralEarned(tx: DbOrTx, orderId: string, now: Date = new Date()): Promise<boolean> {
  const [row] = await tx
    .update(s.referrals)
    .set({ status: "earned", earnedAt: now, updatedAt: now })
    .where(and(eq(s.referrals.orderId, orderId), eq(s.referrals.status, "joined")))
    .returning({ id: s.referrals.id, code: s.referrals.code });
  if (!row) return false;
  await recordEvent(tx, { entityType: "order", entityId: orderId, type: "referral.earned", ...SHOPIFY_ACTOR, payload: { code: row.code } });
  return true;
}

/** Cancelled or refunded before it shipped: no reward. A reward already earned stands. */
export async function voidReferralForOrder(tx: DbOrTx, orderId: string, reason: string, now: Date = new Date()): Promise<boolean> {
  const [row] = await tx
    .update(s.referrals)
    .set({ status: "void", voidedAt: now, voidReason: reason, updatedAt: now })
    .where(and(eq(s.referrals.orderId, orderId), eq(s.referrals.status, "joined")))
    .returning({ id: s.referrals.id, code: s.referrals.code });
  if (!row) return false;
  await recordEvent(tx, { entityType: "order", entityId: orderId, type: "referral.void", ...SHOPIFY_ACTOR, payload: { code: row.code, reason } });
  return true;
}

// ── Rewards ────────────────────────────────────────────────────────────

export type RewardRun = { due: number; issued: number; failed: { referralId: string; error: string }[]; skipped?: string };

/**
 * Notifications cron: for each earned referral, make the referrer's single-use $20 code in Shopify,
 * then email it and push it. Safe to rerun: the code is saved before Shopify is called, and a code
 * Shopify already has is picked up, not made twice.
 */
export async function issueReferralRewards(opts: {
  store: StoreOptions;
  sender: EmailSender | null;
  limit?: number;
  now?: Date;
  random?: () => number;
}): Promise<RewardRun> {
  const db = getDb();
  const due = await db
    .select({ id: s.referrals.id })
    .from(s.referrals)
    .where(eq(s.referrals.status, "earned"))
    .orderBy(asc(s.referrals.earnedAt))
    .limit(opts.limit ?? 25);
  if (!due.length) return { due: 0, issued: 0, failed: [] };
  if (!hasAdmin(opts.store)) return { due: due.length, issued: 0, failed: [], skipped: "Shopify Admin API isn't configured" };

  const api = await adminApi(opts.store);
  const run: RewardRun = { due: due.length, issued: 0, failed: [] };
  for (const { id } of due) {
    try {
      // Pick the code first and keep it, so a retry after a failure reuses the same one.
      await db
        .update(s.referrals)
        .set({ rewardCode: makeReferralRewardCode(opts.random), updatedAt: new Date() })
        .where(and(eq(s.referrals.id, id), eq(s.referrals.status, "earned"), isNull(s.referrals.rewardCode)));

      const issued = await db.transaction(async (tx) => {
        const [r] = await tx
          .select()
          .from(s.referrals)
          .where(and(eq(s.referrals.id, id), eq(s.referrals.status, "earned")))
          .for("update", { skipLocked: true });
        if (!r?.rewardCode) return false;
        const code = r.rewardCode;
        const now = opts.now ?? new Date();
        const discountId = (await findDiscountIdByCode(api, code)) ?? (await createRewardDiscount(api, { code, cents: REFERRAL_REWARD_CENTS, startsAt: now }));
        await tx
          .update(s.referrals)
          .set({ status: "rewarded", rewardShopifyDiscountId: discountId, rewardIssuedAt: now, updatedAt: now })
          .where(eq(s.referrals.id, id));
        // On the friend's order, next to the rest of the referral's story.
        await recordEvent(tx, { entityType: "order", entityId: r.orderId, type: "referral.rewarded", ...SYSTEM_ACTOR, payload: { code, referrerCustomerId: r.referrerCustomerId } });

        const referrer = await tx.query.customers.findFirst({ where: eq(s.customers.id, r.referrerCustomerId) });
        const friend = await tx.query.customers.findFirst({ where: eq(s.customers.id, r.referredCustomerId) });
        if (referrer && opts.sender) {
          const friendName = referralFriendName(friend?.firstName, friend?.lastName);
          const email = referralRewardEmail({
            firstName: referrer.firstName,
            friendName: friendName === "A friend" ? "Your friend" : friendName,
            code,
            shopUrl: referralLink(opts.store.storefrontUrl, code),
            referUrl: `${portalUrl()}/v2/refer`,
          });
          // The idempotency key keeps a retry (after a failed commit) from emailing twice.
          await opts.sender.send({ to: referrer.email, ...email, idempotencyKey: `referral-reward-${r.id}` });
        }
        await queuePush(tx, { customerId: r.referrerCustomerId, kitId: null, template: "referral_reward" });
        return true;
      });
      if (issued) run.issued++;
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      console.error(`[referrals] reward for ${id} failed: ${error}`);
      run.failed.push({ referralId: id, error });
    }
  }
  return run;
}

// ── What the customer sees ─────────────────────────────────────────────

export type ReferralFriend = { id: string; name: string; status: Exclude<ReferralStatus, "void">; statusLabel: string; date: string };
export type ReferralSummary = {
  code: string;
  ready: boolean;
  link: string;
  shareMessage: string;
  friends: ReferralFriend[];
  /** Reward codes issued to this customer, newest first. */
  rewards: { code: string; amountCents: number; issuedAt: string }[];
  earnedCents: number;
};

/** Refer a friend, for the app and the web: the code (made on first visit), friends and rewards. */
export async function getReferralSummary(ctx: CustomerContext, store: StoreOptions): Promise<ReferralSummary> {
  const { code, ready } = await ensureReferralCode(ctx.customerId, store);
  const rows = await getDb()
    .select({ r: s.referrals, firstName: s.customers.firstName, lastName: s.customers.lastName })
    .from(s.referrals)
    .innerJoin(s.customers, eq(s.customers.id, s.referrals.referredCustomerId))
    .where(and(eq(s.referrals.referrerCustomerId, ctx.customerId), ne(s.referrals.status, "void")))
    .orderBy(sql`${s.referrals.createdAt} desc`);
  const link = referralLink(store.storefrontUrl, code);
  const friends = rows.map(({ r, firstName, lastName }) => {
    const status = r.status as Exclude<ReferralStatus, "void">;
    return { id: r.id, name: referralFriendName(firstName, lastName), status, statusLabel: REFERRAL_STATUS_LABEL[status], date: r.createdAt.toISOString() };
  });
  const rewards = rows
    .filter(({ r }) => r.status === "rewarded" && r.rewardCode)
    .map(({ r }) => ({ code: r.rewardCode!, amountCents: REFERRAL_REWARD_CENTS, issuedAt: (r.rewardIssuedAt ?? r.updatedAt).toISOString() }));
  return { code, ready, link, shareMessage: referralShareMessage(code, link), friends, rewards, earnedCents: rewards.length * REFERRAL_REWARD_CENTS };
}
