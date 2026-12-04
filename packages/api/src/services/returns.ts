/**
 * Kit registration and return shipping.
 *
 *   customer scans tubes + picks pets ──► registerKits
 *        │  (one DB transaction)            kits: → activated → assigned, linked to pet
 *        │                                  shipment: return mailer, status "pending", RMA number
 *        ▼
 *   createReturnLabel ──► carrier (FedEx / test) ──► QR code or label stored, status "label_created"
 *        │ on carrier failure: status "failed" + error; registration is kept; staff retry
 *        ▼
 *   refreshTracking (cron) ──► picked up → kits "in_transit"; delivered → awaiting lab scan
 *
 * Everything registered together ships in ONE mailer with ONE code (≤ 10 tubes).
 */
import {
  formatRma,
  kitRegistrationSchema,
  parseKitCode,
  SPECIES_LABEL,
  type KitStatus,
} from "@petwealth/domain";
import { and, asc, count, desc, eq, getDb, ilike, inArray, isNull, lt, or, schema as s, sql, type DbOrTx } from "@petwealth/db";
import { z } from "zod";
import { likePattern, offsetOf, toPage } from "../pagination";
import { getCarrier, CarrierError, RmaInUseError, type Carrier, type CreatedShipment, type TrackingUpdate } from "@petwealth/integrations/carrier";
import type { EmailSender } from "@petwealth/integrations/email";
import { recordEvent, type AuditActor } from "../audit";
import { importedShipmentsActive, labAddress, printableLabelsEnabled } from "../config";
import { actorFields, customerActor, requirePermission, type CustomerContext, type StaffContext } from "../context";
import { conflict, invalid, notFound } from "../errors";
import { changeKitStatus } from "./kits";
import { deliverQueuedEmails } from "./notifications";

/** Overrides for tests and staff tools; production uses the configured FedEx and Resend. */
export type ReturnOptions = { carrier?: Carrier; email?: EmailSender };

/** Kit statuses in which a tube can still be registered by a customer. */
const REGISTRABLE: readonly KitStatus[] = ["ordered", "label_created", "shipped", "delivered"];

/**
 * Can this customer register this existing kit? Also true for a kit the old app
 * activated without choosing a pet (the import kept that state), so its owner can finish.
 */
export function canRegisterKit(kit: { status: KitStatus; petId: string | null; customerId: string | null }, customerId: string) {
  if (kit.customerId && kit.customerId !== customerId) return false;
  return REGISTRABLE.includes(kit.status) || (kit.status === "activated" && !kit.petId && kit.customerId === customerId);
}

const carrierActor = (c: Pick<Carrier, "name">): AuditActor => ({
  actorType: "integration",
  actorId: c.name,
  actorLabel: c.name === "fedex" ? "FedEx" : "Test carrier",
});

// ── Registration ───────────────────────────────────────────────────────

export interface RegistrationResult {
  shipmentId: string;
  rmaNumber: string;
  kits: { code: string; petName: string }[];
  label: { status: "label_created" | "failed"; error?: string };
}

/**
 * Link scanned kits to the customer's pets and open one return mailer for them.
 * Core logic shared by the customer portal (customer actor) and admin (staff actor).
 */
