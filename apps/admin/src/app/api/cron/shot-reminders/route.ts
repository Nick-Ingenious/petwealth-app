import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { queueShotReminders } from "@petwealth/api";

/**
 * Vercel Cron (daily at 15:00 UTC, morning across the US, see vercel.json): queue a push and an
 * email for shots whose next one is due within a month. The notifications cron sends them within 10
 * minutes. Safe to run any number of times: each pet, shot and due date is reminded once.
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
  try {
    const { queued } = await queueShotReminders();
    console.info(`[cron:shot-reminders] queued=${queued}`);
    return NextResponse.json({ ok: true, queued });
  } catch (e) {
    console.error("[cron:shot-reminders] failed", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
