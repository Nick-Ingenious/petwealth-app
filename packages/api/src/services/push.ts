/**
 * Mobile app push notifications, alongside the emails and texts.
 *
 *   app signs in ──► savePushToken (push_tokens)
 *   kit status change / reminder ──► notifications row (channel "push")
 *   evening, nothing logged today ──► queueLogReminders (services/plan.ts)
 *   a month before a shot is due ──► queueShotReminders (services/shots.ts)
 *   a dose of a medicine is due ──► queueMedicineReminders (services/medicines.ts)
 *   customer turned it off (notification_settings) ──► skipped at send time
 *     └─► deliverQueuedPushes (notifications cron) ──► Expo push ──► "sent"
 *
 * Same moments as the texts (on the way, at the lab, results ready, mail your
 * sample), queued only for customers with the app, combined the same way
 * (kits that change together share one push), and dropped after a day.
 */
import { and, asc, eq, getDb, inArray, isNull, schema as s, sql, type DbOrTx } from "@petwealth/db";
import { REFERRAL_REWARD_CENTS, appVersionHasV2, dollars, medicineReminderCopy, pushAllowed } from "@petwealth/domain";
import { PushError, isExpoPushToken, type PushSender } from "@petwealth/integrations/push";
import { type CustomerContext } from "../context";
import { invalid } from "../errors";
import { MEDICINE_REMINDER_TEMPLATE, dueMedicinesFor } from "./medicines";
import { notificationSettingsFor } from "./notification-settings";
import { logReminderFor } from "./plan";
import { SHOT_REMINDER_TEMPLATE, shotReminderPush } from "./shots";

export const PUSH_TEMPLATES = ["kit_in_transit", "kit_received", "results_ready", "mail_sample_reminder", "log_reminder", "referral_reward", "shot_reminder", "medicine_reminder"] as const;
export type PushTemplate = (typeof PUSH_TEMPLATES)[number];

/** Wait this long after the newest kit joined, so kits that change together share one push. */
export const PUSH_SETTLE_MS = 2 * 60 * 1000;
/** Old news isn't worth a buzz: drop pushes that couldn't go out within a day. */
export const PUSH_STALE_MS = 24 * 60 * 60 * 1000;

const STATUS_PUSHES: PushTemplate[] = ["kit_in_transit", "kit_received", "results_ready"];
/** Pushes that open v2 screens: only sent to devices on an app version that has them. */
export const V2_PUSHES: PushTemplate[] = ["log_reminder", "referral_reward", "shot_reminder", "medicine_reminder"];
const STILL_IN: Partial<Record<PushTemplate, string[]>> = {
  kit_in_transit: ["in_transit"],
  results_ready: ["completed"],
  mail_sample_reminder: ["assigned", "sample_collected"],
};
const isTemplate = (t: string): t is PushTemplate => (PUSH_TEMPLATES as readonly string[]).includes(t);

// ── Devices ─────────────────────────────────────────────────────────────

/** The app registers its push token after sign-in. A token moves to whoever signed in on the device last. */
export async function savePushToken(ctx: CustomerContext, input: { token?: unknown; platform?: unknown; appVersion?: unknown }) {
  if (!isExpoPushToken(input.token)) throw invalid("That isn't a push token.");
  const platform = input.platform === "ios" || input.platform === "android" ? input.platform : "unknown";
  // Sent from 1.0.2 on; older builds leave it out, so their devices only get pushes the old app can open.
  const appVersion = typeof input.appVersion === "string" && /^[\d.]{1,20}$/.test(input.appVersion) ? input.appVersion : null;
  await getDb()
    .insert(s.pushTokens)
    .values({ customerId: ctx.customerId, token: input.token, platform, appVersion })
    .onConflictDoUpdate({ target: s.pushTokens.token, set: { customerId: ctx.customerId, platform, appVersion, lastSeenAt: new Date() } });
  return { ok: true as const };
}

