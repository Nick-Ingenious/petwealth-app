"use server";

import { revalidatePath } from "next/cache";
import { SALES_CHANNELS } from "@petwealth/domain";
import { setRevenuePlanMonth, setWholesaleAccountChannel } from "@petwealth/api";
import { runAction, type ActionResult } from "@/lib/action";

const dollars = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(/[$,\s]/g, "");
  return s === "" ? "0" : s;
};

export async function savePlanMonthAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const result = await runAction(
    (staff) =>
      setRevenuePlanMonth(staff, {
        month: form.get("month"),
        targets: Object.fromEntries(
          SALES_CHANNELS.filter((c) => form.has(c)).map((c) => [c, dollars(form.get(c))]),
        ),
      }),
    { permission: "acquisition.manage" },
  );
  if (!result.ok) return result;
  revalidatePath("/reports/revenue");
  revalidatePath("/reports/revenue/plan");
  return { ok: true, data: undefined, message: result.data.changed ? "Saved." : "No changes." };
}

export async function setAccountChannelAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const result = await runAction(
    (staff) =>
      setWholesaleAccountChannel(staff, { id: form.get("id"), channel: form.get("channel") }),
    { permission: "acquisition.manage" },
  );
  if (!result.ok) return result;
  revalidatePath("/reports/revenue");
  revalidatePath("/reports/revenue/plan");
  return { ok: true, data: undefined, message: "Saved." };
}
