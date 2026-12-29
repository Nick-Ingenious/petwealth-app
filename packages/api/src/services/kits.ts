/**
 * Kit services. `changeKitStatus` is the ONLY function in the codebase that
 * updates `kits.status` — it validates the transition, stamps milestones,
 * writes the audit event, and queues the customer email atomically.
 */
import {
  CLOSABLE_STATUSES,
  KIT_CLOSE_REASON_META,
  KIT_STATUS_META,
  KitTransitionError,
  SPECIES_LABEL,
  assertKitTransition,
  canCompleteKit,
  kitCloseOutSchema,
  kitCodeReplaceSchema,
  kitListQuerySchema,
  kitTransitionSchema,
  milestoneFieldFor,
  notificationForStatus,
  parseKitCode,
  receiveKitSchema,
  type KitStatus,
} from "@petwealth/domain";
import { and, count, desc, eq, getDb, ilike, inArray, or, schema as s, sql, type DbOrTx } from "@petwealth/db";
import type { z } from "zod";
import { recordEvent, type AuditActor } from "../audit";
import { actorFields, requirePermission, type StaffContext } from "../context";
import { AppError, conflict, invalid, notFound } from "../errors";
import { likePattern, offsetOf, toPage } from "../pagination";
import { queuePush } from "./push";
import { queueText } from "./texts";

export async function listKits(ctx: StaffContext, input: unknown) {
  requirePermission(ctx, "kits.view");
  const q = kitListQuerySchema.parse(input ?? {});
  const db = getDb();
  const where = and(
    q.status ? eq(s.kits.status, q.status) : undefined,
    q.q
      ? or(
          ilike(s.kits.code, likePattern(q.q)),
          ilike(s.customers.email, likePattern(q.q)),
          ilike(sql`${s.customers.firstName} || ' ' || ${s.customers.lastName}`, likePattern(q.q)),
          ilike(s.pets.name, likePattern(q.q)),
        )
      : undefined,
  );
  const base = db
    .select({
      id: s.kits.id,
      code: s.kits.code,
      species: s.kits.species,
      panel: s.kits.panel,
      status: s.kits.status,
      statusChangedAt: s.kits.statusChangedAt,
      createdAt: s.kits.createdAt,
      activatedAt: s.kits.activatedAt,
      customer: {
        id: s.customers.id,
        email: s.customers.email,
        firstName: s.customers.firstName,
        lastName: s.customers.lastName,
      },
      pet: { id: s.pets.id, name: s.pets.name, species: s.pets.species },
    })
    .from(s.kits)
    .leftJoin(s.customers, eq(s.kits.customerId, s.customers.id))
    .leftJoin(s.pets, eq(s.kits.petId, s.pets.id))
    .where(where);

  const [items, [{ total } = { total: 0 }]] = await Promise.all([
    base.orderBy(desc(s.kits.statusChangedAt)).limit(q.pageSize).offset(offsetOf(q)),
    db
      .select({ total: count() })
      .from(s.kits)
      .leftJoin(s.customers, eq(s.kits.customerId, s.customers.id))
      .leftJoin(s.pets, eq(s.kits.petId, s.pets.id))
      .where(where),
  ]);
  return toPage(
    items.map((k) => ({ ...k, pet: k.pet?.id ? k.pet : null, customer: k.customer?.id ? k.customer : null })),
    total,
    q,
  );
}

export async function getKit(ctx: StaffContext, code: string) {
  requirePermission(ctx, "kits.view");
  const db = getDb();
  const kit = await db.query.kits.findFirst({
    where: eq(s.kits.code, code.toUpperCase()),
    with: {
      customer: true,
      pet: true,
      order: true,
      shipmentLinks: { with: { shipment: true } },
      labResults: { orderBy: desc(s.labResults.reportedAt) },
      replacedBy: { columns: { id: true, code: true, status: true } },
      replaces: { columns: { id: true, code: true, status: true, closeReason: true } },
    },
  });
  if (!kit) throw notFound("Kit");
  const { shipmentLinks, ...rest } = kit;
  const shipments = shipmentLinks
    .map((l) => l.shipment)
    .sort((a, b) => a.direction.localeCompare(b.direction) || b.createdAt.getTime() - a.createdAt.getTime());
  // The kit's own events plus those of the mailers it travelled in.
  const timeline = await db
    .select()
    .from(s.events)
    .where(
      or(
        and(eq(s.events.entityType, "kit"), eq(s.events.entityId, kit.id)),
        shipments.length ? and(eq(s.events.entityType, "shipment"), inArray(s.events.entityId, shipments.map((x) => x.id))) : undefined,
      ),
    )
    .orderBy(desc(s.events.occurredAt));
  return { ...rest, shipments, timeline };
}

