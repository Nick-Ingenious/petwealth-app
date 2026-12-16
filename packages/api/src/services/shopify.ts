/**
 * Shopify order intake.
 *
 *   webhook ──► processShopifyWebhook ──► webhook_events (dedupe + audit)
 *                          │
 *                          ├─ orders/paid         ──► ingestShopifyOrder       → customer, address, order, kits
 *                          ├─ orders/create       ──► same, once paid or free (Faire and other channels create
 *                          │                          orders already paid, and $0 orders are never "paid", so
 *                          │                          neither ever sends orders/paid)
 *                          ├─ orders/updated      ──► refundShopifyOrder       → fully refunded: order refunded, unshipped kits cancelled
 *                          │                          (an order we never got is brought in, as for orders/create)
 *                          ├─ orders/cancelled    ──► cancelShopifyOrder       → cancel unshipped kits
 *                          └─ fulfillments/create ──► syncShopifyFulfillment   → outbound shipment, kits Shipped
 *                             fulfillments/update                              → tracking, kits Delivered
 *
 * Outbound kits are packed and shipped by ShipStation (customers) and Defender
 * (3PL); both write the fulfilment back to Shopify, which is where we read it.
 *
 * Every path is idempotent: Shopify retries deliveries and can send the same
 * event twice, so re-processing an already-handled order is a no-op.
 */
import {
  SALES_CHANNEL_INFO,
  isUnresolvedGoogleVisit,
  membershipFirstKit,
  panelsForTestType,
  parseKitProductTitle,
  parseMembershipSku,
  salesChannelFor,
  type KitStatus,
} from "@petwealth/domain";
import { and, asc, eq, getDb, inArray, isNull, schema as s, sql, type DbOrTx } from "@petwealth/db";
import {
  ShopifyPayloadError,
  fetchOrderFulfillments,
  fetchOrdersCreatedBetween,
  getClientCredentialsToken,
  pageOrdersCreatedBetween,
  normalizeShopifyFulfillment,
  normalizeShopifyOrder,
  normalizeSubscriptionContract,
  type NormalizedFulfillment,
  type NormalizedOrder,
  type ShopifyTopic,
} from "@petwealth/integrations/shopify";
import { SHOPIFY_ACTOR, recordEvent } from "../audit";
import { requirePermission, type StaffContext } from "../context";
import { invalid } from "../errors";
import { changeKitStatus } from "./kits";
import { applySubscriptionContract, endMembershipsForOrder, recordMembershipLines, type ContractResult, type MembershipChange } from "./memberships";
import { markReferralEarned, recordReferralFromOrder, voidReferralForOrder } from "./referrals";

export interface ShopifyIntakeOptions {
  /** Shopify test orders (bogus gateway) are ignored unless this is true. */
  acceptTestOrders: boolean;
  /**
   * When to mark a new customer as opted in to transactional SMS:
   * - "marketing_consent": only if they subscribed to SMS at checkout (safest default)
   * - "checkout_phone": any customer who gave a phone number
   */
  smsConsentMode: "marketing_consent" | "checkout_phone";
}

export type IntakeResult =
  | { status: "created"; orderId: string; orderNumber: number; kitCount: number; unmapped: string[]; memberships?: MembershipChange[] }
  | { status: "cancelled"; orderId: string; cancelledKits: string[]; alreadyShipped: string[] }
  | { status: "refunded"; orderId: string; cancelledKits: string[]; alreadyShipped: string[] }
  | { status: "duplicate"; orderId?: string }
  | { status: "fulfilment_synced"; orderId: string; shipmentId: string; created: boolean; kitsShipped: number; kitsDelivered: number }
  | { status: "ignored"; reason: string }
  | Extract<ContractResult, { status: "membership_updated" }>;

// ── Products ───────────────────────────────────────────────────────────

type LineItem = NormalizedOrder["lineItems"][number];

/**
 * Resolve a Shopify line item to our catalog: variant id → SKU → product
 * title. A recognised title with no catalog row creates one, so the catalog
 * fills itself from real orders. Returns null for non-kit items.
 */
async function resolveProduct(tx: DbOrTx, li: LineItem) {
  if (li.variantId) {
    const byVariant = await tx.query.products.findFirst({ where: eq(s.products.shopifyVariantId, li.variantId) });
    if (byVariant) return byVariant;
  }
  if (li.sku) {
    const bySku = await tx.query.products.findFirst({ where: sql`lower(${s.products.sku}) = ${li.sku.toLowerCase()}` });
    if (bySku) return bySku;
  }
  // A membership ships its first kit: the Complete Health Kit, or the Essentials pick.
  const member = parseMembershipSku(li.sku);
  if (member) {
    const kind = and(eq(s.products.species, member.species), eq(s.products.testType, membershipFirstKit(member)));
    return (
      (await tx.query.products.findFirst({ where: and(kind, eq(s.products.active, true)), orderBy: asc(s.products.createdAt) })) ??
      (await tx.query.products.findFirst({ where: kind, orderBy: asc(s.products.createdAt) })) ??
      null
    );
  }
  const parsed = parseKitProductTitle(li.title);
  if (!parsed) return null;

  const sameKind = await tx.query.products.findFirst({
    where: and(eq(s.products.species, parsed.species), eq(s.products.testType, parsed.testType), sql`${s.products.shopifyVariantId} is null`),
  });
  if (sameKind && li.variantId) {
    const [linked] = await tx.update(s.products).set({ shopifyVariantId: li.variantId }).where(eq(s.products.id, sameKind.id)).returning();
    return linked!;
  }
  if (sameKind) return sameKind;

  const [created] = await tx
    .insert(s.products)
    .values({
      sku: li.sku ?? `SHOPIFY-${li.variantId ?? li.shopifyLineItemId}`,
      shopifyVariantId: li.variantId,
      name: li.title,
      species: parsed.species,
      testType: parsed.testType,
      priceCents: li.unitPriceCents,
    })
    .onConflictDoNothing()
    .returning();
  return created ?? (await tx.query.products.findFirst({ where: eq(s.products.sku, li.sku ?? "") })) ?? null;
}

