"use server";

import { revalidatePath } from "next/cache";
import { addUnitCost, deleteUnitCost, updateUnitCost } from "@petwealth/api";
import { runAction, type ActionResult } from "@/lib/action";

export async function addUnitCostAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const result = await runAction(
    (staff) =>
      addUnitCost(staff, {
        item: form.get("item"),
        component: form.get("component"),
        effectiveFrom: form.get("effectiveFrom"),
        amount: String(form.get("amount") ?? "").replace(/[$,\s]/g, ""),
      }),
    { permission: "acquisition.manage" },
  );
  if (!result.ok) return result;
  revalidatePath("/costs");
  revalidatePath("/reports");
  return { ok: true, data: undefined, message: "Saved. The profit report uses it for orders from that date." };
}

export async function deleteUnitCostAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const result = await runAction((staff) => deleteUnitCost(staff, String(form.get("id"))), { permission: "acquisition.manage" });
  if (!result.ok) return result;
  revalidatePath("/costs");
  revalidatePath("/reports");
  return { ok: true, data: undefined, message: "Deleted." };
}

export async function updateUnitCostAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const result = await runAction(
    (staff) =>
      updateUnitCost(staff, String(form.get("id")), {
        effectiveFrom: form.get("effectiveFrom"),
        amount: String(form.get("amount") ?? "").replace(/[$,\s]/g, ""),
      }),
    { permission: "acquisition.manage" },
  );
  if (!result.ok) return result;
  revalidatePath("/costs");
  revalidatePath("/reports");
  return { ok: true, data: undefined, message: "Saved." };
}