type KitRow = typeof s.kits.$inferSelect;

/** Validate + apply a status change inside an existing transaction. */
export async function changeKitStatus(
  tx: DbOrTx,
  kit: KitRow,
  to: KitStatus,
  actor: AuditActor,
  payload: Record<string, unknown> = {},
): Promise<KitRow> {
  try {
    assertKitTransition(kit.status, to);
  } catch (e) {
    if (e instanceof KitTransitionError) throw conflict(e.message);
    throw e;
  }
  const now = new Date();
  const milestone = milestoneFieldFor(to);
  const [updated] = await tx
    .update(s.kits)
    .set({ status: to, statusChangedAt: now, ...(milestone ? { [milestone]: now } : {}) })
    .where(and(eq(s.kits.id, kit.id), eq(s.kits.status, kit.status))) // optimistic guard
    .returning();
  if (!updated) throw conflict("This kit was just updated by someone else. Refresh and try again.");

  await recordEvent(tx, {
    entityType: "kit",
    entityId: kit.id,
    type: "kit.status_changed",
    ...actor,
    payload: { from: kit.status, to, ...payload },
  });

  // Queue the customer email (and a text and an app push, if they get those). The
  // notifications cron sends them a few minutes later, combining kits that changed
  // together (e.g. one mailer) into one email, one text and one push.
  const template = notificationForStatus(to);
  if (template && kit.customerId) {
    await tx.insert(s.notifications).values({ customerId: kit.customerId, kitId: kit.id, channel: "email", template });
    await queueText(tx, { customerId: kit.customerId, kitId: kit.id, template });
    await queuePush(tx, { customerId: kit.customerId, kitId: kit.id, template });
  }
  return updated;
}

async function lockKitByCode(tx: DbOrTx, code: string): Promise<KitRow> {
  const [kit] = await tx.select().from(s.kits).where(eq(s.kits.code, code)).for("update");
  if (!kit) throw new AppError(404, "kit_not_found", `No kit found with ID ${code}. Check the label and try again.`);
  return kit;
}

export async function transitionKit(ctx: StaffContext, input: z.input<typeof kitTransitionSchema>) {
  const { kitCode, to, note } = kitTransitionSchema.parse(input);
  requirePermission(ctx, to === "received_at_lab" ? "kits.receive" : "kits.manage");
  // Closing out needs a reason (and may link a replacement), so it has its own call.
  if (to === "closed") throw new AppError(400, "close_out_required", "Use Close out kit to close a kit, so the reason is recorded.");
  return getDb().transaction(async (tx) => {
    const kit = await lockKitByCode(tx, kitCode);
    // Completed emails the customer that results are ready, so it can't get ahead of the release.
    if (to === "completed" && kit.status === "processing") {
      const results = await tx.select({ status: s.labResults.status }).from(s.labResults).where(eq(s.labResults.kitId, kit.id));
      if (!canCompleteKit(results)) {
        throw new AppError(409, "results_not_released", `${kitCode}'s results haven't been released yet. Release them from the lab run, and the kit moves to Completed.`);
      }
    }
    return changeKitStatus(tx, kit, to, actorFields(ctx), { via: ctx.via, ...(note ? { note } : {}) });
  });
}

/**
 * Staff "Close out kit": ends a kit that can't be completed normally (damaged
 * or lost in transit, or no valid result) without marking it completed or
 * leaving it open. Optionally links the replacement kit sent to the customer.
 *
 * Goes through `changeKitStatus` like every other status change, so the
 * `kit.status_changed` event records who, the reason, the note and the
 * replacement. Unsent emails, texts and pushes about the kit are dropped.
 */
