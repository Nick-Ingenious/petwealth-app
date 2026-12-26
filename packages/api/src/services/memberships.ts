/**
 * Memberships: buying one (checkout handoff), recording it from Shopify orders, and the month 6 kit.
 *
 *   /v2/membership ──► membershipOffer ──► form POST to <store>/cart/add
 *                                           (variant + yearly selling plan + `_pet_id` property)
 *   orders/paid ──► ingestShopifyOrder ──► recordMembershipLines   → start, or renew a year
 *   orders/cancelled, full refund      ──► endMembershipsForOrder → cancelled
 *   subscription_contracts/*           ──► applySubscriptionContract → contract id, cancelled
 *   cron (MEMBERSHIP_MONTH6_KITS=true) ──► createDueMonth6Kits     → $0 draft order, completed
 *   /v2/membership/manage             ──► setMonth6Panel           → the month 6 test, until it's claimed
 *
 * Shopify charges yearly and makes the first kit's order; its kits come in through the normal
 * order intake (the membership SKU maps to the kit it ships). The month 6 kit's order comes back
 * through the same intake, as a $0 order.
 *
 * Cancelling: the Shopify Subscriptions app owns the contract, and Shopify only shows an app its
 * own contracts, so `subscription_contracts/*` may never arrive. A missed renewal ends the
 * membership on its own (see membershipState), and a cancelled or refunded order cancels it.
 */
import { createHash } from "node:crypto";
import {
  ALL_KIT_SKUS,
  ALL_MEMBERSHIP_SKUS,
  MEMBERSHIP_PLAN_INFO,
  PANELS,
  STORE_PRODUCT_HANDLES,
  addMonths,
  kitSku,
  membershipSku,
  membershipState,
  month6Panel,
  parseMembershipSku,
  type MembershipPlan,
  type PanelFindings,
  type MembershipState,
  type Panel,
  type Species,
  type TestType,
} from "@petwealth/domain";
import { and, desc, eq, getDb, gt, inArray, isNotNull, isNull, ne, or, schema as s, sql, type DbOrTx } from "@petwealth/db";
import type { EmailSender } from "@petwealth/integrations/email";
import { shopifyCancelAlertEmail } from "../emails/shopify-cancel-alert";
import {
  ShopifyPayloadError,
  createCheckoutUrl,
  createFreeOrderFromDraft,
  fetchAccessScopes,
  fetchAdminVariantsBySku,
  fetchStorefrontCatalog,
  findSellingPlan,
  getClientCredentialsToken,
  type NormalizedOrder,
  type NormalizedSubscriptionContract,
  type StoreCatalog,
} from "@petwealth/integrations/shopify";
import { SHOPIFY_ACTOR, recordEvent } from "../audit";
import type { CustomerContext } from "../context";
import { conflict, invalid, notFound } from "../errors";

// ── Store catalog ──────────────────────────────────────────────────────

export interface StoreOptions {
  /** Admin API (optional): with these, the catalog comes from the Admin API (read_products). */
  shopDomain?: string | null;
  clientId?: string | null;
  clientSecret?: string | null;
  accessToken?: string | null;
  apiVersion?: string;
  /** The public store, for checkout and the product JSON fallback. */
  storefrontUrl: string;
  fetchImpl?: typeof fetch;
}

export function storeOptionsFromEnv(env: Record<string, string | undefined> = process.env): StoreOptions {
  return {
    shopDomain: env.SHOPIFY_SHOP_DOMAIN?.trim() || null,
    clientId: env.SHOPIFY_CLIENT_ID?.trim() || null,
    clientSecret: env.SHOPIFY_CLIENT_SECRET?.trim() || null,
    accessToken: env.SHOPIFY_ADMIN_ACCESS_TOKEN?.trim() || null,
    apiVersion: env.SHOPIFY_API_VERSION?.trim() || undefined,
    storefrontUrl: (env.SHOPIFY_STOREFRONT_URL?.trim() || "https://petwealth.com").replace(/\/+$/, ""),
  };
}

export const hasAdmin = (o: StoreOptions) => Boolean(o.shopDomain && ((o.clientId && o.clientSecret) || o.accessToken));

export async function adminApi(o: StoreOptions) {
  const accessToken =
    o.clientId && o.clientSecret
      ? await getClientCredentialsToken({ shopDomain: o.shopDomain!, clientId: o.clientId, clientSecret: o.clientSecret, fetchImpl: o.fetchImpl })
      : o.accessToken!;
  return { shopDomain: o.shopDomain!, accessToken, apiVersion: o.apiVersion, fetchImpl: o.fetchImpl };
}

const CATALOG_TTL_MS = 10 * 60_000;
let catalogCache: { key: string; at: number; value: { catalog: StoreCatalog; source: "admin" | "storefront" } } | null = null;

/**
 * Every membership and kit variant, by SKU, with its subscription plans. From the Admin API when
 * this app has keys (falling back if it lacks read_products), otherwise from the public product
 * JSON. Cached for 10 minutes.
 */
