"use server";

import { revalidatePath } from "next/cache";
import { AppError, canSeeAppV2, updateNotificationSettings } from "@petwealth/api";
import type { NotificationSettings } from "@petwealth/domain";
import { runAction } from "@/lib/action";

/** Save one or more notification settings. Same gate as the page. */
export async function saveNotificationSettingsAction(change: Partial<NotificationSettings>) {
  const result = await runAction(async (ctx) => {
    if (!(await canSeeAppV2(ctx))) throw new AppError(404, "not_found", "Not found.");
    return updateNotificationSettings(ctx, change);
  });
  if (result.ok) revalidatePath("/v2/notifications");
  return result;
}
