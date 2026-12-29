"use server";

import { revalidatePath } from "next/cache";
import { changeKitPet, closeOutKit, deleteKit, replaceKitCode, transitionKit, type DeleteKitResult } from "@petwealth/api";
import { runAction, type ActionResult } from "@/lib/action";

/** Staff-initiated status change from the kit detail page. */
export async function changeKitStatusAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const result = await runAction((staff) =>
    transitionKit(staff, {
      kitCode: String(form.get("kitCode") ?? ""),
      to: String(form.get("to") ?? "") as never,
      note: String(form.get("note") ?? "") || undefined,
    }),
  );
  if (!result.ok) return result;
  revalidatePath("/", "layout");
  return { ok: true, data: undefined, message: "Status updated." };
}

/** Staff "Change pet": the kit and its results move to another of the customer's pets (see changeKitPet). */
export async function changeKitPetAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const result = await runAction((staff) =>
    changeKitPet(staff, {
      kitCode: String(form.get("kitCode") ?? ""),
      petId: String(form.get("petId") ?? ""),
      note: String(form.get("note") ?? "") || undefined,
    }),
  );
  if (!result.ok) return result;
  revalidatePath("/", "layout");
  const review = result.data.summariesToReview ? " Its result summary needs review again before the customer sees it." : "";
  return { ok: true, data: undefined, message: `This kit is now for ${result.data.petName}.${review}` };
}

/** Staff "Replace kit ID": the kit was registered with the wrong ID (see replaceKitCode). Returns the new ID, as the page moves there. */
export async function replaceKitCodeAction(input: { kitCode: string; newKitCode: string; note?: string }): Promise<ActionResult<{ code: string }>> {
  const result = await runAction((staff) => replaceKitCode(staff, input));
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

/** Staff "Close out kit": damaged or lost in transit, or no valid result (see closeOutKit). */
export async function closeOutKitAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const result = await runAction((staff) =>
    closeOutKit(staff, {
      kitCode: String(form.get("kitCode") ?? ""),
      reason: String(form.get("reason") ?? "") as never,
      note: String(form.get("note") ?? "") || undefined,
      replacementKitCode: String(form.get("replacementKitCode") ?? ""),
    }),
  );
  if (!result.ok) return result;
  revalidatePath("/", "layout");
  return { ok: true, data: undefined, message: result.data.replacement ? `Kit closed out. Replacement ${result.data.replacement.code} linked.` : "Kit closed out." };
}

/** Staff "Delete kit": frees the kit ID so it can be registered again (see deleteKit). */
export async function deleteKitAction(code: string): Promise<ActionResult<DeleteKitResult>> {
  const result = await runAction((staff) => deleteKit(staff, code));
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