export async function getStoreCatalog(o: StoreOptions, { fresh = false } = {}): Promise<{ catalog: StoreCatalog; source: "admin" | "storefront" }> {
  const key = `${o.shopDomain}|${o.storefrontUrl}|${hasAdmin(o)}`;
  if (!fresh && catalogCache?.key === key && Date.now() - catalogCache.at < CATALOG_TTL_MS) return catalogCache.value;

  const skus = [...ALL_MEMBERSHIP_SKUS, ...ALL_KIT_SKUS];
  let value: { catalog: StoreCatalog; source: "admin" | "storefront" } | null = null;
  if (hasAdmin(o)) {
    try {
      const catalog = await fetchAdminVariantsBySku(await adminApi(o), skus);
      // Shopify may hide another app's selling plans from this one: fill any gap from the storefront.
      const missingPlan = ALL_MEMBERSHIP_SKUS.some((sku) => {
        const p = parseMembershipSku(sku)!;
        return !findSellingPlan(catalog.get(sku), MEMBERSHIP_PLAN_INFO[p.plan].sellingPlanGroup);
      });
      if (missingPlan) {
        const store = await fetchStorefrontCatalog({ storefrontUrl: o.storefrontUrl, handles: STORE_PRODUCT_HANDLES, fetchImpl: o.fetchImpl }).catch(() => null);
        for (const [sku, v] of store ?? []) {
          const mine = catalog.get(sku);
          if (mine && !mine.sellingPlans.length) mine.sellingPlans = v.sellingPlans;
        }
      }
      value = { catalog, source: "admin" };
    } catch (e) {
      console.warn(`[memberships] Admin API catalog failed, using the storefront: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  value ??= {
    catalog: await fetchStorefrontCatalog({ storefrontUrl: o.storefrontUrl, handles: STORE_PRODUCT_HANDLES, fetchImpl: o.fetchImpl }),
    source: "storefront",
  };
  // A catalog with gaps (a product page failed to load) is only kept for a minute.
  const complete = skus.every((sku) => value.catalog.has(sku));
  catalogCache = { key, at: Date.now() - (complete ? 0 : CATALOG_TTL_MS - 60_000), value };
  return value;
}

/** For tests. */
export function clearStoreCatalogCache() {
  catalogCache = null;
}

// ── Checkout handoff ───────────────────────────────────────────────────

/**
 * A form that adds one line to the store's cart and goes straight to checkout. Posting to
 * `/cart/add` sets the variant, the selling plan and hidden line properties without the product
 * page, and works from another site because it's a top-level form post.
 */
export interface CartForm {
  action: string;
  fields: Record<string, string>;
}

function cartForm(storefrontUrl: string, variantId: string, sellingPlanId: string | null, properties: Record<string, string>): CartForm {
  return {
    action: `${storefrontUrl}/cart/add`,
    fields: {
      id: variantId,
      quantity: "1",
      ...(sellingPlanId ? { selling_plan: sellingPlanId } : {}),
      ...Object.fromEntries(Object.entries(properties).map(([k, v]) => [`properties[${k}]`, v])),
      return_to: "/checkout",
    },
  };
}

export interface MyMembership {
  id: string;
  petId: string;
  plan: MembershipPlan;
  firstPanel: Panel | null;
  state: MembershipState;
  startedAt: string;
  renewsAt: string;
  /** When the month 6 kit is due in the current year, and which test it is. */
  month6At: string;
  month6Panel: Panel;
  month6Sent: boolean;
  /** The current year's start, for its progress. */
  currentPeriodStart: string;
  /** Whether the customer picked the month 6 test (rather than the default). */
  month6Picked: boolean;
  /** The month 6 test can still be changed: the kit isn't being made or sent for this year. */
  month6Changeable: boolean;
}

/** The month 6 kit is claimed (being made, or made) for the membership's current year. */
const month6Claimed = (m: typeof s.memberships.$inferSelect) =>
  m.month6KitPeriodStart?.getTime() === m.currentPeriodStart.getTime();

/** Each pet's released results, per panel with its detected count, for Complete's month 6 default. */
async function petFindings(petIds: string[], db: DbOrTx = getDb()): Promise<Map<string, PanelFindings[]>> {
  const out = new Map<string, PanelFindings[]>();
  if (!petIds.length) return out;
  const rows = await db
    .select({ petId: s.kits.petId, panel: s.kits.panel, targets: s.labResults.targets, releasedAt: s.labResults.releasedAt })
    .from(s.labResults)
    .innerJoin(s.kits, eq(s.kits.id, s.labResults.kitId))
    .where(and(inArray(s.kits.petId, petIds), eq(s.labResults.status, "released"), isNotNull(s.labResults.releasedAt)));
  for (const r of rows) {
    if (!r.petId || !r.releasedAt) continue;
    const detected = r.targets.filter((t) => t.call === "detected").length;
    out.set(r.petId, [...(out.get(r.petId) ?? []), { panel: r.panel, detected, releasedAt: r.releasedAt }]);
  }
  return out;
}

/** The month 6 test, with the pet's results (only those before this year's month 6 count). */
const month6PanelOf = (m: typeof s.memberships.$inferSelect, results: readonly PanelFindings[] = []) =>
  month6Panel({ ...m, findings: { results, month6At: addMonths(m.currentPeriodStart, 6) } });

function toMine(m: typeof s.memberships.$inferSelect, now = new Date(), results: readonly PanelFindings[] = []): MyMembership {
  const state = membershipState(m, now);
  return {
    id: m.id,
    petId: m.petId!,
    plan: m.plan,
    firstPanel: m.firstPanel,
    state,
    startedAt: m.startedAt.toISOString(),
    renewsAt: m.renewsAt.toISOString(),
    month6At: addMonths(m.currentPeriodStart, 6).toISOString(),
    month6Panel: month6PanelOf(m, results),
    month6Sent: Boolean(m.month6KitShopifyOrderId) && month6Claimed(m),
    currentPeriodStart: m.currentPeriodStart.toISOString(),
    month6Picked: Boolean(m.month6PanelChoice),
    month6Changeable: state === "active" && !month6Claimed(m),
  };
}

/** The customer's memberships, the newest per pet (current or not). */
export async function myMemberships(ctx: CustomerContext): Promise<MyMembership[]> {
  const rows = await getDb()
    .select({ m: s.memberships })
    .from(s.memberships)
    .innerJoin(s.pets, eq(s.pets.id, s.memberships.petId))
    .where(eq(s.pets.customerId, ctx.customerId))
    .orderBy(sql`${s.memberships.status} = 'active' desc`, sql`${s.memberships.currentPeriodStart} desc`);
  const seen = new Set<string>();
  const now = new Date();
  const newest = rows.map((r) => r.m).filter((m) => (seen.has(m.petId!) ? false : (seen.add(m.petId!), true)));
  const findings = await petFindings(newest.map((m) => m.petId!));
  return newest.map((m) => toMine(m, now, findings.get(m.petId!)));
}

/** Where a membership kit is: being packed, sent, or done (every kit's results are in). */
export interface MembershipKitProgress {
  status: "preparing" | "sent" | "done";
  /** Sent: when it shipped. Done: when the last results came in. */
  at: string | null;
  /** The first kit's code, for its page. */
  kitCode: string | null;
}

const KIT_DONE = new Set(["completed", "closed"]);
const KIT_PACKING = new Set(["ordered", "label_created"]);

/** The kits a Shopify order made (the Complete Health Kit is three), rolled into one state. */
async function kitProgress(shopifyOrderId: string | null): Promise<MembershipKitProgress | null> {
  if (!shopifyOrderId) return null;
  const kits = await getDb()
    .select({
      code: s.kits.code,
      status: s.kits.status,
      shippedAt: s.kits.shippedAt,
      completedAt: s.kits.completedAt,
      closedAt: s.kits.closedAt,
    })
    .from(s.kits)
    .innerJoin(s.orders, eq(s.orders.id, s.kits.orderId))
    .where(and(eq(s.orders.shopifyOrderId, shopifyOrderId), ne(s.kits.status, "cancelled")))
    .orderBy(s.kits.createdAt);
  const kitCode = kits.find((k) => k.code)?.code ?? null;
  if (!kits.length || kits.every((k) => KIT_PACKING.has(k.status)))
    return { status: "preparing", at: null, kitCode };
  if (kits.every((k) => KIT_DONE.has(k.status))) {
    const at = Math.max(...kits.map((k) => (k.completedAt ?? k.closedAt)?.getTime() ?? 0));
    return { status: "done", at: at ? new Date(at).toISOString() : null, kitCode };
  }
  const shipped = kits.map((k) => k.shippedAt?.getTime()).filter((t): t is number => Boolean(t));
  return {
    status: "sent",
    at: shipped.length ? new Date(Math.min(...shipped)).toISOString() : null,
    kitCode,
  };
}

/** The customer's Shopify account on the store, where payment, plan changes and cancelling live. */
export const storeAccountUrl = (o: Pick<StoreOptions, "storefrontUrl">) =>
  `${o.storefrontUrl}/account`;

export interface MembershipDetail {
  pet: { id: string; name: string; species: Species };
  /** The pet's newest membership, current or not. Null before the order reaches us. */
  membership: MyMembership | null;
  /** The current year's first kit (its order), and the month 6 kit once it's ordered. */
  firstKit: MembershipKitProgress | null;
  month6Kit: MembershipKitProgress | null;
  /** Payment, switching plan and cancelling happen in the customer's store account. */
  accountUrl: string;
}

/** One pet's membership for the Manage membership screen. */
export async function myMembershipDetail(
  ctx: CustomerContext,
  petId: string,
  o: Pick<StoreOptions, "storefrontUrl">,
): Promise<MembershipDetail> {
  const pet = await getDb().query.pets.findFirst({
    where: and(eq(s.pets.id, petId), eq(s.pets.customerId, ctx.customerId)),
  });
  if (!pet) throw notFound("Pet");
  const [row] = await getDb()
    .select()
    .from(s.memberships)
    .where(eq(s.memberships.petId, pet.id))
    .orderBy(
      sql`${s.memberships.status} = 'active' desc`,
      sql`${s.memberships.currentPeriodStart} desc`,
    )
    .limit(1);
  const [firstKit, month6Kit, findings] = row
    ? await Promise.all([
        kitProgress(row.lastShopifyOrderId),
        month6Claimed(row) ? kitProgress(row.month6KitShopifyOrderId) : null,
        petFindings([pet.id]),
      ])
    : [null, null, null];
  return {
    pet: { id: pet.id, name: pet.name, species: pet.species },
    membership: row ? toMine(row, new Date(), findings?.get(pet.id)) : null,
    firstKit,
    month6Kit,
    accountUrl: storeAccountUrl(o),
  };
}

/**
 * Pick the test for this year's month 6 kit. Allowed until the kit is claimed for the year (the
 * cron claims it just before ordering it), checked in the same update so the two can't cross.
 */
export async function setMonth6Panel(
  ctx: CustomerContext,
  input: { petId?: unknown; panel?: unknown },
): Promise<MyMembership> {
  if (typeof input.petId !== "string" || !UUID.test(input.petId)) throw notFound("Pet");
  if (!(PANELS as readonly unknown[]).includes(input.panel))
    throw invalid("Pick fecal, oral or respiratory.");
  const panel = input.panel as Panel;
  return getDb().transaction(async (tx) => {
    const [m] = await tx
      .select({ m: s.memberships })
      .from(s.memberships)
      .innerJoin(s.pets, eq(s.pets.id, s.memberships.petId))
      .where(
        and(
          eq(s.memberships.petId, input.petId as string),
          eq(s.pets.customerId, ctx.customerId),
          eq(s.memberships.status, "active"),
        ),
      )
      .for("update", { of: s.memberships })
      .limit(1);
    if (!m || membershipState(m.m) !== "active") throw notFound("Membership");
    if (month6Claimed(m.m))
      throw conflict("This year's month 6 kit is already on its way, so it can't be changed now.");
    const results = (await petFindings([input.petId as string], tx)).get(input.petId as string);
    if (m.m.month6PanelChoice === panel) return toMine(m.m, new Date(), results);
    const [updated] = await tx
      .update(s.memberships)
      .set({ month6PanelChoice: panel, updatedAt: new Date() })
      .where(eq(s.memberships.id, m.m.id))
      .returning();
    await recordEvent(tx, {
      entityType: "pet",
      entityId: input.petId as string,
      type: "membership.month6_panel_chosen",
      actorType: "customer",
      actorId: ctx.customerId,
      actorLabel: ctx.email,
      payload: { membershipId: m.m.id, panel, previous: month6PanelOf(m.m, results) },
    });
    return toMine(updated!, new Date(), results);
  });
}

export interface PlanCheckout {
  priceCents: number;
  /** Complete: one form. Essentials: one per first kit. */
  forms: Partial<Record<"complete" | Panel, CartForm>>;
}

/**
 * What the pet can join, ready for checkout. Null for a plan the store isn't set up to sell
 * (variant or yearly plan missing), so the page can say so instead of sending a broken cart.
 */
export async function membershipOffer(ctx: CustomerContext, petId: string, o: StoreOptions) {
  const pet = await getDb().query.pets.findFirst({ where: and(eq(s.pets.id, petId), eq(s.pets.customerId, ctx.customerId)) });
  if (!pet) throw notFound("Pet");
  const current = (await myMemberships(ctx)).find((m) => m.petId === pet.id && m.state === "active") ?? null;
  const { catalog } = await getStoreCatalog(o);
  const props = { _pet_id: pet.id };

  const plan = (id: MembershipPlan): PlanCheckout | null => {
    const info = MEMBERSHIP_PLAN_INFO[id];
    const choices: ("complete" | Panel)[] = id === "complete" ? ["complete"] : [...PANELS];
    const forms: PlanCheckout["forms"] = {};
    for (const c of choices) {
      const v = catalog.get(membershipSku(id, pet.species, c === "complete" ? null : c));
      const sp = findSellingPlan(v, info.sellingPlanGroup);
      if (!v || !sp || !v.available) return null;
      forms[c] = cartForm(o.storefrontUrl, v.variantId, sp.id, props);
    }
    return { priceCents: info.priceCents, forms };
  };

  return {
    pet: { id: pet.id, name: pet.name, species: pet.species },
    current,
    complete: plan("complete"),
    essentials: plan("essentials"),
  };
}

/** The Complete Health Kit first, then fecal, oral, respiratory. */
const SHOP_ORDER: TestType[] = ["complete", "fecal", "oral", "respiratory"];

export interface ShopItem {
  testType: TestType;
  priceCents: number;
  form: CartForm;
}

/** One-off kits for a species (Complete Health Kit first), ready for checkout. */
export async function shopOffer(species: Species, o: StoreOptions): Promise<ShopItem[]> {
  const { catalog } = await getStoreCatalog(o);
  return SHOP_ORDER.flatMap((t) => {
    const v = catalog.get(kitSku(species, t));
    return v && v.available ? [{ testType: t, priceCents: v.priceCents, form: cartForm(o.storefrontUrl, v.variantId, null, {}) }] : [];
  });
}

/**
 * Checkout from the mobile app, which can't post a form: it opens `/checkout?variant=&plan=&pet=`
 * on the portal, and that page posts the form. Only variants the store sells as a membership or a
 * kit get through, with the membership's own yearly plan and a pet id, so the link can't be bent
 * into a different cart.
 */
export function checkoutPath(form: CartForm): string {
  const q = new URLSearchParams({ variant: form.fields.id ?? "" });
  if (form.fields.selling_plan) q.set("plan", form.fields.selling_plan);
  if (form.fields["properties[_pet_id]"]) q.set("pet", form.fields["properties[_pet_id]"]);
  return `/checkout?${q}`;
}

export async function checkoutFormFor(o: StoreOptions, q: { variant?: string | null; plan?: string | null; pet?: string | null }): Promise<CartForm | null> {
  if (!q.variant || !/^\d+$/.test(q.variant)) return null;
  const { catalog } = await getStoreCatalog(o);
  const v = [...catalog.values()].find((x) => x.variantId === q.variant);
  if (!v || !v.available) return null;
  const membership = parseMembershipSku(v.sku);
  if (!membership) {
    // A single kit or the Complete Health Kit: no plan, no pet.
    return ALL_KIT_SKUS.includes(v.sku.toUpperCase()) && !q.plan ? cartForm(o.storefrontUrl, v.variantId, null, {}) : null;
  }
  const sp = findSellingPlan(v, MEMBERSHIP_PLAN_INFO[membership.plan].sellingPlanGroup);
  if (!sp || q.plan !== sp.id || !q.pet || !UUID.test(q.pet)) return null;
  return cartForm(o.storefrontUrl, v.variantId, sp.id, { _pet_id: q.pet });
}

/**
 * Checkout inside the mobile app: a store checkout for the signed-in customer, with their email and
 * default address filled in and the store's ad pixels off. App Privacy says the app doesn't track,
 * and a web page shown in the app counts as the app, so a checkout shown there must come from here.
 */
export async function appCheckoutUrl(ctx: CustomerContext, o: StoreOptions, q: { variant?: unknown; plan?: unknown; pet?: unknown }): Promise<string> {
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  const form = await checkoutFormFor(o, { variant: str(q.variant), plan: str(q.plan), pet: str(q.pet) });
  if (!form?.fields.id) throw notFound("Product");
  const petId = form.fields["properties[_pet_id]"];
  if (petId && !(await getDb().query.pets.findFirst({ where: and(eq(s.pets.id, petId), eq(s.pets.customerId, ctx.customerId)) }))) throw notFound("Pet");

  const customer = await getDb().query.customers.findFirst({
    where: eq(s.customers.id, ctx.customerId),
    with: { addresses: { orderBy: [desc(s.addresses.isDefault), desc(s.addresses.createdAt)], limit: 1 } },
  });
  if (!customer) throw notFound("Account");

  const line = { variantId: form.fields.id, sellingPlanId: form.fields.selling_plan ?? null, attributes: petId ? { _pet_id: petId } : ({} as Record<string, string>) };
  const { email, firstName, lastName, phone, addresses } = customer;
  try {
    return await createCheckoutUrl(o, line, { noTracking: true, buyer: { email, firstName, lastName, phone, address: addresses[0] ?? null } });
  } catch (e) {
    // Details Shopify won't take shouldn't stop a purchase: the customer types them at checkout.
    if (!(e instanceof ShopifyPayloadError)) throw e;
    console.error("checkout prefill refused, making the cart without it", e.message);
    return createCheckoutUrl(o, line, { noTracking: true });
  }
}

// ── Order intake ───────────────────────────────────────────────────────

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type MembershipChange =
  | { membershipId: string; change: "started" | "renewed" }
  | { membershipId: null; change: "needs_attention"; reason: string };

/**
 * Record the membership lines of a new order: start one per pet, or move an existing one on a year
 * (a renewal, or rejoining). Called inside the order intake's transaction, once per new order.
 *
 * The pet comes from the `_pet_id` property set by the app's checkout. The pet's owner is the
 * member, even when checkout used another email. Renewal orders that lost the property match the
 * customer's only membership with that plan and species.
 */
export async function recordMembershipLines(
  tx: DbOrTx,
  order: NormalizedOrder,
  row: { orderId: string; customerId: string },
): Promise<MembershipChange[]> {
  const out: MembershipChange[] = [];
  for (const li of order.lineItems) {
    const parsed = parseMembershipSku(li.sku);
    if (!parsed) continue;

    const rawPet = li.properties._pet_id?.trim() ?? "";
    let pet = UUID.test(rawPet) ? await tx.query.pets.findFirst({ where: eq(s.pets.id, rawPet) }) : undefined;
    let existing = pet
      ? await tx.query.memberships.findFirst({ where: and(eq(s.memberships.petId, pet.id), eq(s.memberships.status, "active")) })
      : undefined;
    if (!pet) {
      const candidates = await tx
        .select()
        .from(s.memberships)
        .where(
          and(
            eq(s.memberships.customerId, row.customerId),
            eq(s.memberships.plan, parsed.plan),
            eq(s.memberships.species, parsed.species),
            eq(s.memberships.status, "active"),
            isNotNull(s.memberships.petId),
          ),
        );
      if (candidates.length === 1) {
        existing = candidates[0]!;
        pet = await tx.query.pets.findFirst({ where: eq(s.pets.id, existing.petId!) });
      }
    }
    if (!pet) {
      const reason = rawPet ? "The membership's pet wasn't found" : "The membership has no pet (no _pet_id on the order line)";
      await recordEvent(tx, {
        entityType: "order",
        entityId: row.orderId,
        type: "order.needs_attention",
        ...SHOPIFY_ACTOR,
        payload: { reason, sku: li.sku, item: li.title },
      });
      out.push({ membershipId: null, change: "needs_attention", reason });
      continue;
    }

    const periodStart = order.placedAt;
    const values = {
      plan: parsed.plan,
      species: parsed.species,
      firstPanel: parsed.firstPanel,
      currentPeriodStart: periodStart,
      renewsAt: addMonths(periodStart, 12),
      lastShopifyOrderId: order.shopifyOrderId,
    };
    if (existing) {
      if (existing.lastShopifyOrderId === order.shopifyOrderId) continue;
      await tx
        .update(s.memberships)
        // A new year: the month 6 test goes back to the default until the customer picks again.
        .set({ ...values, month6PanelChoice: null, updatedAt: new Date() })
        .where(eq(s.memberships.id, existing.id));
      await recordEvent(tx, {
        entityType: "pet",
        entityId: pet.id,
        type: "membership.renewed",
        ...SHOPIFY_ACTOR,
        payload: { membershipId: existing.id, plan: parsed.plan, shopifyOrderName: order.name },
      });
      out.push({ membershipId: existing.id, change: "renewed" });
      continue;
    }

    const [created] = await tx
      .insert(s.memberships)
      .values({ ...values, customerId: pet.customerId, petId: pet.id, startedAt: periodStart, shopifyOrderId: order.shopifyOrderId })
      .returning({ id: s.memberships.id });
    await recordEvent(tx, {
      entityType: "pet",
      entityId: pet.id,
      type: "membership.started",
      ...SHOPIFY_ACTOR,
      payload: {
        membershipId: created!.id,
        plan: parsed.plan,
        firstPanel: parsed.firstPanel,
        shopifyOrderName: order.name,
        // Checkout used a different email than the pet's owner: the owner keeps the membership.
        ...(pet.customerId !== row.customerId ? { orderCustomerId: row.customerId } : {}),
      },
    });
    out.push({ membershipId: created!.id, change: "started" });
  }
  return out;
}

/** A cancelled or fully refunded order cancels the membership it started or renewed. */
export async function endMembershipsForOrder(tx: DbOrTx, shopifyOrderId: string, reason: string): Promise<string[]> {
  const ended = await tx
    .update(s.memberships)
    .set({ status: "cancelled", cancelledAt: new Date(), cancelReason: reason, updatedAt: new Date() })
    .where(and(eq(s.memberships.lastShopifyOrderId, shopifyOrderId), eq(s.memberships.status, "active")))
    .returning({ id: s.memberships.id, petId: s.memberships.petId, customerId: s.memberships.customerId });
  for (const m of ended) {
    await recordEvent(tx, {
      entityType: m.petId ? "pet" : "customer",
      entityId: m.petId ?? m.customerId,
      type: "membership.cancelled",
      ...SHOPIFY_ACTOR,
      payload: { membershipId: m.id, reason },
    });
  }
  return ended.map((m) => m.id);
}

/** Why a membership ended when its customer deleted their account. */
export const ACCOUNT_DELETED_REASON = "Account deleted";

/**
 * Account deletion: end the customer's active memberships (no more month 6 kits) and flag each
 * Shopify subscription for the team to cancel. The app can't cancel a contract that Shopify
 * Subscriptions owns, so the flag stays until Shopify reports the contract cancelled. Returns how
 * many memberships ended. Runs inside the deletion's transaction, before the pets are deleted.
 */
export async function endMembershipsForDeletedAccount(tx: DbOrTx, customerId: string): Promise<number> {
  const now = new Date();
  const ended = await tx
    .update(s.memberships)
    .set({ status: "cancelled", cancelledAt: now, cancelReason: ACCOUNT_DELETED_REASON, shopifyCancelPendingAt: now, updatedAt: now })
    .where(and(eq(s.memberships.customerId, customerId), eq(s.memberships.status, "active")))
    .returning();
  for (const m of ended) {
    const payload = {
      membershipId: m.id,
      plan: m.plan,
      shopifySubscriptionContractId: m.shopifySubscriptionContractId,
      reason: "The customer deleted their account. Cancel this membership's subscription in Shopify so it doesn't renew.",
    };
    await recordEvent(tx, { entityType: "customer", entityId: customerId, type: "membership.cancelled", actorType: "customer", actorId: customerId, actorLabel: "customer (deleted)", payload });
    const order = await tx.query.orders.findFirst({ where: eq(s.orders.shopifyOrderId, m.lastShopifyOrderId), columns: { id: true } });
    if (order) {
      await recordEvent(tx, { entityType: "order", entityId: order.id, type: "order.needs_attention", actorType: "customer", actorId: customerId, actorLabel: "customer (deleted)", payload });
    }
  }
  return ended.length;
}

export interface PendingShopifyCancel {
  membershipId: string;
  plan: MembershipPlan;
  species: Species;
  since: string;
  /** Our order (for the admin link) and Shopify's, for finding the subscription. */
  orderId: string | null;
  /** Shopify's order name, e.g. #1234, to find the subscription in Shopify. */
  shopifyOrderName: string | null;
  shopifyOrderId: string;
  shopifySubscriptionContractId: string | null;
}

/** Subscriptions the team still has to cancel in Shopify, oldest first (admin dashboard). */
export async function pendingShopifyCancels(): Promise<PendingShopifyCancel[]> {
  const rows = await getDb()
    .select({ m: s.memberships, orderId: s.orders.id, shopifyOrderName: s.orders.shopifyOrderName })
    .from(s.memberships)
    .leftJoin(s.orders, eq(s.orders.shopifyOrderId, s.memberships.lastShopifyOrderId))
    .where(isNotNull(s.memberships.shopifyCancelPendingAt))
    .orderBy(s.memberships.shopifyCancelPendingAt);
  return rows.map(({ m, orderId, shopifyOrderName }) => ({
    membershipId: m.id,
    plan: m.plan,
    species: m.species,
    since: m.shopifyCancelPendingAt!.toISOString(),
    orderId,
    shopifyOrderName,
    shopifyOrderId: m.lastShopifyOrderId,
    shopifySubscriptionContractId: m.shopifySubscriptionContractId,
  }));
}

/** Where the "subscription to cancel" alert goes unless SHOPIFY_CANCEL_ALERT_TO says otherwise. */
export const SHOPIFY_CANCEL_ALERT_TO = "support@petwealth.com";

/**
 * Email the team about subscriptions to cancel in Shopify that they haven't been told about yet
 * (one email for all of them). Run by the notifications cron. A failed send leaves them for the
 * next run; the rows stay locked while sending, so two runs can't email the same one twice.
 */
export async function alertTeamOfShopifyCancels(opts: {
  sender: EmailSender;
  /** The admin app's origin, for links (e.g. https://admin.petwealth.com). */
  adminUrl: string;
  to?: string;
  now?: Date;
}): Promise<{ alerted: number }> {
  const to = opts.to?.trim() || SHOPIFY_CANCEL_ALERT_TO;
  return getDb().transaction(async (tx) => {
    const due = await tx
      .select()
      .from(s.memberships)
      .where(and(isNotNull(s.memberships.shopifyCancelPendingAt), isNull(s.memberships.shopifyCancelAlertedAt)))
      .orderBy(s.memberships.shopifyCancelPendingAt)
      .for("update", { skipLocked: true });
    if (!due.length) return { alerted: 0 };
    const orders = await tx
      .select({ id: s.orders.id, shopifyOrderId: s.orders.shopifyOrderId, name: s.orders.shopifyOrderName })
      .from(s.orders)
      .where(inArray(s.orders.shopifyOrderId, [...new Set(due.map((m) => m.lastShopifyOrderId))]));
    const byShopifyId = new Map(orders.map((o) => [o.shopifyOrderId, o]));
    const adminUrl = opts.adminUrl.replace(/\/+$/, "");
    const email = shopifyCancelAlertEmail(
      due.map((m) => {
        const order = byShopifyId.get(m.lastShopifyOrderId);
        return {
          plan: m.plan,
          species: m.species,
          shopifyOrderName: order?.name ?? null,
          shopifyOrderId: m.lastShopifyOrderId,
          shopifySubscriptionContractId: m.shopifySubscriptionContractId,
          orderUrl: order ? `${adminUrl}/orders/${order.id}` : null,
        };
      }),
      `${adminUrl}/`,
    );
    const ids = due.map((m) => m.id).sort();
    await opts.sender.send({ to, ...email, idempotencyKey: `shopify-cancel-alert-${createHash("sha256").update(ids.join(",")).digest("hex").slice(0, 32)}` });
    await tx
      .update(s.memberships)
      .set({ shopifyCancelAlertedAt: opts.now ?? new Date() })
      .where(inArray(s.memberships.id, ids));
    return { alerted: ids.length };
  });
}

/** For the Delete account screen: pets whose membership renews, and where to cancel it. */
export async function myRenewingMemberships(ctx: CustomerContext, o: Pick<StoreOptions, "storefrontUrl">) {
  const now = new Date();
  const rows = await getDb()
    .select({ m: s.memberships, petName: s.pets.name })
    .from(s.memberships)
    .innerJoin(s.pets, eq(s.pets.id, s.memberships.petId))
    .where(and(eq(s.memberships.customerId, ctx.customerId), eq(s.memberships.status, "active")))
    .orderBy(s.pets.name);
  return {
    petNames: rows.filter((r) => membershipState(r.m, now) === "active").map((r) => r.petName),
    accountUrl: storeAccountUrl(o),
  };
}

export type ContractResult =
  | { status: "membership_updated"; membershipId: string; change: "contract_linked" | "cancelled" | "cancel_confirmed" | "unchanged" }
  | { status: "ignored"; reason: string };

/** `subscription_contracts/*`: link the contract to its membership, and cancel on cancel or expiry. */
export async function applySubscriptionContract(c: NormalizedSubscriptionContract): Promise<ContractResult> {
  return getDb().transaction(async (tx) => {
    const match = [eq(s.memberships.shopifySubscriptionContractId, c.contractId)];
    if (c.originOrderId) match.push(eq(s.memberships.shopifyOrderId, c.originOrderId), eq(s.memberships.lastShopifyOrderId, c.originOrderId));
    const [m] = await tx.select().from(s.memberships).where(or(...match)).for("update").limit(1);
    if (!m) return { status: "ignored" as const, reason: "No membership for this subscription contract" };

    let change: "contract_linked" | "cancelled" | "cancel_confirmed" | "unchanged" = "unchanged";
    if (m.shopifySubscriptionContractId !== c.contractId) {
      await tx.update(s.memberships).set({ shopifySubscriptionContractId: c.contractId, updatedAt: new Date() }).where(eq(s.memberships.id, m.id));
      change = "contract_linked";
    }
    if ((c.status === "cancelled" || c.status === "expired") && m.status === "active") {
      const reason = `Subscription ${c.status} in Shopify`;
      await tx
        .update(s.memberships)
        .set({ status: "cancelled", cancelledAt: new Date(), cancelReason: reason, updatedAt: new Date() })
        .where(eq(s.memberships.id, m.id));
      await recordEvent(tx, {
        entityType: m.petId ? "pet" : "customer",
        entityId: m.petId ?? m.customerId,
        type: "membership.cancelled",
        ...SHOPIFY_ACTOR,
        payload: { membershipId: m.id, reason },
      });
      change = "cancelled";
    } else if ((c.status === "cancelled" || c.status === "expired") && m.shopifyCancelPendingAt) {
      // The team cancelled a deleted account's subscription: nothing left to do.
      await tx.update(s.memberships).set({ shopifyCancelPendingAt: null, updatedAt: new Date() }).where(eq(s.memberships.id, m.id));
      await recordEvent(tx, {
        entityType: "customer",
        entityId: m.customerId,
        type: "membership.shopify_cancelled",
        ...SHOPIFY_ACTOR,
        payload: { membershipId: m.id, status: c.status },
      });
      change = "cancel_confirmed";
    }
    return { status: "membership_updated" as const, membershipId: m.id, change };
  });
}

// ── Month 6 kit ────────────────────────────────────────────────────────

/** MEMBERSHIP_MONTH6_KITS=true turns on the month 6 kit orders. Off by default. */
export function month6KitsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.MEMBERSHIP_MONTH6_KITS?.trim().toLowerCase() === "true";
}

/** Short Shopify tag for one membership period, so a retry finds the draft it already made. */
export function month6Tag(membershipId: string, periodStart: Date): string {
  return `pw-m6-${createHash("sha256").update(`${membershipId}|${periodStart.toISOString()}`).digest("hex").slice(0, 16)}`;
}

export interface Month6Run {
  due: number;
  created: { membershipId: string; shopifyOrderName: string | null; existing: boolean }[];
  failed: { membershipId: string; error: string }[];
}

/**
 * Make the month 6 kit for every active membership whose current year is at least 6 months old
 * and has no month 6 kit yet: a $0 draft order for the right kit, completed into an order.
 *
 * Idempotent twice over: a membership is claimed for its period before Shopify is called (so two
 * runs can't both make one), and the draft carries a tag that a retry looks up first. A failure
 * releases the claim so the next run tries again.
 */
export async function createDueMonth6Kits(o: StoreOptions & { now?: Date; limit?: number }): Promise<Month6Run> {
  const db = getDb();
  const now = o.now ?? new Date();
  const due = await db
    .select({ m: s.memberships, pet: s.pets, customer: s.customers, address: s.addresses })
    .from(s.memberships)
    .innerJoin(s.pets, eq(s.pets.id, s.memberships.petId))
    .innerJoin(s.customers, eq(s.customers.id, s.memberships.customerId))
    .leftJoin(s.orders, eq(s.orders.shopifyOrderId, s.memberships.lastShopifyOrderId))
    .leftJoin(s.addresses, eq(s.addresses.id, s.orders.shippingAddressId))
    .where(
      and(
        eq(s.memberships.status, "active"),
        isNull(s.customers.deletedAt),
        sql`${s.memberships.currentPeriodStart} + interval '6 months' <= ${now.toISOString()}::timestamptz`,
        gt(s.memberships.renewsAt, now),
        or(isNull(s.memberships.month6KitPeriodStart), ne(s.memberships.month6KitPeriodStart, s.memberships.currentPeriodStart)),
      ),
    )
    .orderBy(s.memberships.currentPeriodStart)
    .limit(o.limit ?? 25);

  const run: Month6Run = { due: due.length, created: [], failed: [] };
  if (!due.length) return run;
  const findings = await petFindings(due.map((d) => d.pet.id));
  if (!hasAdmin(o)) throw new ShopifyPayloadError("Month 6 kits need the Shopify Admin API (SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET).");
  const api = await adminApi(o);
  const { catalog } = await getStoreCatalog(o);

  for (const { m, pet, customer, address } of due) {
    const previous = m.month6KitPeriodStart;
    const [claimed] = await db
      .update(s.memberships)
      .set({ month6KitPeriodStart: m.currentPeriodStart, updatedAt: new Date() })
      .where(
        and(
          eq(s.memberships.id, m.id),
          eq(s.memberships.currentPeriodStart, m.currentPeriodStart),
          or(isNull(s.memberships.month6KitPeriodStart), ne(s.memberships.month6KitPeriodStart, s.memberships.currentPeriodStart)),
        ),
      )
      .returning({ id: s.memberships.id, month6PanelChoice: s.memberships.month6PanelChoice });
    if (!claimed) continue; // another run has it

    try {
      // The customer's pick as it stood at the claim: from here on it can't change.
      const panel = month6PanelOf({ ...m, month6PanelChoice: claimed.month6PanelChoice }, findings.get(pet.id));
      const variant = catalog.get(kitSku(m.species, panel));
      if (!variant) throw new Error(`No store variant for ${kitSku(m.species, panel)}`);
      if (!address) throw new Error("No shipping address on the membership's order");
      const done = await createFreeOrderFromDraft(api, {
        idempotencyTag: month6Tag(m.id, m.currentPeriodStart),
        tags: ["membership", "membership-month-6"],
        note: `Month 6 ${panel} kit for ${pet.name}'s ${MEMBERSHIP_PLAN_INFO[m.plan].name} membership. Included, no charge.`,
        email: customer.email,
        shopifyCustomerId: customer.shopifyCustomerId,
        shippingAddress: {
          firstName: customer.firstName,
          lastName: customer.lastName,
          address1: address.line1,
          address2: address.line2,
          city: address.city,
          provinceCode: address.region,
          zip: address.postalCode,
          countryCode: address.country,
        },
        variantId: variant.variantId,
        attributes: { _pet_id: pet.id, _membership_id: m.id },
      });
      await db.transaction(async (tx) => {
        await tx
          .update(s.memberships)
          .set({ month6KitDraftOrderId: done.draftOrderId, month6KitShopifyOrderId: done.orderId, month6KitCreatedAt: new Date(), updatedAt: new Date() })
          .where(eq(s.memberships.id, m.id));
        await recordEvent(tx, {
          entityType: "pet",
          entityId: pet.id,
          type: "membership.month6_kit_ordered",
          ...SHOPIFY_ACTOR,
          payload: { membershipId: m.id, panel, shopifyOrderName: done.orderName, existing: done.existing },
        });
      });
      run.created.push({ membershipId: m.id, shopifyOrderName: done.orderName, existing: done.existing });
    } catch (e) {
      await db.update(s.memberships).set({ month6KitPeriodStart: previous }).where(eq(s.memberships.id, m.id));
      run.failed.push({ membershipId: m.id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return run;
}

/** Which of the scopes memberships need this app's Shopify token has. */
export async function membershipScopeCheck(o: StoreOptions): Promise<{ scopes: string[]; missing: string[] }> {
  if (!hasAdmin(o)) return { scopes: [], missing: ["read_products", "write_draft_orders"] };
  const scopes = await fetchAccessScopes(await adminApi(o));
  const has = new Set(scopes);
  // write_draft_orders covers reading drafts; write_products covers reading products.
  const missing = [
    has.has("read_products") || has.has("write_products") ? null : "read_products",
    has.has("write_draft_orders") ? null : "write_draft_orders",
  ].filter((x): x is string => Boolean(x));
  return { scopes, missing };
}