// ── Customers ──────────────────────────────────────────────────────────

async function upsertCustomer(tx: DbOrTx, c: NormalizedOrder["customer"], opts: ShopifyIntakeOptions) {
  const consent = opts.smsConsentMode === "checkout_phone" ? Boolean(c.phone) : c.smsMarketingConsent && Boolean(c.phone);
  const existing =
    (c.shopifyCustomerId &&
      (await tx.query.customers.findFirst({ where: eq(s.customers.shopifyCustomerId, c.shopifyCustomerId) }))) ||
    (await tx.query.customers.findFirst({ where: sql`lower(${s.customers.email}) = ${c.email}` }));

  if (!existing) {
    const [row] = await tx
      .insert(s.customers)
      .values({
        email: c.email,
        firstName: c.firstName,
        lastName: c.lastName,
        phone: c.phone,
        smsOptIn: consent,
        shopifyCustomerId: c.shopifyCustomerId,
      })
      .returning();
    return { customer: row!, created: true };
  }
  // Fill gaps only — never overwrite details staff or the customer already set,
  // and never turn SMS *off* from Shopify (opt-outs are handled via STOP replies).
  const patch: Partial<typeof s.customers.$inferInsert> = {};
  if (!existing.shopifyCustomerId && c.shopifyCustomerId) patch.shopifyCustomerId = c.shopifyCustomerId;
  if (!existing.firstName && c.firstName) patch.firstName = c.firstName;
  if (!existing.lastName && c.lastName) patch.lastName = c.lastName;
  if (!existing.phone && c.phone) patch.phone = c.phone;
  if (!existing.smsOptIn && consent) patch.smsOptIn = true;
  if (!Object.keys(patch).length) return { customer: existing, created: false };
  const [row] = await tx.update(s.customers).set(patch).where(eq(s.customers.id, existing.id)).returning();
  return { customer: row!, created: false };
}

async function upsertAddress(tx: DbOrTx, customerId: string, a: NonNullable<NormalizedOrder["shippingAddress"]>) {
  const existing = await tx.query.addresses.findFirst({
    where: and(eq(s.addresses.customerId, customerId), sql`lower(${s.addresses.line1}) = ${a.line1.toLowerCase()}`, eq(s.addresses.postalCode, a.postalCode)),
  });
  if (existing) return existing;
  const hasDefault = await tx.$count(s.addresses, and(eq(s.addresses.customerId, customerId), eq(s.addresses.isDefault, true)));
  const [row] = await tx.insert(s.addresses).values({ customerId, ...a, isDefault: hasDefault === 0 }).returning();
  return row!;
}

// ── Orders ─────────────────────────────────────────────────────────────

/** First-visit attribution columns. Orders with nothing recorded keep a null channel. */
export function attributionColumns(order: NormalizedOrder) {
  const a = order.attribution;
  return {
    acquisitionChannel: a.channel === "unknown" ? null : a.channel,
    landingSite: a.landingSite,
    referringSite: a.referringSite,
    utmSource: a.utmSource,
    utmMedium: a.utmMedium,
    utmCampaign: a.utmCampaign,
    gclid: a.gclid,
    fbclid: a.fbclid,
  };
}

/** Tags and the creating sales channel, which decide the order's line on the Revenue report. */
export const tagColumns = (order: NormalizedOrder) => ({
  shopifyTags: order.tags,
  shopifySourceName: order.sourceName,
});

const sameTags = (a: readonly string[] | null, b: readonly string[]) =>
  (a ?? []).join("\n") === b.join("\n");