export async function closeOutKit(ctx: StaffContext, input: z.input<typeof kitCloseOutSchema>) {
  requirePermission(ctx, "kits.manage");
  const { kitCode, reason, note, replacementKitCode } = kitCloseOutSchema.parse(input);
  if (replacementKitCode === kitCode) throw new AppError(400, "invalid_replacement", "A kit can't be its own replacement.");
  return getDb().transaction(async (tx) => {
    const kit = await lockKitByCode(tx, kitCode);
    if (!CLOSABLE_STATUSES.includes(kit.status)) {
      throw conflict(
        kit.status === "closed"
          ? `${kitCode} is already closed out.`
          : `${kitCode} is ${KIT_STATUS_META[kit.status].label}, so it can't be closed out.`,
      );
    }
    let replacement: KitRow | null = null;
    if (replacementKitCode) {
      let [found] = await tx.select().from(s.kits).where(eq(s.kits.code, replacementKitCode));
      if (!found) {
        // A kit staff sent from stock we haven't seen yet (older printed kits
        // only reach the database when registered). Add it as shipped to this
        // customer, so it's theirs when they register it.
        const parsed = parseKitCode(replacementKitCode)!; // the schema already checked the format
        [found] = await tx
          .insert(s.kits)
          .values({ code: parsed.code, customerId: kit.customerId, species: parsed.species, panel: parsed.panel, status: "shipped", shippedAt: new Date() })
          .returning();
        await recordEvent(tx, {
          entityType: "kit",
          entityId: found!.id,
          type: "kit.created",
          ...actorFields(ctx),
          payload: { source: "replacement", replacesKitCode: kit.code, via: ctx.via },
        });
      }
      const candidate = found!;
      if (candidate.status === "closed" || candidate.status === "cancelled") {
        throw conflict(`${replacementKitCode} is ${KIT_STATUS_META[candidate.status].label.toLowerCase()}, so it can't be the replacement.`);
      }
      if (kit.customerId && candidate.customerId && candidate.customerId !== kit.customerId) {
        throw conflict(`${replacementKitCode} belongs to a different customer.`);
      }
      replacement = candidate;
    }
    const closed = await changeKitStatus(tx, kit, "closed", actorFields(ctx), {
      via: ctx.via,
      reason,
      reasonLabel: KIT_CLOSE_REASON_META[reason].label,
      ...(note ? { note } : {}),
      ...(replacement ? { replacementKitId: replacement.id, replacementKitCode: replacement.code } : {}),
    });
    const [updated] = await tx
      .update(s.kits)
      .set({ closeReason: reason, closedAt: closed.statusChangedAt, replacedByKitId: replacement?.id ?? null })
      .where(eq(s.kits.id, kit.id))
      .returning();
    if (replacement) {
      // The replacement's own timeline shows where it came from.
      await recordEvent(tx, {
        entityType: "kit",
        entityId: replacement.id,
        type: "kit.replacement_linked",
        ...actorFields(ctx),
        payload: { replacesKitId: kit.id, replacesKitCode: kit.code, reason, reasonLabel: KIT_CLOSE_REASON_META[reason].label, via: ctx.via },
      });
    }
    await tx.delete(s.notifications).where(and(eq(s.notifications.kitId, kit.id), eq(s.notifications.status, "queued")));
    return { ...updated!, replacement: replacement ? { id: replacement.id, code: replacement.code } : null };
  });
}

/** Lab check-in from the Receive Kits scanner. Returns warnings the scanner UI should show. */
export async function receiveKit(ctx: StaffContext, input: z.input<typeof receiveKitSchema>) {
  requirePermission(ctx, "kits.receive");
  const { kitCode } = receiveKitSchema.parse(input);
  return getDb().transaction(async (tx) => {
    const kit = await lockKitByCode(tx, kitCode);
    if (kit.status === "received_at_lab") {
      const when = kit.receivedAt
        ? ` on ${kit.receivedAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" })} ET`
        : "";
      throw conflict(`${kitCode} was already received${when}.`);
    }
    const updated = await changeKitStatus(tx, kit, "received_at_lab", actorFields(ctx), { via: ctx.via });
    const pet = kit.petId ? await tx.query.pets.findFirst({ where: eq(s.pets.id, kit.petId) }) : null;
    const warnings: string[] = [];
    if (!pet) warnings.push("No pet is registered to this kit yet. Contact the customer before processing.");
    if (["shipped", "delivered"].includes(kit.status)) warnings.push("Customer never activated this kit.");
    return { kit: updated, pet: pet ?? null, warnings };
  });
}

