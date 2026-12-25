import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  alertTeamOfShopifyCancels,
  deliverQueuedEmails,
  deliverQueuedPushes,
  deliverQueuedTexts,
  issueReferralRewards,
  queueMailSampleReminders,
  queueMedicineReminders,
  storeOptionsFromEnv,
} from "@petwealth/api";
import { getEmailSender, type EmailSender } from "@petwealth/integrations/email";
import { getPushSender } from "@petwealth/integrations/push";
import { getSmsSender } from "@petwealth/integrations/sms";
import { adminUrl } from "@/lib/admin-url";

/**
 * Vercel Cron (every 10 min, see vercel.json): queue "mail your sample"
 * reminders and medicine reminders that are due, then send queued emails and texts. This is where
 * kit status emails and texts (on the way, at the lab, results ready) go
 * out, and where ones that hit a provider outage are retried. It also emails
 * the team (SHOPIFY_CANCEL_ALERT_TO, default support@petwealth.com) about
 * Shopify subscriptions to cancel after a customer deleted their account, and
 * issues refer-a-friend rewards (a $20 Shopify code, emailed and pushed) once a
 * referred friend's order has shipped.
 *
 * Email (Resend) and texts (Twilio) are independent: either can be
 * configured without the other.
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

/** The team alert, kept apart so a failure there never holds up customer emails. */
async function alertTeamOfCancels(sender: EmailSender, adminUrl: string): Promise<number | null> {
  try {
    return (await alertTeamOfShopifyCancels({ sender, adminUrl, to: process.env.SHOPIFY_CANCEL_ALERT_TO })).alerted;
  } catch (e) {
    console.error("[cron:notifications] Shopify cancel alert failed (will retry)", e);
    return null;
  }
}

/** Medicine reminders, kept apart so a failure never holds up the rest. Runs first, so they go out in this run. */
async function queueMedicines(): Promise<number | null> {
  try {
    return (await queueMedicineReminders()).queued;
  } catch (e) {
    console.error("[cron:notifications] medicine reminders failed (will retry)", e);
    return null;
  }
}

/** Referral rewards, kept apart so a Shopify failure never holds up the rest. Runs before pushes go out. */
async function issueRewards(sender: EmailSender | null): Promise<number | null> {
  try {
    const run = await issueReferralRewards({ store: storeOptionsFromEnv(), sender });
    for (const f of run.failed) console.error(`[cron:notifications] referral reward ${f.referralId} failed (will retry): ${f.error}`);
    if (run.skipped) console.warn(`[cron:notifications] referral rewards skipped: ${run.skipped}`);
    return run.issued;
  } catch (e) {
    console.error("[cron:notifications] referral rewards failed (will retry)", e);
    return null;
  }
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let email: EmailSender | null = null;
  try {
    email = getEmailSender();
  } catch (e) {
    // e.g. Resend not configured yet in production: emails stay queued, not an outage.
    console.warn(`[cron:notifications] email skipped: ${e instanceof Error ? e.message : String(e)}`);
  }
  // Twilio reports delivery back to the same deployment that sent the text.
  const sms = getSmsSender(process.env, { statusCallbackUrl: process.env.TWILIO_WEBHOOK_URL?.trim() || `${req.nextUrl.origin}/api/webhooks/twilio` });
  // App pushes need no setup (Expo's push service), so they always run.
  const push = getPushSender();

  try {
    const reminders = await queueMailSampleReminders({ email: Boolean(email), sms: Boolean(sms) });
    const medicines = await queueMedicines();
    const emails = email ? await deliverQueuedEmails({ sender: email, limit: 100 }) : null;
    const texts = sms ? await deliverQueuedTexts({ sender: sms, limit: 100 }) : null;
    const cancelAlerts = email ? await alertTeamOfCancels(email, adminUrl(req.nextUrl.origin)) : null;
    const referralRewards = await issueRewards(email);
    const pushes = await deliverQueuedPushes({ sender: push, limit: 100 });
    console.info(
      `[cron:notifications] reminders=${reminders.queued} medicines=${medicines ?? "failed"}` +
        (emails ? ` email sent=${emails.sent} waiting=${emails.waiting} retrying=${emails.retrying} failed=${emails.failed} skipped=${emails.skipped}` : " email=off") +
        (cancelAlerts != null ? ` cancelAlerts=${cancelAlerts}` : "") +
        (referralRewards != null ? ` referralRewards=${referralRewards}` : "") +
        (texts ? ` sms sent=${texts.sent} waiting=${texts.waiting} retrying=${texts.retrying} failed=${texts.failed} skipped=${texts.skipped}` : " sms=off") +
        ` push(${push.name}) sent=${pushes.sent} waiting=${pushes.waiting} retrying=${pushes.retrying} failed=${pushes.failed} skipped=${pushes.skipped}`,
    );
    return NextResponse.json({ ok: true, remindersQueued: reminders.queued, medicinesQueued: medicines, email: emails, cancelAlerts, referralRewards, sms: texts, push: pushes });
  } catch (e) {
    console.error("[cron:notifications] failed", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