export async function ingestShopifyOrder(order: NormalizedOrder, opts: ShopifyIntakeOptions): Promise<IntakeResult> {
  if (order.isTest && !opts.acceptTestOrders) return { status: "ignored", reason: "Shopify test order" };
  if (order.cancelledAt) return { status: "ignored", reason: "Order is already cancelled in Shopify" };

  return getDb().transaction(async (tx) => {
    const dup = await tx.query.orders.findFirst({ where: eq(s.orders.shopifyOrderId, order.shopifyOrderId) });
    if (dup) return { status: "duplicate", orderId: dup.id };

    const resolved: { li: LineItem; product: NonNullable<Awaited<ReturnType<typeof resolveProduct>>> }[] = [];
    const unmapped: string[] = [];
    for (const li of order.lineItems) {
      const product = await resolveProduct(tx, li);
      if (product) resolved.push({ li, product });
      else if (li.requiresShipping) unmapped.push(li.title);
    }
    if (!resolved.length && !unmapped.length) return { status: "ignored", reason: "No physical items (e.g. gift card only)" };

    const { customer, created: newCustomer } = await upsertCustomer(tx, order.customer, opts);
    const address = order.shippingAddress ? await upsertAddress(tx, customer.id, order.shippingAddress) : null;

    const [row] = await tx
      .insert(s.orders)
      .values({
        shopifyOrderId: order.shopifyOrderId,
        shopifyOrderName: order.name,
        customerId: customer.id,
        source: "shopify",
        subtotalCents: order.subtotalCents,
        discountCents: order.discountCents,
        shippingCents: order.shippingCents,
        taxCents: order.taxCents,
        totalCents: order.totalCents,
        shippingAddressId: address?.id ?? null,
        placedAt: order.placedAt,
        ...attributionColumns(order),
        ...tagColumns(order),
      })
      // orders/create and orders/paid can arrive together for the same order.
      .onConflictDoNothing({ target: s.orders.shopifyOrderId })
      .returning();
    if (!row) {
      const other = await tx.query.orders.findFirst({ where: eq(s.orders.shopifyOrderId, order.shopifyOrderId) });
      return { status: "duplicate", orderId: other?.id };
    }

    let kitCount = 0;
    for (const { li, product } of resolved) {
      const [item] = await tx
        .insert(s.orderItems)
        .values({ orderId: row!.id, productId: product.id, quantity: li.quantity, unitPriceCents: li.unitPriceCents, shopifyLineItemId: li.shopifyLineItemId })
        .returning();
      const kitRows = Array.from({ length: li.quantity }).flatMap(() =>
        panelsForTestType(product.testType).map((panel) => ({
          orderId: row!.id,
          orderItemId: item!.id,
          customerId: customer.id,
          species: product.species,
          panel,
          status: "ordered" as KitStatus,
        })),
      );
      const kits = await tx.insert(s.kits).values(kitRows).returning({ id: s.kits.id });
      for (const k of kits) {
        await recordEvent(tx, { entityType: "kit", entityId: k.id, type: "kit.created", ...SHOPIFY_ACTOR, payload: { product: product.name } });
      }
      kitCount += kits.length;
    }

    await recordEvent(tx, {
      entityType: "order",
      entityId: row!.id,
      type: "order.created",
      ...SHOPIFY_ACTOR,
      payload: { shopifyOrderName: order.name, totalCents: order.totalCents, kitCount, newCustomer },
    });
    if (unmapped.length) {
      await recordEvent(tx, {
        entityType: "order",
        entityId: row!.id,
        type: "order.needs_attention",
        ...SHOPIFY_ACTOR,
        payload: { reason: "Unrecognised products, so no kits were created for these items", items: unmapped },
      });
    }
    const memberships = await recordMembershipLines(tx, order, { orderId: row!.id, customerId: customer.id });
    await recordReferralFromOrder(tx, order, { orderId: row!.id, customerId: customer.id });
    return { status: "created", orderId: row!.id, orderNumber: row!.number!, kitCount, unmapped, ...(memberships.length ? { memberships } : {}) };
  });
}

/** Paid (fully or partly), or free: an order we should fulfil. Pending and voided orders wait for orders/paid. */
export function isPaidOrFree(order: Pick<NormalizedOrder, "financialStatus" | "totalCents">): boolean {
  return order.totalCents === 0 || ["paid", "partially_paid", "partially_refunded"].includes(order.financialStatus ?? "");
}

/** orders/create: only orders that are already paid or free; the rest arrive with orders/paid. */
export async function ingestCreatedShopifyOrder(order: NormalizedOrder, opts: ShopifyIntakeOptions): Promise<IntakeResult> {
  if (!isPaidOrFree(order)) return { status: "ignored", reason: `Not paid yet (${order.financialStatus ?? "no status"}); orders/paid brings it in` };
  return ingestShopifyOrder(order, opts);
}

/** Statuses that can still be cancelled without anything physical having happened. */
const CANCELLABLE: readonly KitStatus[] = ["ordered", "label_created"];

export async function cancelShopifyOrder(order: NormalizedOrder): Promise<IntakeResult> {
  return getDb().transaction(async (tx) => {
    const existing = await tx.query.orders.findFirst({ where: eq(s.orders.shopifyOrderId, order.shopifyOrderId) });
    if (!existing) return { status: "ignored", reason: "Order was never imported" };
    if (existing.status === "cancelled") return { status: "duplicate", orderId: existing.id };

    const kits = await tx.select().from(s.kits).where(eq(s.kits.orderId, existing.id)).for("update");
    const cancelledKits: string[] = [];
    const alreadyShipped: string[] = [];
    for (const kit of kits) {
      if (CANCELLABLE.includes(kit.status)) {
        await changeKitStatus(tx, kit, "cancelled", SHOPIFY_ACTOR, { reason: order.cancelReason ?? "Cancelled in Shopify" });
        cancelledKits.push(kit.code ?? kit.id);
      } else if (kit.status !== "cancelled") {
        alreadyShipped.push(kit.code ?? kit.id);
      }
    }
    await tx
      .update(s.orders)
      .set({ status: "cancelled", cancelledAt: order.cancelledAt ?? new Date(), cancelReason: order.cancelReason })
      .where(eq(s.orders.id, existing.id));
    await endMembershipsForOrder(tx, order.shopifyOrderId, `Order cancelled in Shopify${order.cancelReason ? ` (${order.cancelReason})` : ""}`);
    await voidReferralForOrder(tx, existing.id, "Order cancelled before it shipped");
    await recordEvent(tx, {
      entityType: "order",
      entityId: existing.id,
      type: alreadyShipped.length ? "order.needs_attention" : "order.cancelled",
      ...SHOPIFY_ACTOR,
      payload: {
        reason: order.cancelReason,
        cancelledKits,
        ...(alreadyShipped.length ? { alreadyShipped, action: "Kits already shipped. Arrange the return or refund manually" } : {}),
      },
    });
    return { status: "cancelled", orderId: existing.id, cancelledKits, alreadyShipped };
  });
}

/**
 * A fully refunded Shopify order: the order stops counting as revenue and kits
 * that haven't left the warehouse are cancelled. Kits already out are left as
 * they are (refunds after results happen) and listed on the event.
 */
