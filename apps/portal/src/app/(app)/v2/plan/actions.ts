"use server";

import { revalidatePath } from "next/cache";
import { AppError, addPetLog, canSeeAppV2, deletePetLog, setBrushed, setPlanItemChecked, type CustomerContext, type PetLogInput } from "@petwealth/api";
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

export async function deletePetLogAction(id: string) {
  return v2((ctx) => deletePetLog(ctx, id));
}
