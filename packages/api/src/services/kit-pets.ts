/**
 * Changing which pet a registered kit is for. Results hang off the kit, so moving the kit moves
 * its results too. Staff can do it at any time; customers until the lab has their sample.
 */
import { CUSTOMER_PET_CHANGE_STATUSES, KIT_STATUS_META, kitPetChangeSchema, parseKitCode, type KitStatus } from "@petwealth/domain";
import { and, asc, eq, getDb, inArray, isNotNull, schema as s, type DbOrTx } from "@petwealth/db";
import type { z } from "zod";
import { recordEvent, type AuditActor } from "../audit";
import { actorFields, customerActor, requirePermission, type CustomerContext, type StaffContext } from "../context";
import { conflict, invalid, notFound } from "../errors";

type KitRow = typeof s.kits.$inferSelect;

/** Whether the customer can still change this kit's pet themselves. A lab upload can land before check-in, so results count too. */
export async function customerCanChangePet(db: DbOrTx, kit: { id: string; status: KitStatus }): Promise<boolean> {
  if (!CUSTOMER_PET_CHANGE_STATUSES.includes(kit.status)) return false;
  return (await db.$count(s.labResults, eq(s.labResults.kitId, kit.id))) === 0;
}

/** The customer's pets this kit could be for: same species only. */
export async function petChoicesFor(kit: { customerId: string | null; species: KitRow["species"] }) {
  if (!kit.customerId) return [];
  return getDb()
    .select({ id: s.pets.id, name: s.pets.name, breed: s.pets.breed })
    .from(s.pets)
    .where(and(eq(s.pets.customerId, kit.customerId), eq(s.pets.species, kit.species)))
    .orderBy(asc(s.pets.name), asc(s.pets.createdAt));
}

/** Move a locked kit to another of its customer's pets, inside the caller's transaction. */
async function moveKitToPet(tx: DbOrTx, kit: KitRow, petId: string, actor: AuditActor, extra: Record<string, unknown>) {
  if (!kit.petId || !kit.customerId) throw conflict(`${kit.code} isn't registered to a pet yet.`);
  const [pet] = await tx.select().from(s.pets).where(and(eq(s.pets.id, petId), eq(s.pets.customerId, kit.customerId)));
  if (!pet) throw invalid("Choose one of this customer's pets.");
  if (pet.species !== kit.species) throw invalid(`${kit.code} is a ${kit.species} kit, but ${pet.name} is a ${pet.species}.`);
  if (pet.id === kit.petId) return { code: kit.code!, petName: pet.name, changed: false, summariesToReview: 0 };

  const [previous] = await tx.select({ name: s.pets.name }).from(s.pets).where(eq(s.pets.id, kit.petId));
  await tx.update(s.kits).set({ petId: pet.id }).where(eq(s.kits.id, kit.id));

  // Approved summaries were written about the other pet (name, breed, age), so staff review them again.
  const results = await tx.select({ id: s.labResults.id }).from(s.labResults).where(eq(s.labResults.kitId, kit.id));
  const unapproved = results.length
    ? await tx
        .update(s.aiReports)
        .set({ reviewedAt: null, reviewedById: null })
        .where(and(inArray(s.aiReports.labResultId, results.map((r) => r.id)), isNotNull(s.aiReports.reviewedAt)))
        .returning({ id: s.aiReports.id })
    : [];

  await recordEvent(tx, {
    entityType: "kit",
    entityId: kit.id,
    type: "kit.pet_changed",
    ...actor,
    payload: {
      from: previous?.name ?? null,
      to: pet.name,
      fromPetId: kit.petId,
      toPetId: pet.id,
      status: kit.status,
      ...(unapproved.length ? { summariesUnapproved: unapproved.length } : {}),
      ...extra,
    },
  });
  return { code: kit.code!, petName: pet.name, changed: true, summariesToReview: unapproved.length };
}

/** Staff "Change pet": any registered kit, results included. */
export async function changeKitPet(ctx: StaffContext, input: z.input<typeof kitPetChangeSchema>) {
  requirePermission(ctx, "kits.manage");
  const { kitCode, petId, note } = kitPetChangeSchema.parse(input);
  return getDb().transaction(async (tx) => {
    const [kit] = await tx.select().from(s.kits).where(eq(s.kits.code, kitCode)).for("update");
    if (!kit) throw notFound("Kit");
    if (kit.status === "cancelled") throw conflict(`${kitCode} is ${KIT_STATUS_META.cancelled.label.toLowerCase()}, so its pet can't change.`);
    return moveKitToPet(tx, kit, petId, actorFields(ctx), { via: ctx.via, ...(note ? { note } : {}) });
  });
}

/** Customer "Wrong pet?": their own kit, until the lab has the sample. */
export async function changeMyKitPet(ctx: CustomerContext, rawCode: string, petId: unknown) {
  const parsed = parseKitCode(rawCode);
  if (!parsed) throw notFound("Kit");
  const input = kitPetChangeSchema.parse({ kitCode: parsed.code, petId });
  return getDb().transaction(async (tx) => {
    const [kit] = await tx
      .select()
      .from(s.kits)
      .where(and(eq(s.kits.code, input.kitCode), eq(s.kits.customerId, ctx.customerId)))
      .for("update");
    if (!kit) throw notFound("Kit");
    if (!(await customerCanChangePet(tx, kit))) {
      throw conflict("The pet on this kit can't be changed here anymore. Contact support and we'll fix it for you.");
    }
    return moveKitToPet(tx, kit, input.petId, customerActor(ctx), { via: "customer" });
  });
}