export async function refundShopifyOrder(order: NormalizedOrder): Promise<IntakeResult> {
  if (order.financialStatus !== "refunded") return { status: "ignored", reason: `Not fully refunded (${order.financialStatus ?? "no status"})` };
  return getDb().transaction(async (tx) => {
    const [existing] = await tx.select().from(s.orders).where(eq(s.orders.shopifyOrderId, order.shopifyOrderId)).for("update");
    if (!existing) return { status: "ignored", reason: "Order was never imported" };
    if (existing.status === "refunded" || existing.status === "cancelled") return { status: "duplicate", orderId: existing.id };

    const kits = await tx.select().from(s.kits).where(eq(s.kits.orderId, existing.id)).for("update");
    const cancelledKits: string[] = [];
    const alreadyShipped: string[] = [];
    for (const kit of kits) {
      if (CANCELLABLE.includes(kit.status)) {
        await changeKitStatus(tx, kit, "cancelled", SHOPIFY_ACTOR, { reason: "Refunded in Shopify" });
        cancelledKits.push(kit.code ?? kit.id);
      } else if (kit.status !== "cancelled") {
        alreadyShipped.push(kit.code ?? kit.id);
      }
    }
    await tx.update(s.orders).set({ status: "refunded" }).where(eq(s.orders.id, existing.id));
    await endMembershipsForOrder(tx, order.shopifyOrderId, "Order refunded in Shopify");
    await voidReferralForOrder(tx, existing.id, "Order refunded before it shipped");
    await recordEvent(tx, {
      entityType: "order",
      entityId: existing.id,
      type: "order.refunded",
      ...SHOPIFY_ACTOR,
      payload: { cancelledKits, ...(alreadyShipped.length ? { alreadyShipped } : {}) },
    });
    return { status: "refunded", orderId: existing.id, cancelledKits, alreadyShipped };
  });
}

/** orders/updated: refunds for orders we have; an order we never got comes in as for orders/create. */
export async function updateShopifyOrder(order: NormalizedOrder, opts: ShopifyIntakeOptions): Promise<IntakeResult> {
  const known = await getDb().query.orders.findFirst({
    where: eq(s.orders.shopifyOrderId, order.shopifyOrderId),
    columns: { id: true, acquisitionChannel: true, shopifyTags: true, shopifySourceName: true },
  });
  if (!known) {
    if (order.cancelledAt || order.financialStatus === "refunded") return { status: "ignored", reason: "Never imported, and cancelled or refunded" };
    return ingestCreatedShopifyOrder(order, opts);
  }
  // Orders that came in through the catch-up sync have no landing page; a later webhook fills it in.
  if (known.acquisitionChannel == null && order.attribution.channel !== "unknown") {
    await getDb().update(s.orders).set(attributionColumns(order)).where(eq(s.orders.id, known.id));
  }
  // Staff tag wholesale orders in Shopify, sometimes after the order came in.
  const tagsChanged =
    !sameTags(known.shopifyTags, order.tags) || known.shopifySourceName !== order.sourceName;
  if (tagsChanged)
    await getDb().update(s.orders).set(tagColumns(order)).where(eq(s.orders.id, known.id));
  if (order.financialStatus === "refunded") return refundShopifyOrder(order);
  return { status: "ignored", reason: tagsChanged ? "Tags updated" : "No change we track" };
}

// ── Fulfilments ───────────────────────────────────────────────────────

type KitRow = typeof s.kits.$inferSelect;

/** Kits still waiting to leave the warehouse. */
const NOT_SHIPPED: readonly KitStatus[] = ["ordered", "label_created"];

/**
 * The order's kits a fulfilment shipped: match each fulfilled line item to
 * its order item (line item id, then variant, SKU or title for orders imported
 * before we stored line item ids), then take that many unshipped kits. A
 * fulfilment with no line items ships everything still waiting.
 */
async function kitsForFulfillment(tx: DbOrTx, orderId: string, f: NormalizedFulfillment): Promise<KitRow[]> {
  const already = tx
    .select({ kitId: s.shipmentKits.kitId })
    .from(s.shipmentKits)
    .innerJoin(s.shipments, eq(s.shipmentKits.shipmentId, s.shipments.id))
    .where(and(eq(s.shipments.direction, "outbound"), eq(s.shipments.orderId, orderId)));
  const waiting = await tx
    .select()
    .from(s.kits)
    .where(and(eq(s.kits.orderId, orderId), inArray(s.kits.status, [...NOT_SHIPPED]), sql`${s.kits.id} not in (${already})`))
    .orderBy(asc(s.kits.createdAt))
    .for("update");
  if (!f.lineItems.length) return waiting;

  const items = await tx
    .select({ item: s.orderItems, product: s.products })
    .from(s.orderItems)
    .innerJoin(s.products, eq(s.orderItems.productId, s.products.id))
    .where(eq(s.orderItems.orderId, orderId));
  const used = new Set<string>();
  const picked: KitRow[] = [];
  for (const li of f.lineItems) {
    const parsed = parseKitProductTitle(li.title);
    const match =
      items.find((x) => x.item.shopifyLineItemId === li.shopifyLineItemId) ??
      items.find((x) => li.variantId && x.product.shopifyVariantId === li.variantId) ??
      items.find((x) => li.sku && x.product.sku.toLowerCase() === li.sku.toLowerCase()) ??
      items.find((x) => parsed && x.product.species === parsed.species && x.product.testType === parsed.testType);
    if (!match) continue; // not a kit (e.g. merch)
    const want = li.quantity * panelsForTestType(match.product.testType).length;
    for (const kit of waiting) {
      if (picked.length && picked.filter((k) => k.orderItemId === match.item.id).length >= want) break;
      if (kit.orderItemId === match.item.id && !used.has(kit.id)) {
        used.add(kit.id);
        picked.push(kit);
      }
    }
  }
  return picked;
}

const SHIPMENT_STATUS = { shipped: "in_transit", delivered: "delivered", cancelled: "voided", failed: "exception" } as const;