export async function registerKitsForCustomer(
  customerId: string,
  input: unknown,
  actor: AuditActor,
  opts: ReturnOptions = {},
): Promise<RegistrationResult> {
  const { kits: requested, address: newAddress } = kitRegistrationSchema.parse(input);

  const created = await getDb().transaction(async (tx) => {
    const customer = await tx.query.customers.findFirst({
      where: eq(s.customers.id, customerId),
      with: { addresses: { orderBy: [desc(s.addresses.isDefault), desc(s.addresses.createdAt)] } },
    });
    if (!customer) throw notFound("Customer");
    if (!customer.addresses.length) {
      if (!newAddress) throw invalid("Add a shipping address before registering kits. FedEx needs it for the return label.");
      const [saved] = await tx.insert(s.addresses).values({ customerId, ...newAddress, isDefault: true }).returning();
      customer.addresses.push(saved!);
      await recordEvent(tx, { entityType: "customer", entityId: customerId, type: "customer.profile_updated", ...actor, payload: { addressChanged: true, via: "registration" } });
    }

    const petIds = [...new Set(requested.map((r) => r.petId))];
    const pets = await tx.select().from(s.pets).where(and(inArray(s.pets.id, petIds), eq(s.pets.customerId, customerId)));
    const petById = new Map(pets.map((p) => [p.id, p]));

    const linked: { kitId: string; code: string; petName: string; orderId: string | null }[] = [];
    for (const r of requested) {
      const parsed = parseKitCode(r.kitCode)!; // schema already validated the format
      const pet = petById.get(r.petId);
      if (!pet) throw invalid(`Choose one of this customer's pets for ${r.kitCode}.`);
      if (pet.species !== parsed.species) {
        throw invalid(`${r.kitCode} is a ${SPECIES_LABEL[parsed.species].noun.toLowerCase()} kit, but ${pet.name} is a ${SPECIES_LABEL[pet.species].noun.toLowerCase()}.`);
      }

      let [kit] = await tx.select().from(s.kits).where(eq(s.kits.code, parsed.code)).for("update");
      if (kit) {
        if (kit.customerId && kit.customerId !== customerId) throw conflict(`${parsed.code} is already registered to another account. Contact support if this is your kit.`);
        if (!canRegisterKit(kit, customerId)) throw conflict(`${parsed.code} is already registered${kit.petId ? "" : " and in progress"}.`);
      } else {
        // Match the tube to one of the customer's ordered kits of the same type…
        [kit] = await tx
          .select()
          .from(s.kits)
          .where(
            and(
              eq(s.kits.customerId, customerId),
              isNull(s.kits.code),
              eq(s.kits.species, parsed.species),
              eq(s.kits.panel, parsed.panel),
              inArray(s.kits.status, [...REGISTRABLE]),
            ),
          )
          .orderBy(asc(s.kits.createdAt))
          .limit(1)
          .for("update", { skipLocked: true });
        if (kit) {
          [kit] = await tx.update(s.kits).set({ code: parsed.code }).where(eq(s.kits.id, kit.id)).returning();
        } else {
          // …or accept a kit we didn't sell through Shopify (vet, wholesale, gift).
          [kit] = await tx
            .insert(s.kits)
            .values({ code: parsed.code, customerId, species: parsed.species, panel: parsed.panel, status: "ordered" })
            .returning();
          await recordEvent(tx, { entityType: "kit", entityId: kit!.id, type: "kit.created", ...actor, payload: { source: "registration" } });
        }
      }

      [kit] = await tx.update(s.kits).set({ customerId, petId: pet.id }).where(eq(s.kits.id, kit!.id)).returning();
      if (kit!.status !== "activated") kit = await changeKitStatus(tx, kit!, "activated", actor, { via: "registration" });
      kit = await changeKitStatus(tx, kit!, "assigned", actor, { petName: pet.name });
      linked.push({ kitId: kit.id, code: parsed.code, petName: pet.name, orderId: kit.orderId });
    }

    const orderIds = [...new Set(linked.map((l) => l.orderId))];
    const [shipment] = await tx
      .insert(s.shipments)
      .values({ direction: "return", status: "pending", customerId, orderId: orderIds.length === 1 ? orderIds[0] : null })
      .returning();
    const rmaNumber = formatRma(shipment!.number!);
    await tx.update(s.shipments).set({ rmaNumber }).where(eq(s.shipments.id, shipment!.id));
    await tx.insert(s.shipmentKits).values(linked.map((l) => ({ shipmentId: shipment!.id, kitId: l.kitId })));
    await recordEvent(tx, {
      entityType: "shipment",
      entityId: shipment!.id,
      type: "shipment.created",
      ...actor,
      payload: { rmaNumber, direction: "return", kits: linked.map((l) => l.code) },
    });
    return { shipmentId: shipment!.id, rmaNumber, kits: linked.map(({ code, petName }) => ({ code, petName })) };
  });

  const label = await createReturnLabel(created.shipmentId, opts.carrier, opts.email);
  return { ...created, label };
}

/** Staff registering kits on a customer's behalf (phone support, testing). */
export async function registerKitsAsStaff(ctx: StaffContext, customerId: string, input: unknown, opts: ReturnOptions = {}) {
  requirePermission(ctx, "kits.manage");
  return registerKitsForCustomer(customerId, input, actorFields(ctx), opts);
}

