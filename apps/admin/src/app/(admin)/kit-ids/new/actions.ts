"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { generateKitBatch } from "@petwealth/api";
import { runAction, type ActionResult } from "@/lib/action";

export async function generateKitBatchAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const result = await runAction(
    (staff) =>
      generateKitBatch(staff, {
        species: form.get("species"),
        panel: form.get("panel"),
        quantity: form.get("quantity"),
        lotNumber: form.get("lotNumber"),
        mfgDate: form.get("mfgDate"),
        notes: form.get("notes"),
      }),
    { permission: "kits.generate" },
  );
  if (!result.ok) return result;
  revalidatePath("/kit-ids");
  redirect(`/kit-ids/${result.data.id}?created=1`);
}