/** Whether the customer has the app on a device that can open v2 screens (1.0.2 or later). */
export async function hasV2Device(customerId: string, db: DbOrTx = getDb()): Promise<boolean> {
  const devices = await db.select({ appVersion: s.pushTokens.appVersion }).from(s.pushTokens).where(eq(s.pushTokens.customerId, customerId));
  return devices.some((d) => appVersionHasV2(d.appVersion));
}

/** Sign-out: stop sending to this device. */
export async function removePushToken(ctx: CustomerContext, token: unknown) {
  if (typeof token !== "string") return { ok: true as const };
  await getDb().delete(s.pushTokens).where(and(eq(s.pushTokens.token, token), eq(s.pushTokens.customerId, ctx.customerId)));
  return { ok: true as const };
}

// ── Queueing ────────────────────────────────────────────────────────────

/**
 * Queue a push next to the email, if this customer has the app on a device.
 * Call inside the same transaction as the change it's about.
 */
export async function queuePush(db: DbOrTx, row: { customerId: string; kitId: string | null; petLogId?: string; petMedicineId?: string; template: PushTemplate; createdAt?: Date }): Promise<boolean> {
  const [device] = await db.select({ id: s.pushTokens.id }).from(s.pushTokens).where(eq(s.pushTokens.customerId, row.customerId)).limit(1);
  if (!device) return false;
  await db.insert(s.notifications).values({ ...row, channel: "push" });
  return true;
}

// ── Copy ────────────────────────────────────────────────────────────────

const join = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** "Biscuit's", "Biscuit's and Mochi's", or null when a name is missing or there are many pets. */
function petsPossessive(names: (string | null)[]): string | null {
  const clean = names.map((n) => n?.trim() ?? "");
  if (!clean.length || clean.some((n) => !n)) return null;
  const unique = [...new Set(clean)];
  return unique.length > 2 ? null : join(unique.map((n) => `${n}'s`));
}

/** Short, calm, no links (tapping opens the kit in the app). */
export function pushCopy(template: Exclude<PushTemplate, "log_reminder" | "referral_reward" | "shot_reminder" | "medicine_reminder">, petNames: (string | null)[], opts: { printedLabel?: boolean } = {}): { title: string; body: string } {
  const several = petNames.length > 1;
  const pets = petsPossessive(petNames);
  const samples = `${pets ?? "Your"} sample${several ? "s" : ""}`;
  switch (template) {
    case "kit_in_transit":
      return { title: "On the way to our lab", body: `${samples} ${several ? "are" : "is"} on the way. We'll let you know when ${several ? "they arrive" : "it arrives"}.` };
    case "kit_received":
      return { title: "Your sample reached our lab", body: `${samples} ${several ? "are" : "is"} at our lab. Results usually take 24 to 48 hours.` };
    case "results_ready":
      return { title: "Results are ready", body: `${pets ?? "Your"} results are ready. Tap to see them.` };
    case "mail_sample_reminder":
      return { title: `Ready to mail ${pets ? `${pets} sample${several ? "s" : ""}` : `your sample${several ? "s" : ""}`}?`, body: `Your FedEx ${opts.printedLabel ? "label" : "code"} is in the app.` };
  }
}

// ── Delivery ────────────────────────────────────────────────────────────

type Row = typeof s.notifications.$inferSelect;

function groupRows(rows: Row[]): Row[][] {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    // Shots due together share one push too, and so do medicines.
    const together = (STATUS_PUSHES.includes(row.template as PushTemplate) && row.kitId) || row.template === SHOT_REMINDER_TEMPLATE || row.template === MEDICINE_REMINDER_TEMPLATE;
    const key = together ? `${row.customerId}:${row.template}` : row.id;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()];
}