// ── Labels ─────────────────────────────────────────────────────────────

/**
 * Ask the carrier for the return label/QR. Never throws for carrier problems:
 * the shipment is marked "failed" with the reason so staff can retry, and the
 * customer's registration stands.
 */
export async function createReturnLabel(
  shipmentId: string,
  carrierOverride?: Carrier,
  emailOverride?: EmailSender,
): Promise<{ status: "label_created" | "failed"; error?: string }> {
  let notificationId: string;
  const db = getDb();
  const shipment = await db.query.shipments.findFirst({
    where: eq(s.shipments.id, shipmentId),
    with: { kits: true, customer: { with: { addresses: { orderBy: [desc(s.addresses.isDefault), desc(s.addresses.createdAt)] } } } },
  });
  if (!shipment) throw notFound("Shipment");
  if (shipment.status !== "pending" && shipment.status !== "failed") throw conflict("This mailer already has a label.");
  const customer = shipment.customer;
  const address = customer?.addresses[0];
  if (!customer || !address) throw invalid("The customer has no shipping address.");

  let carrier: Carrier;
  try {
    carrier = carrierOverride ?? getCarrier();
  } catch (e) {
    return markLabelFailed(shipmentId, e instanceof Error ? e.message : String(e), { actorType: "system", actorId: null, actorLabel: "System" });
  }

  try {
    let rmaNumber = shipment.rmaNumber!;
    const request = () => carrier.createReturnShipment({
      rmaNumber,
      from: {
        name: [customer.firstName, customer.lastName].filter(Boolean).join(" ") || customer.email,
        phone: customer.phone ?? "",
        line1: address.line1,
        line2: address.line2,
        city: address.city,
        region: address.region,
        postalCode: address.postalCode,
        country: address.country,
      },
      to: labAddress(),
      customerEmail: customer.email,
      kitCount: shipment.kits.length,
      weightLbs: 1,
    });
    // The old system shares the FedEx Returns account and numbers its RMAs the
    // same way, so a number can already be taken. Take the next one and retry.
    let result;
    for (let attempt = 1; ; attempt++) {
      try {
        result = await request();
        break;
      } catch (e) {
        if (!(e instanceof RmaInUseError) || attempt >= MAX_RMA_ATTEMPTS) throw e;
        rmaNumber = await renumberShipment(shipmentId, e.rmaNumber, carrierActor(carrier));
      }
    }
    notificationId = await db.transaction(async (tx) => {
      await tx
        .update(s.shipments)
        .set({ carrier: carrier.name, trackingNumber: result.trackingNumber, labelFormat: result.label.format, status: "label_created", error: null, ...labelCost(result) })
        .where(eq(s.shipments.id, shipmentId));
      await tx
        .insert(s.shipmentLabels)
        .values({ shipmentId, mimeType: result.label.mimeType, contentBase64: result.label.contentBase64 })
        .onConflictDoUpdate({ target: s.shipmentLabels.shipmentId, set: { mimeType: result.label.mimeType, contentBase64: result.label.contentBase64 } });
      await recordEvent(tx, {
        entityType: "shipment",
        entityId: shipmentId,
        type: "shipment.label_created",
        ...carrierActor(carrier),
        payload: { trackingNumber: result.trackingNumber, format: result.label.format, carrierReference: result.carrierReference ?? null },
      });
      // "Your FedEx code is ready" email. kitId ties it to this mailer.
      const [notification] = await tx
        .insert(s.notifications)
        .values({ customerId: customer.id, kitId: shipment.kits[0]?.kitId ?? null, channel: "email", template: "return_label_ready", status: "queued" })
        .returning({ id: s.notifications.id });
      return notification!.id;
    });
  } catch (e) {
    const message = e instanceof CarrierError ? e.message : `Unexpected error creating label: ${e instanceof Error ? e.message : String(e)}`;
    if (!(e instanceof CarrierError)) console.error("[returns] label creation failed", e);
    return markLabelFailed(shipmentId, message, carrierActor(carrier));
  }

  // Send it now. Email trouble never undoes the label: the row stays queued
  // (or is marked failed with the reason) and the cron retries what it can.
  try {
    await deliverQueuedEmails({ ids: [notificationId], sender: emailOverride });
  } catch (e) {
    console.error("[returns] could not send the FedEx code email", e);
  }
  return { status: "label_created" };
}