/** Record (or update) the outbound shipment for a Shopify fulfilment and move its kits along. */
export async function syncShopifyFulfillment(f: NormalizedFulfillment): Promise<IntakeResult> {
  return getDb().transaction(async (tx) => {
    const order = await tx.query.orders.findFirst({ where: eq(s.orders.shopifyOrderId, f.shopifyOrderId) });
    if (!order) return { status: "ignored", reason: "Order was never imported" };

    const status = SHIPMENT_STATUS[f.state];
    const deliveredAt = f.state === "delivered" ? f.occurredAt : null;
    let [shipment] = await tx.select().from(s.shipments).where(eq(s.shipments.shopifyFulfillmentId, f.shopifyFulfillmentId)).for("update");
    const created = !shipment;

    if (!shipment) {
      // Split fulfilments can share one tracking number; keep the first owner of it.
      const clash =
        f.trackingNumber &&
        (await tx.query.shipments.findFirst({ where: and(eq(s.shipments.carrier, f.carrier), eq(s.shipments.trackingNumber, f.trackingNumber)) }));
      [shipment] = await tx
        .insert(s.shipments)
        .values({
          direction: "outbound",
          carrier: f.carrier,
          trackingNumber: clash ? null : f.trackingNumber,
          trackingUrl: f.trackingUrl,
          status,
          statusDetail: [f.carrierName, f.name, clash ? `tracking ${f.trackingNumber}` : null].filter(Boolean).join(" · ") || null,
          orderId: order.id,
          customerId: order.customerId,
          shopifyFulfillmentId: f.shopifyFulfillmentId,
          pickedUpAt: f.occurredAt,
          deliveredAt,
          lastCarrierEventAt: f.occurredAt,
        })
        .returning();
      const kits = await kitsForFulfillment(tx, order.id, f);
      if (kits.length) await tx.insert(s.shipmentKits).values(kits.map((k) => ({ shipmentId: shipment!.id, kitId: k.id })));
      await recordEvent(tx, {
        entityType: "shipment",
        entityId: shipment!.id,
        type: "shipment.created",
        ...SHOPIFY_ACTOR,
        payload: { direction: "outbound", fulfillment: f.name, carrier: f.carrierName, trackingNumber: f.trackingNumber, kits: kits.length },
      });
      if (!kits.length) {
        await recordEvent(tx, {
          entityType: "order",
          entityId: order.id,
          type: "order.needs_attention",
          ...SHOPIFY_ACTOR,
          payload: { reason: `Shopify fulfilment ${f.name ?? f.shopifyFulfillmentId} didn't match any kits waiting to ship` },
        });
      }
    } else if (shipment.status !== status || (f.trackingNumber && shipment.trackingNumber !== f.trackingNumber && !shipment.trackingNumber)) {
      [shipment] = await tx
        .update(s.shipments)
        .set({
          status,
          trackingNumber: shipment.trackingNumber ?? f.trackingNumber,
          trackingUrl: f.trackingUrl ?? shipment.trackingUrl,
          deliveredAt: deliveredAt ?? shipment.deliveredAt,
          lastCarrierEventAt: f.occurredAt,
        })
        .where(eq(s.shipments.id, shipment.id))
        .returning();
      await recordEvent(tx, {
        entityType: "shipment",
        entityId: shipment!.id,
        type: `shipment.${status}`,
        ...SHOPIFY_ACTOR,
        payload: { fulfillment: f.name, trackingNumber: f.trackingNumber },
      });
    }

    const kitIds = (await tx.select({ kitId: s.shipmentKits.kitId }).from(s.shipmentKits).where(eq(s.shipmentKits.shipmentId, shipment!.id))).map((r) => r.kitId);
    const kits = kitIds.length ? await tx.select().from(s.kits).where(inArray(s.kits.id, kitIds)).for("update") : [];
    const payload = { via: "shopify", fulfillment: f.name, carrier: f.carrierName, trackingNumber: f.trackingNumber };
    let kitsShipped = 0;
    let kitsDelivered = 0;
    if (f.state === "shipped" || f.state === "delivered") {
      for (let kit of kits) {
        if (NOT_SHIPPED.includes(kit.status)) {
          kit = await changeKitStatus(tx, kit, "shipped", SHOPIFY_ACTOR, payload);
          kitsShipped++;
        }
        if (f.state === "delivered" && kit.status === "shipped") {
          await changeKitStatus(tx, kit, "delivered", SHOPIFY_ACTOR, payload);
          kitsDelivered++;
        }
      }
    } else if (created || kits.some((k) => k.status === "shipped")) {
      await recordEvent(tx, {
        entityType: "order",
        entityId: order.id,
        type: "order.needs_attention",
        ...SHOPIFY_ACTOR,
        payload: { reason: `Shopify fulfilment ${f.name ?? f.shopifyFulfillmentId} was ${f.state}. Check the kits' status by hand.` },
      });
    }

    // A referred friend's order on its way earns the referrer their reward.
    if (f.state === "shipped" || f.state === "delivered") await markReferralEarned(tx, order.id, f.occurredAt);

    // The order is fulfilled once nothing is left waiting to ship.
    if (order.status === "open") {
      const [left] = await tx
        .select({ n: sql<number>`count(*)`.mapWith(Number) })
        .from(s.kits)
        .where(and(eq(s.kits.orderId, order.id), inArray(s.kits.status, [...NOT_SHIPPED])));
      if (!left?.n && kitsShipped) await tx.update(s.orders).set({ status: "fulfilled" }).where(eq(s.orders.id, order.id));
    }
    return { status: "fulfilment_synced", orderId: order.id, shipmentId: shipment!.id, created, kitsShipped, kitsDelivered };
  });
}

/**
 * Pull fulfilments from the Shopify Admin API for orders that still have kits
 * waiting to ship (orders fulfilled before the webhooks were set up). Run from
 * the admin Orders page; each run handles up to `limit` orders.
 */
