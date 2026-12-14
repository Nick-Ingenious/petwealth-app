import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { deliverQueuedPushes, queueBrushReminders } from "@petwealth/api";
import { getPushSender } from "@petwealth/integrations/push";

/**
 * Vercel Cron (daily, early evening in New York, see vercel.json): the v2 Plan screen's brushing
 * reminder. A pet brushed in the last week but not yet today gets one push, "Brushing time for
 * Kaia?", per customer per day.
 *
 * Only customers the APP_V2 flag lets in, with the app on a device. A brush logged after queueing
 * cancels the push when it goes out (see brushReminderFor). Safe to run any number of times.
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
    const { queued } = await queueBrushReminders();
    const push = getPushSender();
    const pushes = await deliverQueuedPushes({ sender: push, limit: 200 });
    console.info(`[cron:brush-reminders] queued=${queued} push(${push.name}) sent=${pushes.sent} skipped=${pushes.skipped} failed=${pushes.failed}`);
    return NextResponse.json({ ok: true, queued, push: pushes });
  } catch (e) {
    console.error("[cron:brush-reminders] failed", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