/**
 * Customer: swap the counter QR code for a printable PDF label, for drop-off
 * points that can't scan QR codes. The printed label is a new FedEx shipment,
 * so the mailer takes its tracking number from here on. Only before it ships.
 */
export async function switchMyMailerToPrintedLabel(ctx: CustomerContext, shipmentId: string, opts: ReturnOptions = {}) {
  const db = getDb();
  const shipment = await db.query.shipments.findFirst({
    where: and(eq(s.shipments.id, shipmentId), eq(s.shipments.customerId, ctx.customerId)),
    with: { kits: { with: { kit: { columns: { code: true } } } }, customer: { with: { addresses: { orderBy: [desc(s.addresses.isDefault), desc(s.addresses.createdAt)] } } } },
  });
  if (!shipment) throw notFound("Mailer");
  if (!printableLabelsEnabled()) throw conflict("Printable labels aren't available yet. Show your QR code at a staffed FedEx location.");
  if (shipment.status !== "label_created") throw conflict("This mailer is already on its way, so its label can't change.");
  if (shipment.labelFormat === "pdf") return { status: "label_created" as const };
  const customer = shipment.customer!;
  const address = customer.addresses[0];
  if (!address) throw invalid("Add a shipping address first. FedEx prints it on the label.");

  const carrier = opts.carrier ?? getCarrier();
  let result;
  try {
    const to = labAddress();
    result = await carrier.createPrintedReturnShipment({
      rmaNumber: shipment.rmaNumber!,
      from: {
        name: [customer.firstName, customer.lastName].filter(Boolean).join(" ") || customer.email,
        phone: customer.phone ?? "",
        line1: address.line1,
        line2: address.line2,
        city: address.city,
        region: address.region,
        postalCode: address.postalCode,
        country: address.country,
      },
      to,
      customerEmail: customer.email,
      kitCount: shipment.kits.length,
      weightLbs: 1,
      reference: shipment.kits.map((k) => k.kit.code).filter(Boolean).join(" "),
    });
  } catch (e) {
    console.error("[returns] printable label failed", e);
    throw invalid(`We couldn't create a printable label. Email ${SUPPORT_EMAIL} with your kit ID and we'll send one.`);
  }
  await db.transaction(async (tx) => {
    await tx.update(s.shipments).set({ trackingNumber: result.trackingNumber, labelFormat: "pdf", ...labelCost(result) }).where(eq(s.shipments.id, shipmentId));
    await tx
      .insert(s.shipmentLabels)
      .values({ shipmentId, mimeType: result.label.mimeType, contentBase64: result.label.contentBase64 })
      .onConflictDoUpdate({ target: s.shipmentLabels.shipmentId, set: { mimeType: result.label.mimeType, contentBase64: result.label.contentBase64 } });
    await recordEvent(tx, {
      entityType: "shipment",
      entityId: shipmentId,
      type: "shipment.switched_to_printed_label",
      ...customerActor(ctx),
      payload: { previousTrackingNumber: shipment.trackingNumber, trackingNumber: result.trackingNumber },
    });
  });
  return { status: "label_created" as const };
}

const SUPPORT_EMAIL = "support@petwealth.com";

/**
 * Cost columns for a new label: its price when FedEx gave one, otherwise
 * cleared so the pricing job quotes it once it ships (a switched label is a
 * new FedEx shipment, so the old price no longer applies).
 */
function labelCost(result: CreatedShipment) {
  return result.chargeCents != null
    ? { costCents: result.chargeCents, costSource: "fedex_label", costDetail: null, costCheckedAt: new Date(), costError: null }
    : { costCents: null, costSource: null, costDetail: null, costCheckedAt: null, costError: null };
}

const MAX_RMA_ATTEMPTS = 3;

/** Give a mailer the next shipment number (and RMA) after its RMA turned out to be taken in FedEx. */
async function renumberShipment(shipmentId: string, previous: string, actor: AuditActor): Promise<string> {
  return getDb().transaction(async (tx) => {
    // An identity column only takes DEFAULT (the next value), which Drizzle's .set() can't express.
    const rows = await tx.execute<{ number: number }>(sql`UPDATE shipments SET number = DEFAULT WHERE id = ${shipmentId} RETURNING number`);
    const rmaNumber = formatRma(Number([...rows][0]!.number));
    await tx.update(s.shipments).set({ rmaNumber }).where(eq(s.shipments.id, shipmentId));
    await recordEvent(tx, { entityType: "shipment", entityId: shipmentId, type: "shipment.rma_reassigned", ...actor, payload: { from: previous, to: rmaNumber } });
    return rmaNumber;
  });
}

