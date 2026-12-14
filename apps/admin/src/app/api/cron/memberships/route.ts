import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createDueMonth6Kits, month6KitsEnabled, storeOptionsFromEnv } from "@petwealth/api";

/**
 * Vercel Cron (daily, see vercel.json): order the month 6 kit for members whose year is six
 * months in. Each one is a $0 Shopify draft order, completed into an order, which then comes back
 * through the order webhook like any other.
 *
 * Off until MEMBERSHIP_MONTH6_KITS=true. Needs the Shopify app's write_draft_orders scope. Safe to
 * run any number of times: each membership year gets one kit (see createDueMonth6Kits).
 *
 * Vercel sends `Authorization: Bearer $CRON_SECRET`; anything else is rejected.
 */
export const maxDuration = 300;

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const got = Buffer.from(header);
  return got.length === expected.length && timingSafeEqual(got, expected);
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!month6KitsEnabled()) return NextResponse.json({ ok: true, skipped: "MEMBERSHIP_MONTH6_KITS is off" });
  try {
    const run = await createDueMonth6Kits(storeOptionsFromEnv());
    // Ids and outcomes only, never customer details.
    console.info(`[cron:memberships] due=${run.due} created=${run.created.length} failed=${run.failed.length}`);
    for (const f of run.failed) console.error(`[cron:memberships] month 6 kit failed for membership ${f.membershipId}: ${f.error}`);
    return NextResponse.json({ ok: true, ...run });
  } catch (e) {
    console.error("[cron:memberships] failed", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
