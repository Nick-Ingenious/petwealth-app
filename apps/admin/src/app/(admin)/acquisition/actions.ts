"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { backfillAdSpend, disconnectGoogle, refreshGoogleAccounts, selectGoogleAccounts, syncGoogleNow } from "@petwealth/api";
import { AD_PLATFORM_LABEL, formatCents } from "@petwealth/domain";
import { runAction, type ActionResult } from "@/lib/action";

/** Save which Google Ads accounts the sync reads, then backfill 90 days in the background. */
export async function selectGoogleAccountsAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const accountIds = form.getAll("account").map(String);
  const result = await runAction((staff) => selectGoogleAccounts(staff, { accountIds }), { permission: "acquisition.manage" });
  if (!result.ok) return result;
  if (result.data.selected.length) after(() => syncGoogleNow({ days: 90 }).catch((e) => console.error("[google-ads] backfill failed", e)));
  revalidatePath("/acquisition");
  return {
    ok: true,
    data: undefined,
    message: result.data.selected.length ? "Saved. The last 90 days are syncing now; refresh in a minute to see them." : "Saved. No accounts selected, so Google Ads won't sync.",
  };
}

export async function refreshGoogleAccountsAction(_prev: ActionResult | null): Promise<ActionResult> {
  const result = await runAction((staff) => refreshGoogleAccounts(staff), { permission: "acquisition.manage" });
  if (!result.ok) return result;
  revalidatePath("/acquisition");
  const n = result.data.available.length;
  return { ok: true, data: undefined, message: `Found ${n} ${n === 1 ? "account" : "accounts"}.` };
}

export async function disconnectGoogleAction(_prev: ActionResult | null): Promise<ActionResult> {
  const result = await runAction((staff) => disconnectGoogle(staff), { permission: "acquisition.manage" });
  if (!result.ok) return result;
  revalidatePath("/acquisition");
  return { ok: true, data: undefined, message: "Google Ads disconnected. Spend already synced stays." };
}

/** Re-pull the last 90 days from every connected platform and say what came back. */
export async function backfillAdSpendAction(_prev: ActionResult | null): Promise<ActionResult> {
  const result = await runAction((staff) => backfillAdSpend(staff, { days: 90 }), { permission: "acquisition.manage" });
  if (!result.ok) return result;
  revalidatePath("/acquisition");
  const parts = result.data.platforms.map((p) =>
    p.error ? `${AD_PLATFORM_LABEL[p.platform]} failed: ${p.error}` : `${AD_PLATFORM_LABEL[p.platform]} ${p.rows.toLocaleString("en-US")} rows, ${formatCents(p.spendCents)}`,
  );
  const failed = result.data.platforms.filter((p) => p.error).length;
  const summary = `${result.data.from} to ${result.data.to}: ${parts.join(" · ")}.`;
  return failed === result.data.platforms.length ? { ok: false, error: summary } : { ok: true, data: undefined, message: summary };
}
