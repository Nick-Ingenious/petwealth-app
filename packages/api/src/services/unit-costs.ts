/**
 * Unit costs (kit, freight, shipping estimates, lab processing), edited on
 * the admin Costs page and read by the profit report. A change is a new
 * dated entry, so past months keep the cost they had.
 */
import { COSTED_ITEMS, CostBook, UNIT_COST_COMPONENTS, type UnitCostEntry } from "@petwealth/domain";
import { asc, eq, getDb, schema as s } from "@petwealth/db";
import { z } from "zod";
import { recordEvent } from "../audit";
import { actorFields, requirePermission, type StaffContext } from "../context";
import { conflict, notFound } from "../errors";

const ITEMS = COSTED_ITEMS.map((c) => c.item) as [string, ...string[]];

export const unitCostInputSchema = z
  .object({
    item: z.enum(ITEMS),
    component: z.enum(UNIT_COST_COMPONENTS),
    effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-01."),
    /** Dollars as typed, e.g. "14.00". */
    amount: z.coerce.number().min(0, "A cost can't be negative.").max(10_000, "That looks too high for one kit."),
  })
  .refine((v) => COSTED_ITEMS.find((c) => c.item === v.item)!.components.includes(v.component), { message: "That cost doesn't apply to this item.", path: ["component"] });

/** Every unit cost on file, oldest first. */
export async function loadUnitCosts(): Promise<(UnitCostEntry & { id: string; createdAt: Date })[]> {
  return getDb()
    .select({ id: s.unitCosts.id, item: s.unitCosts.item, component: s.unitCosts.component, effectiveFrom: s.unitCosts.effectiveFrom, cents: s.unitCosts.cents, createdAt: s.unitCosts.createdAt })
    .from(s.unitCosts)
    .orderBy(asc(s.unitCosts.item), asc(s.unitCosts.component), asc(s.unitCosts.effectiveFrom));
}

export async function loadCostBook(): Promise<CostBook> {
  return new CostBook(await loadUnitCosts());
}

export async function listUnitCosts(ctx: StaffContext) {
  requirePermission(ctx, "acquisition.view");
  return loadUnitCosts();
}

export async function addUnitCost(ctx: StaffContext, input: unknown) {
  requirePermission(ctx, "acquisition.manage");
  const v = unitCostInputSchema.parse(input);
  const cents = Math.round(v.amount * 100);
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .insert(s.unitCosts)
      .values({ item: v.item, component: v.component, effectiveFrom: v.effectiveFrom, cents, createdByStaffId: ctx.staffId })
      .onConflictDoNothing()
      .returning();
    if (!row) throw conflict("There's already a cost for that from the same date. Delete it first to change it.");
    await recordEvent(tx, {
      entityType: "unit_cost",
      entityId: row.id,
      type: "unit_cost.added",
      ...actorFields(ctx),
      payload: { item: v.item, component: v.component, effectiveFrom: v.effectiveFrom, cents },
    });
    return row;
  });
}

export async function deleteUnitCost(ctx: StaffContext, id: string) {
  requirePermission(ctx, "acquisition.manage");
  await getDb().transaction(async (tx) => {
    const [row] = await tx.delete(s.unitCosts).where(eq(s.unitCosts.id, id)).returning();
    if (!row) throw notFound("Cost");
    await recordEvent(tx, {
      entityType: "unit_cost",
      entityId: id,
      type: "unit_cost.deleted",
      ...actorFields(ctx),
      payload: { item: row.item, component: row.component, effectiveFrom: row.effectiveFrom, cents: row.cents },
    });
  });
}