async function markLabelFailed(shipmentId: string, error: string, actor: AuditActor) {
  await getDb().transaction(async (tx) => {
    await tx.update(s.shipments).set({ status: "failed", error }).where(eq(s.shipments.id, shipmentId));
    await recordEvent(tx, { entityType: "shipment", entityId: shipmentId, type: "shipment.label_failed", ...actor, payload: { error } });
  });
  return { status: "failed" as const, error };
}

export async function retryReturnLabel(ctx: StaffContext, shipmentId: string, opts: ReturnOptions = {}) {
  requirePermission(ctx, "kits.manage");
  return createReturnLabel(shipmentId, opts.carrier, opts.email);
}

/** The stored QR/label image, for staff (customers get their own scoped route in the portal). */
export async function getShipmentLabel(ctx: StaffContext, shipmentId: string) {
  requirePermission(ctx, "kits.view");
  const label = await getDb().query.shipmentLabels.findFirst({ where: eq(s.shipmentLabels.shipmentId, shipmentId) });
  if (!label) throw notFound("Label");
  return { mimeType: label.mimeType, content: Buffer.from(label.contentBase64, "base64") };
}

// ── Tracking ───────────────────────────────────────────────────────────

const TRACK_EVERY_MS = 25 * 60_000;

export interface TrackingRunResult {
  checked: number;
  updated: number;
  kitsMoved: number;
  errors: string[];
}

/**
 * Poll the carrier for open shipments and move kits along. Run by the cron
 * every 30 minutes; safe to run more often (each shipment is polled at most
 * every 25 minutes) and idempotent.
 */
