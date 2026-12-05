"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createWholesaleOrder, deleteWholesaleOrder, updateWholesaleOrder } from "@petwealth/api";
import { PANELS, SPECIES } from "@petwealth/domain";
import { runAction, type ActionResult } from "@/lib/action";
import { NEW_ACCOUNT, qtyField } from "./shared";

/** Every page whose numbers include wholesale orders. */
function revalidateTotals() {
  for (const path of ["/", "/reports", "/wholesale", "/orders"]) revalidatePath(path);
}

/** The order form's fields, as the wholesale service takes them. */
function orderInput(form: FormData) {
  const account = String(form.get("accountId") ?? "");
  return {
    accountId: account === NEW_ACCOUNT ? "" : account,
    newAccountName: account === NEW_ACCOUNT ? String(form.get("newAccountName") ?? "") : "",
    orderDate: form.get("orderDate"),
    total: String(form.get("total") ?? "").replace(/[$,\s]/g, ""),
    items: SPECIES.flatMap((species) =>
      PANELS.map((panel) => ({
        species,
        panel,
        quantity: String(form.get(qtyField(species, panel)) || "0").replace(/[,\s]/g, ""),
      })),
    ),
    note: String(form.get("note") ?? ""),
  };
}

export async function createWholesaleOrderAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const result = await runAction((staff) => createWholesaleOrder(staff, orderInput(form)), {
    permission: "wholesale.manage",
  });
  if (!result.ok) return result;
  revalidateTotals();
  redirect(`/wholesale/${result.data.id}?recorded=1`);
}

export async function updateWholesaleOrderAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const id = String(form.get("id"));
  const result = await runAction((staff) => updateWholesaleOrder(staff, id, orderInput(form)), {
    permission: "wholesale.manage",
  });
  if (!result.ok) return result;
  revalidateTotals();
  revalidatePath(`/wholesale/${id}`);
  redirect(`/wholesale/${id}?updated=1`);
}

export async function deleteWholesaleOrderAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const result = await runAction((staff) => deleteWholesaleOrder(staff, String(form.get("id"))), {
    permission: "wholesale.manage",
  });
  if (!result.ok) return result;
  revalidateTotals();
  redirect("/wholesale?deleted=1");
}