async function render(rows: Row[], now: number): Promise<{ title: string; body: string; path: string } | { skip: string }> {
  const db = getDb();
  const template = rows[0]!.template;
  if (!isTemplate(template)) return { skip: `No push template for "${template}"` };
  if (template === "log_reminder") {
    // Not about a kit: worked out at send time, so logging since queueing cancels it.
    return (await logReminderFor(rows[0]!.customerId)) ?? { skip: "Logged already today" };
  }
  if (template === "shot_reminder") {
    return (await shotReminderPush(rows.map((r) => r.petLogId))) ?? { skip: "The shot was removed, replaced or is past due" };
  }
  if (template === "medicine_reminder") {
    const due = await dueMedicinesFor(rows.map((r) => r.petMedicineId), new Date(now));
    return due.length ? { ...medicineReminderCopy(due), path: `/v2/plan/log?pet=${due[0]!.petId}` } : { skip: "The dose was given, or the medicine changed or was stopped" };
  }
  if (template === "referral_reward") {
    const amount = dollars(REFERRAL_REWARD_CENTS);
    return { title: `You earned ${amount}`, body: `Your friend's order is on its way. Your ${amount} code is in the app.`, path: "/v2/refer" };
  }
  const kitIds = [...new Set(rows.map((r) => r.kitId).filter((id): id is string => !!id))];
  if (!kitIds.length) return { skip: "No kit linked to this push" };

  let kits = await db.query.kits.findMany({ where: inArray(s.kits.id, kitIds), with: { pet: true } });
  let printedLabel = false;
  if (template === "mail_sample_reminder") {
    // Like the text: covers the whole mailer, and only while FedEx hasn't picked it up.
    const [link] = await db
      .select({ shipmentId: s.shipmentKits.shipmentId, status: s.shipments.status, labelFormat: s.shipments.labelFormat })
      .from(s.shipmentKits)
      .innerJoin(s.shipments, eq(s.shipments.id, s.shipmentKits.shipmentId))
      .where(and(eq(s.shipmentKits.kitId, kitIds[0]!), eq(s.shipments.direction, "return")))
      .orderBy(sql`${s.shipments.createdAt} desc`)
      .limit(1);
    if (!link || link.status !== "label_created") return { skip: "The sample is already on its way" };
    printedLabel = link.labelFormat === "pdf";
    const all = await db.select({ kitId: s.shipmentKits.kitId }).from(s.shipmentKits).where(eq(s.shipmentKits.shipmentId, link.shipmentId));
    kits = await db.query.kits.findMany({ where: inArray(s.kits.id, all.map((k) => k.kitId)), with: { pet: true } });
  }
  if (STILL_IN[template]) kits = kits.filter((k) => STILL_IN[template]!.includes(k.status));
  // A closed-out kit gets no further news (see closeOutKit).
  kits = kits.filter((k) => k.code && k.status !== "closed").sort((a, b) => a.code!.localeCompare(b.code!));
  if (!kits.length) return { skip: "The kit moved on before this push went out" };
  const code = encodeURIComponent(kits[0]!.code!);
  const path = template === "results_ready" ? `/kits/${code}/results` : `/kits/${code}`;
  return { ...pushCopy(template, kits.map((k) => k.pet?.name ?? null), { printedLabel }), path };
}

export type PushDeliveryResult = { sent: number; failed: number; skipped: number; retrying: number; waiting: number };

