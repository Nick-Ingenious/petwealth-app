/**
 * Notification settings against a real database: saving them, and every push sender following
 * them. Run with:
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Ids are random, so it can run repeatedly without reseeding.
 */
import { randomInt } from "node:crypto";
import { describe, expect, it } from "vitest";
import { and, eq, getDb, schema as s } from "@petwealth/db";
import { addDays, planDay } from "@petwealth/domain";
import { TestPushSender } from "@petwealth/integrations/push";
import type { CustomerContext } from "./context";
import { getAppV2Notifications, notificationSettingsFor, updateNotificationSettings } from "./services/notification-settings";
import { addPetLog, queueLogReminders } from "./services/plan";
import { deliverQueuedPushes, type PushTemplate } from "./services/push";
import { freshKitCode } from "./test-kit-codes";

const run = process.env.RUN_DB_TESTS === "1";
const env = { APP_V2: "all" };

async function customerWithApp(name = "Kaia") {
  const db = getDb();
  const email = `notify.${randomInt(1e9)}@example.com`;
  const [c] = await db.insert(s.customers).values({ email, firstName: "Sam" }).returning();
  const [pet] = await db.insert(s.pets).values({ customerId: c!.id, name, species: "dog" }).returning();
  await db.insert(s.pushTokens).values({ customerId: c!.id, token: `ExponentPushToken[notify${randomInt(1e9)}]`, platform: "ios", appVersion: "1.0.2" });
  const ctx: CustomerContext = { kind: "customer", customerId: c!.id, email, needsOnboarding: false };
  return { ctx, pet: pet! };
}

const logReminders = (customerId: string) =>
  getDb().select().from(s.notifications).where(and(eq(s.notifications.customerId, customerId), eq(s.notifications.template, "log_reminder")));

/** A kit push queued a few minutes ago (past the settle wait), for a kit in `status`. */
async function queuedKitPush(ctx: CustomerContext, petId: string, template: PushTemplate, status: "in_transit" | "completed" | "assigned") {
  const db = getDb();
  const [kit] = await db.insert(s.kits).values({ code: await freshKitCode("dog", "oral"), customerId: ctx.customerId, petId, species: "dog", panel: "oral", status }).returning();
  const [row] = await db
    .insert(s.notifications)
    .values({ customerId: ctx.customerId, kitId: kit!.id, channel: "push", template, createdAt: new Date(Date.now() - 5 * 60_000) })
    .returning();
  return row!;
}

const statusOf = async (id: string) => (await getDb().query.notifications.findFirst({ where: eq(s.notifications.id, id) }))!;

describe.skipIf(!run)("notification settings", () => {
  it("starts on the defaults, saves changes and rejects nonsense", async () => {
    const { ctx } = await customerWithApp("Kaia");
    expect(await notificationSettingsFor(ctx.customerId)).toEqual({ logReminders: "daily", kitReminders: true, kitUpdates: true, shotReminders: true, medicineReminders: true });

    expect(await updateNotificationSettings(ctx, { logReminders: "weekly" })).toEqual({ logReminders: "weekly", kitReminders: true, kitUpdates: true, shotReminders: true, medicineReminders: true });
    await updateNotificationSettings(ctx, { kitReminders: false });
    expect(await notificationSettingsFor(ctx.customerId)).toEqual({ logReminders: "weekly", kitReminders: false, kitUpdates: true, shotReminders: true, medicineReminders: true });

    await expect(updateNotificationSettings(ctx, { logReminders: "hourly" })).rejects.toMatchObject({ status: 422 });

    const screen = await getAppV2Notifications(ctx);
    expect(screen.petNames).toEqual(["Kaia"]);
    expect(screen.kitAtHome).toBeNull();
  });

  it("log reminders: none when off, Sundays only when weekly", async () => {
    // 7 PM in New York: Sunday Dec 13, then Monday Dec 14.
    const sunday = new Date("2026-12-14T00:00:00Z");
    const monday = new Date("2026-12-15T00:00:00Z");
    expect(planDay(sunday)).toBe("2026-12-13");

    const off = await customerWithApp("Miso");
    const weekly = await customerWithApp("Pip");
    const daily = await customerWithApp("Bo");
    for (const c of [off, weekly, daily]) {
      await addPetLog(c.ctx, { petId: c.pet.id, kind: "note", note: "ok", day: addDays(planDay(sunday), -2) }, sunday);
    }
    await updateNotificationSettings(off.ctx, { logReminders: "off" });
    await updateNotificationSettings(weekly.ctx, { logReminders: "weekly" });

    await queueLogReminders({ now: monday, env });
    expect(await logReminders(off.ctx.customerId)).toHaveLength(0);
    expect(await logReminders(weekly.ctx.customerId)).toHaveLength(0);
    expect(await logReminders(daily.ctx.customerId)).toHaveLength(1);

    await queueLogReminders({ now: sunday, env });
    expect(await logReminders(off.ctx.customerId)).toHaveLength(0);
    expect(await logReminders(weekly.ctx.customerId)).toHaveLength(1);
  });

  it("log reminders already queued are dropped once turned off", async () => {
    const now = new Date();
    const c = await customerWithApp("Kaia");
    await addPetLog(c.ctx, { petId: c.pet.id, kind: "note", note: "ok", day: addDays(planDay(now), -1) }, now);
    await queueLogReminders({ now, env });
    const [row] = await logReminders(c.ctx.customerId);
    expect(row).toBeDefined();

    await updateNotificationSettings(c.ctx, { logReminders: "off" });
    const sender = new TestPushSender();
    expect((await deliverQueuedPushes({ sender, ids: [row!.id] })).skipped).toBe(1);
    expect(sender.sent).toHaveLength(0);
    expect(await statusOf(row!.id)).toMatchObject({ status: "skipped", error: "Turned off in notification settings" });
  });

  it("kit and result updates: sent by default, skipped when turned off", async () => {
    const on = await customerWithApp("Kaia");
    const sent = await queuedKitPush(on.ctx, on.pet.id, "kit_in_transit", "in_transit");
    const sender = new TestPushSender();
    expect((await deliverQueuedPushes({ sender, ids: [sent.id] })).sent).toBe(1);
    expect(sender.sent[0]).toMatchObject({ title: "On the way to our lab" });

    const off = await customerWithApp("Miso");
    await updateNotificationSettings(off.ctx, { kitUpdates: false });
    const transit = await queuedKitPush(off.ctx, off.pet.id, "kit_in_transit", "in_transit");
    const results = await queuedKitPush(off.ctx, off.pet.id, "results_ready", "completed");
    const quiet = new TestPushSender();
    const r = await deliverQueuedPushes({ sender: quiet, ids: [transit.id, results.id] });
    expect(r).toMatchObject({ sent: 0, skipped: 2 });
    expect(quiet.sent).toHaveLength(0);
    expect(await statusOf(results.id)).toMatchObject({ status: "skipped", error: "Turned off in notification settings" });
  });

  it("kit reminders: skipped when turned off", async () => {
    const c = await customerWithApp("Kaia");
    await updateNotificationSettings(c.ctx, { kitReminders: false });
    const row = await queuedKitPush(c.ctx, c.pet.id, "mail_sample_reminder", "assigned");
    const sender = new TestPushSender();
    expect((await deliverQueuedPushes({ sender, ids: [row.id] })).skipped).toBe(1);
    expect(await statusOf(row.id)).toMatchObject({ status: "skipped", error: "Turned off in notification settings" });

    const screen = await getAppV2Notifications(c.ctx);
    expect(screen.kitAtHome).toMatchObject({ petName: "Kaia", next: "collect" });
  });
});
