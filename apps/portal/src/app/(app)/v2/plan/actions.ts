"use server";

import { revalidatePath } from "next/cache";
import { AppError, addMedicine, addPetLog, canSeeAppV2, deletePetLog, giveDose, setBrushed, setPlanItemChecked, stopMedicine, updateMedicine, type CustomerContext, type MedicineInput, type PetLogInput } from "@petwealth/api";
import { runAction, type ActionResult } from "@/lib/action";

/** Same gate as the page: anyone the APP_V2 flag doesn't let in gets "not found". */
async function v2<T>(fn: (ctx: CustomerContext) => Promise<T>): Promise<ActionResult<T>> {
  const result = await runAction(async (ctx) => {
    if (!(await canSeeAppV2(ctx))) throw new AppError(404, "not_found", "Not found.");
    return fn(ctx);
  });
  if (result.ok) {
    revalidatePath("/v2/plan");
    revalidatePath("/v2/plan/log");
    revalidatePath("/v2"); // Home's log card
    revalidatePath("/pets/[id]", "page"); // a shot's paperwork is on the pet's records
  }
  return result;
}

export async function checkPlanItemAction(petId: string, itemKey: string, checked: boolean) {
  return v2((ctx) => setPlanItemChecked(ctx, { petId, itemKey, checked }));
}

/** Log (or take back) today's brush. */
export async function setBrushedAction(petId: string, brushed: boolean) {
  return v2((ctx) => setBrushed(ctx, { petId, brushed }));
}

export async function addPetLogAction(petId: string, input: Omit<PetLogInput, "petId">) {
  return v2((ctx) => addPetLog(ctx, { ...input, petId }));
}

/** Put a medicine on a schedule, change it or stop it. */
export async function addMedicineAction(petId: string, input: MedicineInput) {
  return v2((ctx) => addMedicine(ctx, petId, input));
}

export async function updateMedicineAction(id: string, input: MedicineInput) {
  return v2((ctx) => updateMedicine(ctx, id, input));
}

export async function stopMedicineAction(id: string) {
  return v2((ctx) => stopMedicine(ctx, id));
}

/** Mark a dose as given, which puts it on the log. */
export async function giveDoseAction(id: string, slot: { day: string; time: string }) {
  return v2((ctx) => giveDose(ctx, id, slot));
}

export async function deletePetLogAction(id: string) {
  return v2((ctx) => deletePetLog(ctx, id));
}