/** Statuses a kit can be registered from (see returns.ts); a reset kit goes back to one of them. */
const BEFORE_REGISTRATION: readonly KitStatus[] = ["ordered", "label_created", "shipped", "delivered"];

export interface DeleteKitResult {
  code: string;
  /** "deleted": the kit is gone. "reset": it belongs to an order, so it went back to waiting for a tube. */
  outcome: "deleted" | "reset";
  /** RMA numbers of return mailers deleted because this was their only kit. */
  mailersDeleted: string[];
}

/**
 * Staff "Delete kit": frees the printed kit ID so it can be registered again,
 * e.g. after a test registration. Refused once the lab has reported on the kit.
 *
 * - Return mailers that held only this kit are deleted with their label;
 *   shared mailers and outbound shipments just lose the link.
 * - Unsent emails and texts about the kit are cancelled.
 * - A kit from an order isn't removed (the order still sold it): it goes back
 *   to waiting for a tube, with no ID or pet. This is the one place besides
 *   `changeKitStatus` that writes `kits.status`, because the state machine
 *   never moves backwards; it is logged as `kit.reset`.
 */
export async function deleteKit(ctx: StaffContext, code: string): Promise<DeleteKitResult> {
  requirePermission(ctx, "kits.manage");
  return getDb().transaction(async (tx) => {
    const kit = await lockKitByCode(tx, code);
    const kitCode = kit.code!;
    const [results] = await tx.select({ n: count() }).from(s.labResults).where(eq(s.labResults.kitId, kit.id));
    if (results!.n > 0) throw conflict(`${kitCode} has lab results, so it can't be deleted.`);
    if (kit.status === "closed") throw conflict(`${kitCode} is closed out, so it's kept for the record and can't be deleted.`);

    const links = await tx
      .select({
        shipmentId: s.shipmentKits.shipmentId,
        direction: s.shipments.direction,
        rmaNumber: s.shipments.rmaNumber,
        kitsOnIt: sql<number>`(select count(*)::int from shipment_kits x where x.shipment_id = ${s.shipmentKits.shipmentId})`,
      })
      .from(s.shipmentKits)
      .innerJoin(s.shipments, eq(s.shipments.id, s.shipmentKits.shipmentId))
      .where(eq(s.shipmentKits.kitId, kit.id));
    const soleMailers = links.filter((l) => l.direction === "return" && l.kitsOnIt === 1);
    if (soleMailers.length) await tx.delete(s.shipments).where(inArray(s.shipments.id, soleMailers.map((l) => l.shipmentId)));
    await tx.delete(s.shipmentKits).where(eq(s.shipmentKits.kitId, kit.id));
    await tx.delete(s.notifications).where(and(eq(s.notifications.kitId, kit.id), eq(s.notifications.status, "queued")));

    const mailersDeleted = soleMailers.map((l) => l.rmaNumber).filter((r): r is string => !!r);
    const payload = { code: kitCode, mailersDeleted, via: ctx.via };

    if (kit.orderId) {
      // Back to the status it had before the customer registered it.
      const [activation] = await tx
        .select({ payload: s.events.payload })
        .from(s.events)
        .where(
          and(
            eq(s.events.entityType, "kit"),
            eq(s.events.entityId, kit.id),
            eq(s.events.type, "kit.status_changed"),
            sql`${s.events.payload}->>'to' = 'activated'`,
          ),
        )
        .orderBy(desc(s.events.occurredAt))
        .limit(1);
      const before = activation?.payload.from as KitStatus | undefined;
      const status: KitStatus = before && BEFORE_REGISTRATION.includes(before) ? before : kit.shippedAt ? "shipped" : "ordered";
      await tx
        .update(s.kits)
        .set({ code: null, petId: null, status, statusChangedAt: new Date(), activatedAt: null, receivedAt: null, completedAt: null })
        .where(eq(s.kits.id, kit.id));
      await recordEvent(tx, { entityType: "kit", entityId: kit.id, type: "kit.reset", ...actorFields(ctx), payload: { ...payload, from: kit.status, to: status } });
      return { code: kitCode, outcome: "reset", mailersDeleted };
    }

    await tx.delete(s.kits).where(eq(s.kits.id, kit.id));
    await recordEvent(tx, { entityType: "kit", entityId: kit.id, type: "kit.deleted", ...actorFields(ctx), payload: { ...payload, status: kit.status } });
    return { code: kitCode, outcome: "deleted", mailersDeleted };
  });
}

