import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { loadAdSources, syncAdSpend } from "@petwealth/api";

/**
 * Vercel Cron (hourly at :15, see vercel.json): pull Google Ads and Meta
 * spend into ad_spend_daily. Google uses the account connected on the
 * Acquisition page (env credentials still work as a fallback); Meta uses env.
 *
 * Most runs refresh today and the two days before. The 08:15 UTC run
 * (overnight in the US) re-pulls 28 days, because Meta keeps revising past
 * days as late conversions arrive. `?days=90` backfills on demand.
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
  const { sources, incomplete } = await loadAdSources();
  for (const i of incomplete) console.warn(`[cron:ad-spend] ${i.platform} is partly configured, missing ${i.missing.join(", ")}`);
  if (!sources.length) {
    console.warn("[cron:ad-spend] skipped: no ad platform configured");
    return NextResponse.json({ ok: true, skipped: "not_configured", incomplete });
  }

  const asked = Number(req.nextUrl.searchParams.get("days"));
  const days = Number.isFinite(asked) && asked > 0 ? asked : new Date().getUTCHours() === 8 ? 28 : 3;
  try {
    const result = await syncAdSpend({ sources, days });
    for (const p of result.platforms) {
      if (p.error) console.error(`[cron:ad-spend] ${p.platform} failed: ${p.error}`);
      else console.info(`[cron:ad-spend] ${p.platform} ${result.from}..${result.to} rows=${p.rows} spendCents=${p.spendCents}`);
      if (p.nonUsdRows) console.warn(`[cron:ad-spend] ${p.platform} returned ${p.nonUsdRows} rows not in USD; totals assume USD`);
    }
    const failed = result.platforms.filter((p) => p.error).length;
    return NextResponse.json({ ok: failed === 0, ...result, incomplete }, { status: failed === result.platforms.length ? 502 : 200 });
  } catch (e) {
    console.error("[cron:ad-spend] failed", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