export async function refreshTracking(opts: { carrier?: Carrier; limit?: number; now?: Date } = {}): Promise<TrackingRunResult> {
  const carrier = opts.carrier ?? getCarrier();
  const now = opts.now ?? new Date();
  const db = getDb();
  const due = await db
    .select()
    .from(s.shipments)
    .where(
      and(
        inArray(s.shipments.status, ["label_created", "in_transit"]),
        eq(s.shipments.carrier, carrier.name),
        // Shipments imported from the old app stay the old app's job until switchover.
        importedShipmentsActive() ? undefined : isNull(s.shipments.legacyId),
        sql`${s.shipments.trackingNumber} is not null`,
        or(isNull(s.shipments.lastTrackedAt), lt(s.shipments.lastTrackedAt, new Date(now.getTime() - TRACK_EVERY_MS))),
        // Stop tracking a mailer once every kit in it is closed out (e.g. lost in transit).
        sql`not (exists (select 1 from shipment_kits sk join kits k on k.id = sk.kit_id where sk.shipment_id = ${s.shipments.id} and k.status = 'closed')
          and not exists (select 1 from shipment_kits sk join kits k on k.id = sk.kit_id where sk.shipment_id = ${s.shipments.id} and k.status <> 'closed'))`,
      ),
    )
    .orderBy(sql`${s.shipments.lastTrackedAt} asc nulls first`)
    .limit(opts.limit ?? 100);

  const result: TrackingRunResult = { checked: due.length, updated: 0, kitsMoved: 0, errors: [] };
  if (!due.length) return result;

  let updates: TrackingUpdate[];
  try {
    updates = await carrier.track(due.map((d) => d.trackingNumber!));
  } catch (e) {
    result.errors.push(e instanceof Error ? e.message : String(e));
    return result;
  }
  const byNumber = new Map(updates.map((u) => [u.trackingNumber, u]));

  for (const shipment of due) {
    const u = byNumber.get(shipment.trackingNumber!);
    try {
      const moved = await applyTrackingUpdate(shipment, u, carrierActor(carrier), now);
      if (moved.changed) result.updated++;
      result.kitsMoved += moved.kitsMoved;
    } catch (e) {
      result.errors.push(`${shipment.trackingNumber}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return result;
}

type ShipmentRow = typeof s.shipments.$inferSelect;

async function applyTrackingUpdate(shipment: ShipmentRow, u: TrackingUpdate | undefined, actor: AuditActor, now: Date) {
  return getDb().transaction(async (tx) => {
    const base = { lastTrackedAt: now };
    if (!u || u.status === "unknown" || u.status === "label_created") {
      await tx.update(s.shipments).set({ ...base, statusDetail: u?.description ?? shipment.statusDetail }).where(eq(s.shipments.id, shipment.id));
      return { changed: false, kitsMoved: 0 };
    }
    const next = u.status === "delivered" ? "delivered" : u.status === "exception" ? "exception" : "in_transit";
    const changed = next !== shipment.status;
    await tx
      .update(s.shipments)
      .set({
        ...base,
        status: next,
        statusDetail: u.description,
        pickedUpAt: u.pickedUpAt ?? shipment.pickedUpAt,
        deliveredAt: u.deliveredAt ?? shipment.deliveredAt,
        lastCarrierEventAt: u.occurredAt ?? shipment.lastCarrierEventAt,
      })
      .where(eq(s.shipments.id, shipment.id));
    if (!changed) return { changed: false, kitsMoved: 0 };

    await recordEvent(tx, {
      entityType: "shipment",
      entityId: shipment.id,
      type: `shipment.${next}`,
      ...actor,
      payload: { trackingNumber: shipment.trackingNumber, detail: u.description },
    });
    const kitsMoved = await moveKitsForShipment(tx, shipment, next, actor);
    return { changed: true, kitsMoved };
  });
}

/** Which kit status a shipment milestone implies, by direction. */
const KIT_TARGET: Record<"outbound" | "return", Partial<Record<"in_transit" | "delivered", { to: KitStatus; from: KitStatus[] }>>> = {
  return: { in_transit: { to: "in_transit", from: ["assigned", "sample_collected"] } },
  outbound: {
    in_transit: { to: "shipped", from: ["ordered", "label_created"] },
    delivered: { to: "delivered", from: ["shipped"] },
  },
};

async function moveKitsForShipment(tx: DbOrTx, shipment: ShipmentRow, next: string, actor: AuditActor) {
  const kitIds = (await tx.select({ kitId: s.shipmentKits.kitId }).from(s.shipmentKits).where(eq(s.shipmentKits.shipmentId, shipment.id))).map((r) => r.kitId);
  if (!kitIds.length) return 0;
  const kits = await tx.select().from(s.kits).where(inArray(s.kits.id, kitIds)).for("update");
  // A return delivered before we saw it picked up still means the kits travelled.
  const milestone = shipment.direction === "return" && next === "delivered" ? "in_transit" : next;
  const target = KIT_TARGET[shipment.direction][milestone as "in_transit" | "delivered"];
  let moved = 0;
  for (const kit of kits) {
    // A closed-out kit is final: FedEx news about its mailer no longer moves it or flags it.
    if (kit.status === "closed") continue;
    if (target && target.from.includes(kit.status)) {
      await changeKitStatus(tx, kit, target.to, actor, { trackingNumber: shipment.trackingNumber, rmaNumber: shipment.rmaNumber });
      moved++;
    }
    if (next === "exception") {
      await recordEvent(tx, { entityType: "kit", entityId: kit.id, type: "kit.shipping_exception", ...actor, payload: { trackingNumber: shipment.trackingNumber } });
    }
  }
  return moved;
}

// ── Queries ────────────────────────────────────────────────────────────

/** Return mailers for a customer, newest first (admin customer page). */
export async function listCustomerShipments(ctx: StaffContext, customerId: string) {
  requirePermission(ctx, "kits.view");
  return getDb().query.shipments.findMany({
    where: eq(s.shipments.customerId, customerId),
    orderBy: desc(s.shipments.createdAt),
    with: { kits: { with: { kit: { columns: { id: true, code: true, species: true, panel: true, status: true }, with: { pet: { columns: { name: true } } } } } } },
    limit: 50,
  });
}

/** Shipments that need a human: failed labels and carrier exceptions. */
export async function listShipmentProblems(ctx: StaffContext) {
  requirePermission(ctx, "kits.view");
  return getDb().query.shipments.findMany({
    where: inArray(s.shipments.status, ["failed", "exception"]),
    orderBy: desc(s.shipments.updatedAt),
    with: { customer: { columns: { id: true, email: true, firstName: true, lastName: true } } },
    limit: 50,
  });
}


const RETURN_STATUSES = ["pending", "failed", "label_created", "in_transit", "delivered", "exception", "voided"] as const;
const returnListSchema = z.object({
  q: z.string().trim().max(200).optional().transform((v) => v || undefined),
  status: z.enum(RETURN_STATUSES).optional().or(z.literal("").transform(() => undefined)),
  page: z.coerce.number().int().min(1).catch(1).default(1),
  pageSize: z.coerce.number().int().catch(25).default(25).transform((n) => ([25, 50, 100].includes(n) ? n : 25)),
});

/**
 * FedEx Returns page: every return mailer (one RMA, up to 10 kits), newest
 * first, searchable by RMA, tracking number, kit code or customer.
 */
export async function listReturnShipments(ctx: StaffContext, input: unknown) {
  requirePermission(ctx, "kits.view");
  const q = returnListSchema.parse(input ?? {});
  const db = getDb();
  const kitCodes = sql<string[]>`coalesce((select array_agg(k.code order by k.code) from shipment_kits sk join kits k on k.id = sk.kit_id where sk.shipment_id = ${s.shipments.id}), '{}')`;
  const failedAttempts = sql<number>`(select count(*) from events e where e.entity_type = 'shipment' and e.entity_id = ${s.shipments.id} and e.type = 'shipment.label_failed')`.mapWith(Number);
  const like = q.q ? likePattern(q.q) : null;
  const where = and(
    eq(s.shipments.direction, "return"),
    q.status ? eq(s.shipments.status, q.status) : undefined,
    like
      ? or(
          ilike(s.shipments.rmaNumber, like),
          ilike(s.shipments.trackingNumber, like),
          ilike(s.customers.email, like),
          sql`concat_ws(' ', ${s.customers.firstName}, ${s.customers.lastName}) ilike ${like}`,
          sql`exists (select 1 from shipment_kits sk join kits k on k.id = sk.kit_id where sk.shipment_id = ${s.shipments.id} and k.code ilike ${like})`,
        )
      : undefined,
  );
  const [items, [{ total } = { total: 0 }]] = await Promise.all([
    db
      .select({
        id: s.shipments.id,
        number: s.shipments.number,
        rmaNumber: s.shipments.rmaNumber,
        carrier: s.shipments.carrier,
        trackingNumber: s.shipments.trackingNumber,
        trackingUrl: s.shipments.trackingUrl,
        labelFormat: s.shipments.labelFormat,
        status: s.shipments.status,
        statusDetail: s.shipments.statusDetail,
        error: s.shipments.error,
        createdAt: s.shipments.createdAt,
        lastTrackedAt: s.shipments.lastTrackedAt,
        customerId: s.customers.id,
        customerName: sql<string | null>`nullif(trim(concat_ws(' ', ${s.customers.firstName}, ${s.customers.lastName})), '')`,
        customerEmail: s.customers.email,
        kitCodes,
        failedAttempts,
      })
      .from(s.shipments)
      .leftJoin(s.customers, eq(s.shipments.customerId, s.customers.id))
      .where(where)
      .orderBy(desc(s.shipments.createdAt))
      .limit(q.pageSize)
      .offset(offsetOf(q)),
    db.select({ total: count() }).from(s.shipments).leftJoin(s.customers, eq(s.shipments.customerId, s.customers.id)).where(where),
  ]);
  return toPage(items, total, q);
}

/** Staff "refresh tracking" for one return mailer: polls the carrier now instead of waiting for the cron. */
export async function refreshReturnTracking(ctx: StaffContext, shipmentId: string, opts: { carrier?: Carrier } = {}) {
  requirePermission(ctx, "kits.manage");
  const [shipment] = await getDb().select().from(s.shipments).where(eq(s.shipments.id, shipmentId));
  if (!shipment) throw notFound("Return mailer");
  if (!shipment.trackingNumber) throw conflict("This mailer has no tracking number yet.");
  const carrier = opts.carrier ?? getCarrier();
  const [u] = await carrier.track([shipment.trackingNumber]);
  return applyTrackingUpdate(shipment, u, actorFields(ctx), new Date());
}