/** Send queued pushes (all of them, or just `ids`). Never throws for a single bad push. */
export async function deliverQueuedPushes(opts: { sender: PushSender; ids?: string[]; limit?: number; now?: () => number }): Promise<PushDeliveryResult> {
  const result: PushDeliveryResult = { sent: 0, failed: 0, skipped: 0, retrying: 0, waiting: 0 };
  if (opts.ids && opts.ids.length === 0) return result;
  const db = getDb();
  const now = opts.now ?? Date.now;
  const rows = await db
    .select()
    .from(s.notifications)
    .where(
      and(
        eq(s.notifications.channel, "push"),
        eq(s.notifications.status, "queued"),
        isNull(s.notifications.providerMessageId),
        opts.ids ? inArray(s.notifications.id, opts.ids) : undefined,
      ),
    )
    .orderBy(asc(s.notifications.createdAt))
    .limit(opts.limit ?? 100);

  for (const group of groupRows(rows)) {
    const first = group[0]!;
    const ids = group.map((r) => r.id);
    const newest = Math.max(...group.map((r) => r.createdAt.getTime()));
    const queued = and(inArray(s.notifications.id, ids), eq(s.notifications.status, "queued"), isNull(s.notifications.providerMessageId));
    const skip = async (why: string) => {
      await db.update(s.notifications).set({ status: "skipped", error: why }).where(queued);
      result.skipped += group.length;
    };

    if (now() - first.createdAt.getTime() > PUSH_STALE_MS) {
      await skip("Too old to send");
      continue;
    }
    if (STATUS_PUSHES.includes(first.template as PushTemplate) && now() - newest < PUSH_SETTLE_MS) {
      result.waiting += group.length;
      continue;
    }
    const customer = await db.query.customers.findFirst({ where: eq(s.customers.id, first.customerId) });
    if (!customer || customer.deletedAt) {
      await skip("Customer account is closed");
      continue;
    }
    // Read at send time, so turning something off also stops what's already queued.
    if (!pushAllowed(await notificationSettingsFor(customer.id, db), first.template)) {
      await skip("Turned off in notification settings");
      continue;
    }
    const all = await db.select().from(s.pushTokens).where(eq(s.pushTokens.customerId, customer.id));
    if (!all.length) {
      await skip("No devices with the app");
      continue;
    }
    // A push that opens a v2 screen skips devices on an older app, which doesn't have it.
    const devices = V2_PUSHES.includes(first.template as PushTemplate) ? all.filter((d) => appVersionHasV2(d.appVersion)) : all;
    if (!devices.length) {
      await skip("No devices on an app version with this screen");
      continue;
    }

    // Claim the rows so two cron runs at once can't both send.
    const claim = `claimed:${crypto.randomUUID()}`;
    const claimed = await db.update(s.notifications).set({ providerMessageId: claim }).where(queued).returning({ id: s.notifications.id });
    if (claimed.length !== ids.length) {
      await db.update(s.notifications).set({ providerMessageId: null }).where(eq(s.notifications.providerMessageId, claim));
      continue;
    }
    const claimedRows = and(eq(s.notifications.providerMessageId, claim), eq(s.notifications.status, "queued"));

    try {
      const rendered = await render(group, now());
      if ("skip" in rendered) {
        await db.update(s.notifications).set({ status: "skipped", error: rendered.skip, providerMessageId: null }).where(claimedRows);
        result.skipped += group.length;
        continue;
      }
      const tickets = await opts.sender.send({ to: devices.map((d) => d.token), title: rendered.title, body: rendered.body, data: { path: rendered.path } });
      const gone = tickets.filter((t) => !t.ok && t.unregistered).map((t) => t.token);
      if (gone.length) await db.delete(s.pushTokens).where(inArray(s.pushTokens.token, gone));
      const ok = tickets.find((t) => t.ok);
      const body = `${rendered.title}\n${rendered.body}`;
      if (ok && ok.ok) {
        await db.update(s.notifications).set({ status: "sent", providerMessageId: ok.id, sentAt: new Date(now()), error: null, body }).where(claimedRows);
        result.sent += group.length;
      } else {
        const why = tickets.map((t) => (t.ok ? "" : t.error)).find(Boolean) ?? "No devices accepted the push";
        await db.update(s.notifications).set({ status: "failed", error: why, providerMessageId: null, body }).where(claimedRows);
        result.failed += group.length;
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (!(e instanceof PushError)) console.error("[push] unexpected error", e);
      if (e instanceof PushError && e.retryable) {
        await db.update(s.notifications).set({ error: message, providerMessageId: null }).where(claimedRows);
        result.retrying += group.length;
      } else {
        await db.update(s.notifications).set({ status: "failed", error: message, providerMessageId: null }).where(claimedRows);
        result.failed += group.length;
      }
    }
  }
  return result;
}