const describeKit = (k: { species: KitRow["species"]; panel: KitRow["panel"] }) => `${SPECIES_LABEL[k.species].noun.toLowerCase()} ${k.panel} kit`;

/** Postgres unique violation; Drizzle puts the driver's error in `cause`. */
const isDuplicate = (e: unknown) => [e, (e as { cause?: unknown } | null)?.cause].some((x) => (x as { code?: unknown } | null | undefined)?.code === "23505");

/**
 * Staff "Replace kit ID": the kit was registered with the wrong printed ID, so
 * correct the ID and keep everything else (pet, order, status, return mailer
 * and its FedEx code). The customer isn't emailed, and the wrong ID is free for
 * whoever has that tube.
 *
 * Only for the same species and test, because the order sold that kit. Refused
 * once the lab has reported, because those results belong to the tube with the
 * old ID, and when the new ID is already on a kit.
 */
export async function replaceKitCode(ctx: StaffContext, input: z.input<typeof kitCodeReplaceSchema>): Promise<{ code: string }> {
  requirePermission(ctx, "kits.manage");
  const { kitCode, newKitCode, note } = kitCodeReplaceSchema.parse(input);
  if (newKitCode === kitCode) throw invalid(`This kit's ID is already ${kitCode}.`);
  try {
    return await getDb().transaction(async (tx) => {
      const kit = await lockKitByCode(tx, kitCode);
      if (!CLOSABLE_STATUSES.includes(kit.status)) throw conflict(`${kitCode} is ${KIT_STATUS_META[kit.status].label}, so its ID can't be replaced.`);
      if (!kit.petId) throw conflict(`${kitCode} isn't registered to a pet yet.`);
      const parsed = parseKitCode(newKitCode)!; // the schema already checked the format
      if (parsed.species !== kit.species || parsed.panel !== kit.panel) {
        throw invalid(`${newKitCode} is a ${describeKit(parsed)}, but this is a ${describeKit(kit)}. Delete this kit and register ${newKitCode} instead.`);
      }
      const [results] = await tx.select({ n: count() }).from(s.labResults).where(eq(s.labResults.kitId, kit.id));
      if (results!.n > 0) throw conflict(`${kitCode} has lab results, so its ID can't be replaced.`);
      const [taken] = await tx.select({ petId: s.kits.petId, customerId: s.kits.customerId }).from(s.kits).where(eq(s.kits.code, newKitCode));
      if (taken) {
        const own = taken.customerId === kit.customerId;
        throw conflict(
          own && !taken.petId
            ? `${newKitCode} is already on this customer's account, waiting to be registered. Delete this kit and register ${newKitCode} instead.`
            : `${newKitCode} is already registered${own ? " for this customer" : " to another account"}. Check the ID on the tube.`,
        );
      }
      await tx.update(s.kits).set({ code: newKitCode }).where(eq(s.kits.id, kit.id));
      await recordEvent(tx, {
        entityType: "kit",
        entityId: kit.id,
        type: "kit.code_corrected",
        ...actorFields(ctx),
        payload: { from: kitCode, to: newKitCode, status: kit.status, via: ctx.via, ...(note ? { note } : {}) },
      });
      return { code: newKitCode };
    });
  } catch (e) {
    // Someone registered the new ID between the check and the update.
    if (isDuplicate(e)) throw conflict(`${newKitCode} was just registered. Check the ID on the tube.`);
    throw e;
  }
}

/** Most recent lab check-ins, for the Receive Kits page. */
export async function listRecentlyReceived(ctx: StaffContext, limit = 25) {
  requirePermission(ctx, "kits.receive");
  return getDb()
    .select({
      code: s.kits.code,
      species: s.kits.species,
      panel: s.kits.panel,
      status: s.kits.status,
      receivedAt: s.kits.receivedAt,
      petName: s.pets.name,
    })
    .from(s.kits)
    .leftJoin(s.pets, eq(s.kits.petId, s.pets.id))
    .where(sql`${s.kits.receivedAt} is not null`)
    .orderBy(desc(s.kits.receivedAt))
    .limit(limit);
}

export const kitStatusLabel = (status: KitStatus) => KIT_STATUS_META[status].label;