export async function backfillShopifyFulfillments(
  ctx: StaffContext,
  opts: {
    shopDomain?: string | null;
    /** A Dev Dashboard app's credentials (preferred), or a legacy custom app's token. */
    clientId?: string | null;
    clientSecret?: string | null;
    accessToken?: string | null;
    apiVersion?: string;
    limit?: number;
    fetchImpl?: typeof fetch;
  },
) {
  requirePermission(ctx, "orders.manage");
  const accessToken = await adminToken(opts);
  const db = getDb();
  const orders = await db
    .selectDistinct({ id: s.orders.id, shopifyOrderId: s.orders.shopifyOrderId, placedAt: s.orders.placedAt })
    .from(s.orders)
    .innerJoin(s.kits, eq(s.kits.orderId, s.orders.id))
    .where(and(eq(s.orders.source, "shopify"), eq(s.orders.status, "open"), inArray(s.kits.status, [...NOT_SHIPPED]), sql`${s.orders.shopifyOrderId} is not null`))
    .orderBy(asc(s.orders.placedAt));
  const batch = orders.slice(0, opts.limit ?? 40);
  const result = { checked: 0, fulfilments: 0, kitsShipped: 0, kitsDelivered: 0, remaining: orders.length - batch.length, errors: [] as string[] };
  for (const o of batch) {
    result.checked++;
    try {
      const fulfilments = await fetchOrderFulfillments(
        { shopDomain: opts.shopDomain!, accessToken, apiVersion: opts.apiVersion, fetchImpl: opts.fetchImpl },
        o.shopifyOrderId!,
      );
      for (const f of fulfilments) {
        const r = await syncShopifyFulfillment(f);
        if (r.status === "fulfilment_synced") {
          result.fulfilments++;
          result.kitsShipped += r.kitsShipped;
          result.kitsDelivered += r.kitsDelivered;
        }
      }
    } catch (e) {
      if (e instanceof ShopifyPayloadError && /token/.test(e.message)) throw invalid(e.message);
      result.errors.push(`Order ${o.shopifyOrderId}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return result;
}

export interface ShopifyOrderSyncResult {
  found: number;
  alreadyHere: number;
  created: { name: string; totalCents: number; kits: number }[];
  /** Orders already here that Shopify shows as fully refunded, now marked refunded. */
  refunded: { name: string; totalCents: number; kitsCancelled: number }[];
  skipped: { name: string; reason: string }[];
  errors: string[];
}

/**
 * Bring in orders Shopify has but we don't, for a date range (YYYY-MM-DD, `to`
 * exclusive, in the shop's time zone). Same rules as the webhooks: paid or free
 * orders only, never twice. Shipping already recorded in Shopify comes along,
 * and orders we have that Shopify shows as fully refunded are marked refunded.
 */
export async function syncShopifyOrders(
  ctx: StaffContext,
  opts: {
    from: string;
    to: string;
    intake: ShopifyIntakeOptions;
    shopDomain?: string | null;
    clientId?: string | null;
    clientSecret?: string | null;
    accessToken?: string | null;
    apiVersion?: string;
    fetchImpl?: typeof fetch;
  },
): Promise<ShopifyOrderSyncResult> {
  requirePermission(ctx, "orders.manage");
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!day.test(opts.from) || !day.test(opts.to) || opts.from >= opts.to) throw invalid("Choose a start date before the end date.");
  if (Date.parse(opts.to) - Date.parse(opts.from) > 93 * 86_400_000) throw invalid("Sync at most 3 months at a time.");
  const accessToken = await adminToken(opts);
  const api = { shopDomain: opts.shopDomain!, accessToken, apiVersion: opts.apiVersion, fetchImpl: opts.fetchImpl };

  let payloads: Record<string, unknown>[];
  try {
    payloads = await fetchOrdersCreatedBetween(api, opts.from, opts.to);
  } catch (e) {
    if (e instanceof ShopifyPayloadError) throw invalid(e.message);
    throw e;
  }
  const ids = payloads.map((p) => String(p.id));
  const knownRows = ids.length
    ? await getDb().select({ id: s.orders.shopifyOrderId, status: s.orders.status, totalCents: s.orders.totalCents }).from(s.orders).where(inArray(s.orders.shopifyOrderId, ids))
    : [];
  const known = new Map(knownRows.map((r) => [r.id!, r]));
  const result: ShopifyOrderSyncResult = { found: payloads.length, alreadyHere: known.size, created: [], refunded: [], skipped: [], errors: [] };

  for (const payload of payloads) {
    const name = String(payload.name);
    const mine = known.get(String(payload.id));
    if (mine) {
      if (payload.financial_status === "refunded" && mine.status !== "refunded" && mine.status !== "cancelled") {
        try {
          const r = await refundShopifyOrder(normalizeShopifyOrder(payload));
          if (r.status === "refunded") result.refunded.push({ name, totalCents: mine.totalCents, kitsCancelled: r.cancelledKits.length });
        } catch (e) {
          result.errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      continue;
    }
    try {
      const order = normalizeShopifyOrder(payload);
      if (order.cancelledAt) {
        result.skipped.push({ name, reason: "Cancelled in Shopify" });
        continue;
      }
      if (!isPaidOrFree(order)) {
        result.skipped.push({ name, reason: `Not paid (${order.financialStatus ?? "no status"})` });
        continue;
      }
      const r = await ingestShopifyOrder(order, opts.intake);
      if (r.status !== "created") {
        if (r.status === "ignored") result.skipped.push({ name, reason: r.reason });
        continue;
      }
      result.created.push({ name, totalCents: order.totalCents, kits: r.kitCount });
      for (const f of await fetchOrderFulfillments(api, order.shopifyOrderId)) await syncShopifyFulfillment(f);
    } catch (e) {
      result.errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return result;
}

export interface OrderAttributionBackfillResult {
  /** Orders Shopify returned for the date range. */
  checked: number;
  /** Not in our database (test, unpaid or cancelled orders, or not synced yet). */
  notHere: number;
  /** Already had a landing page or channel; left as they are. */
  alreadyRecorded: number;
  /** Shopify has no first visit for them (draft, POS and many app orders). */
  nothingRecorded: number;
  /** From Google with no click id or paid UTM: paid and organic can't be told apart, so left unrecorded. */
  googleUnclear: number;
  /** Filled in (or, on a dry run, would be). */
  updated: number;
  byChannel: Record<string, number>;
  errors: string[];
}

/**
 * Fill first-visit attribution on orders we already have, from Shopify's
 * customer journey summary, for orders created from `from` up to `to`
 * (YYYY-MM-DD, `to` exclusive, shop time zone). Only orders with no landing
 * page and no channel are touched, and the update re-checks that in SQL, so
 * recorded values are never overwritten and running it again is a no-op.
 * Visits from Google without a click id or paid UTM are skipped (see
 * `isUnresolvedGoogleVisit`), so they show as not recorded rather than organic.
 * Run once after deploying, from `pnpm --filter @petwealth/api attribution:backfill`.
 */
export async function backfillOrderAttribution(opts: {
  from: string;
  to: string;
  dryRun?: boolean;
  shopDomain?: string | null;
  clientId?: string | null;
  clientSecret?: string | null;
  accessToken?: string | null;
  apiVersion?: string;
  fetchImpl?: typeof fetch;
  onPage?: (soFar: OrderAttributionBackfillResult) => void;
}): Promise<OrderAttributionBackfillResult> {
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!day.test(opts.from) || !day.test(opts.to) || opts.from >= opts.to) throw invalid("Choose a start date before the end date.");
  const accessToken = await adminToken(opts);
  const api = { shopDomain: opts.shopDomain!, accessToken, apiVersion: opts.apiVersion, fetchImpl: opts.fetchImpl };
  const db = getDb();
  const result: OrderAttributionBackfillResult = { checked: 0, notHere: 0, alreadyRecorded: 0, nothingRecorded: 0, googleUnclear: 0, updated: 0, byChannel: {}, errors: [] };

  try {
    for await (const payloads of pageOrdersCreatedBetween(api, opts.from, opts.to)) {
      result.checked += payloads.length;
      const ids = payloads.map((p) => String(p.id));
      const rows = ids.length
        ? await db
            .select({ id: s.orders.id, shopifyOrderId: s.orders.shopifyOrderId, landingSite: s.orders.landingSite, channel: s.orders.acquisitionChannel })
            .from(s.orders)
            .where(inArray(s.orders.shopifyOrderId, ids))
        : [];
      const here = new Map(rows.map((r) => [r.shopifyOrderId!, r]));
      for (const payload of payloads) {
        const mine = here.get(String(payload.id));
        if (!mine) {
          result.notHere++;
          continue;
        }
        if (mine.landingSite != null || mine.channel != null) {
          result.alreadyRecorded++;
          continue;
        }
        try {
          const order = normalizeShopifyOrder(payload);
          const cols = attributionColumns(order);
          if (cols.landingSite == null && cols.referringSite == null && cols.acquisitionChannel == null) {
            result.nothingRecorded++;
            continue;
          }
          // Shopify's journey drops gclid, so a Google Ads click reads as organic search. Leave it blank.
          if (isUnresolvedGoogleVisit(order.attribution, typeof payload.first_visit_source === "string" ? payload.first_visit_source : null)) {
            result.googleUnclear++;
            continue;
          }
          if (!opts.dryRun) {
            const done = await db
              .update(s.orders)
              .set(cols)
              .where(and(eq(s.orders.id, mine.id), isNull(s.orders.landingSite), isNull(s.orders.acquisitionChannel)))
              .returning({ id: s.orders.id });
            // A webhook recorded it between our read and this write.
            if (!done.length) {
              result.alreadyRecorded++;
              continue;
            }
          }
          result.updated++;
          const channel = cols.acquisitionChannel ?? "unknown";
          result.byChannel[channel] = (result.byChannel[channel] ?? 0) + 1;
        } catch (e) {
          result.errors.push(
            `${String(payload.name)}: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }
      opts.onPage?.(result);
    }
  } catch (e) {
    if (e instanceof ShopifyPayloadError) throw invalid(e.message);
    throw e;
  }
  return result;
}

