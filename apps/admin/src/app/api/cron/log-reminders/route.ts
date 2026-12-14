import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { deliverQueuedPushes, queueLogReminders } from "@petwealth/api";
import { getPushSender } from "@petwealth/integrations/push";

/**
 * Vercel Cron (daily at 00:00 UTC, 7 pm in New York in winter and 8 pm in summer, see
 * vercel.json): the v2 log reminder. A customer who logged something for a pet in the last two
 * weeks but nothing today gets one push, "Anything new with Kaia?", per day.
 *
 * Only customers the APP_V2 flag lets in, with the app on a device. Logging after queueing cancels
 * the push when it goes out (see logReminderFor). Safe to run any number of times.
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
    const { queued } = await queueLogReminders();
    const push = getPushSender();
    const pushes = await deliverQueuedPushes({ sender: push, limit: 200 });
    console.info(`[cron:log-reminders] queued=${queued} push(${push.name}) sent=${pushes.sent} skipped=${pushes.skipped} failed=${pushes.failed}`);
    return NextResponse.json({ ok: true, queued, push: pushes });
  } catch (e) {
    console.error("[cron:log-reminders] failed", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
