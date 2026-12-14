"use server";

import { revalidatePath } from "next/cache";
import { AppError, canSeeAppV2, setMonth6Panel } from "@petwealth/api";
import { runAction } from "@/lib/action";

/** Pick this year's month 6 test. Same gate as the page: anyone the APP_V2 flag doesn't let in gets "not found". */
export async function setMonth6PanelAction(petId: string, panel: string) {
  const result = await runAction(async (ctx) => {
    if (!(await canSeeAppV2(ctx))) throw new AppError(404, "not_found", "Not found.");
    return setMonth6Panel(ctx, { petId, panel });
  });
  if (result.ok) {
    revalidatePath("/v2/membership/manage");
    revalidatePath("/v2"); // Home's membership card
  }
  return result;
}