export interface OrderTagBackfillResult {
  /** Orders Shopify returned for the date range. */
  checked: number;
  /** Not in our database. */
  notHere: number;
  /** Tags already match. */
  unchanged: number;
  /** Written (or, on a dry run, would be). */
  updated: number;
  /** Updated orders that now count as wholesale on the Revenue report. */
  wholesale: number;
  errors: string[];
}

/**
 * Copy Shopify order tags and source name onto orders we already have, for
 * orders created from `from` up to `to` (YYYY-MM-DD, `to` exclusive). Faire
 * orders are tagged Wholesale, which moves them off direct-to-consumer on the
 * Revenue report. Safe to rerun. Run from `pnpm --filter @petwealth/api tags:backfill`.
 */
export async function backfillOrderTags(opts: {
  from: string;
  to: string;
  dryRun?: boolean;
  shopDomain?: string | null;
  clientId?: string | null;
  clientSecret?: string | null;
  accessToken?: string | null;
  apiVersion?: string;
  fetchImpl?: typeof fetch;
  onPage?: (soFar: OrderTagBackfillResult) => void;
}): Promise<OrderTagBackfillResult> {
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!day.test(opts.from) || !day.test(opts.to) || opts.from >= opts.to)
    throw invalid("Choose a start date before the end date.");
  const accessToken = await adminToken(opts);
  const api = {
    shopDomain: opts.shopDomain!,
    accessToken,
    apiVersion: opts.apiVersion,
    fetchImpl: opts.fetchImpl,
  };
  const db = getDb();
  const result: OrderTagBackfillResult = {
    checked: 0,
    notHere: 0,
    unchanged: 0,
    updated: 0,
    wholesale: 0,
    errors: [],
  };
  try {
    for await (const payloads of pageOrdersCreatedBetween(api, opts.from, opts.to)) {
      result.checked += payloads.length;
      const ids = payloads.map((p) => String(p.id));
      const rows = ids.length
        ? await db
            .select({
              id: s.orders.id,
              shopifyOrderId: s.orders.shopifyOrderId,
              source: s.orders.source,
              tags: s.orders.shopifyTags,
              sourceName: s.orders.shopifySourceName,
            })
            .from(s.orders)
            .where(inArray(s.orders.shopifyOrderId, ids))
        : [];
      const here = new Map(rows.map((r) => [r.shopifyOrderId!, r]));
      for (const payload of payloads) {
        const mine = here.get(String(payload.id));
        if (!mine) {
          result.notHere++;
          continue;
        }
        try {
          const order = normalizeShopifyOrder(payload);
          if (sameTags(mine.tags, order.tags) && mine.sourceName === order.sourceName) {
            result.unchanged++;
            continue;
          }
          if (!opts.dryRun)
            await db.update(s.orders).set(tagColumns(order)).where(eq(s.orders.id, mine.id));
          result.updated++;
          if (
            SALES_CHANNEL_INFO[
              salesChannelFor({
                source: mine.source,
                shopifyTags: order.tags,
                shopifySourceName: order.sourceName,
              })
            ].segment === "wholesale"
          ) {
            result.wholesale++;
          }
        } catch (e) {
          result.errors.push(`${String(payload.name)}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      opts.onPage?.(result);
    }
  } catch (e) {
    if (e instanceof ShopifyPayloadError) throw invalid(e.message);
    throw e;
  }
  return result;
}

async function adminToken(opts: { shopDomain?: string | null; clientId?: string | null; clientSecret?: string | null; accessToken?: string | null; fetchImpl?: typeof fetch }) {
  const hasClient = Boolean(opts.clientId && opts.clientSecret);
  if (!opts.shopDomain || (!hasClient && !opts.accessToken)) {
    throw invalid("Shopify Admin API access isn't set up yet. Add SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET in Vercel.");
  }
  try {
    return hasClient
      ? await getClientCredentialsToken({ shopDomain: opts.shopDomain, clientId: opts.clientId!, clientSecret: opts.clientSecret!, fetchImpl: opts.fetchImpl })
      : opts.accessToken!;
  } catch (e) {
    if (e instanceof ShopifyPayloadError) throw invalid(e.message);
    throw e;
  }
}

// ── Webhook entry point ────────────────────────────────────────────────

export interface ShopifyDelivery {
  webhookId: string;
  topic: ShopifyTopic;
  shopDomain: string;
  payload: Record<string, unknown>;
}

export type WebhookOutcome = { outcome: "processed" | "ignored" | "duplicate" | "rejected"; result?: IntakeResult; error?: string };

/**
 * Record + process one verified delivery. Throws only for transient failures
 * (e.g. database down) so the route can return 5xx and Shopify retries;
 * malformed payloads are recorded as failed and acknowledged, since retrying
 * them can never succeed.
 */
export async function processShopifyWebhook(d: ShopifyDelivery, opts: ShopifyIntakeOptions): Promise<WebhookOutcome> {
  const db = getDb();
  const [inserted] = await db
    .insert(s.webhookEvents)
    .values({ source: "shopify", externalId: d.webhookId, topic: d.topic, shopDomain: d.shopDomain, payload: d.payload })
    .onConflictDoNothing()
    .returning();
  let event = inserted;
  if (!event) {
    const [prior] = await db
      .select()
      .from(s.webhookEvents)
      .where(and(eq(s.webhookEvents.source, "shopify"), eq(s.webhookEvents.externalId, d.webhookId)));
    if (prior && prior.status !== "failed") return { outcome: "duplicate" };
    [event] = await db
      .update(s.webhookEvents)
      .set({ attempts: sql`${s.webhookEvents.attempts} + 1`, status: "received", error: null })
      .where(eq(s.webhookEvents.id, prior!.id))
      .returning();
  }

  const finish = (status: "processed" | "ignored" | "failed", values: { result?: IntakeResult; error?: string }) =>
    db
      .update(s.webhookEvents)
      .set({ status, result: (values.result ?? null) as Record<string, unknown> | null, error: values.error ?? null, processedAt: new Date() })
      .where(eq(s.webhookEvents.id, event!.id));

  try {
    const result =
      d.topic.startsWith("subscription_contracts/")
        ? await applySubscriptionContract(normalizeSubscriptionContract(d.payload))
        : d.topic === "fulfillments/create" || d.topic === "fulfillments/update"
        ? await syncShopifyFulfillment(normalizeShopifyFulfillment(d.payload))
        : d.topic === "orders/cancelled"
          ? await cancelShopifyOrder(normalizeShopifyOrder(d.payload))
          : d.topic === "orders/create"
            ? await ingestCreatedShopifyOrder(normalizeShopifyOrder(d.payload), opts)
            : d.topic === "orders/updated"
              ? await updateShopifyOrder(normalizeShopifyOrder(d.payload), opts)
              : await ingestShopifyOrder(normalizeShopifyOrder(d.payload), opts);
    const status = result.status === "ignored" || result.status === "duplicate" ? "ignored" : "processed";
    await finish(status, { result });
    return { outcome: status, result };
  } catch (e) {
    if (e instanceof ShopifyPayloadError) {
      await finish("failed", { error: e.message });
      return { outcome: "rejected", error: e.message };
    }
    await finish("failed", { error: e instanceof Error ? e.message : String(e) }).catch(() => undefined);
    throw e;
  }
}
