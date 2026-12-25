/**
 * Medicine on the log, its schedule and its reminders against a real database. Run with:
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Ids are random, so it can run repeatedly without reseeding.
 */
import { randomInt } from "node:crypto";
import { describe, expect, it } from "vitest";
import { and, eq, getDb, schema as s } from "@petwealth/db";
import { MEDICINES_MAX, slotInstant } from "@petwealth/domain";
import { TestEmailSender } from "@petwealth/integrations/email";
import { TestPushSender } from "@petwealth/integrations/push";
import type { CustomerContext } from "./context";
import { addMedicine, giveDose, queueMedicineReminders, stopMedicine, updateMedicine } from "./services/medicines";
import { updateNotificationSettings } from "./services/notification-settings";
import { deliverQueuedEmails } from "./services/notifications";
import { addPetLog, deletePetLog, getPetLog, getPetLogHistory } from "./services/plan";
import { deleteMyAccount, deleteMyPet } from "./services/portal";
import { deliverQueuedPushes } from "./services/push";

const run = process.env.RUN_DB_TESTS === "1";
const env = { APP_V2: "all" };
const LA = "America/Los_Angeles";
const at = (day: string, time: string) => slotInstant({ day, time }, LA);

async function customer(name = "Kaia", opts: { app?: boolean } = {}) {
  const db = getDb();
  const email = `medicine.${randomInt(1e9)}@example.com`;
  const [c] = await db.insert(s.customers).values({ email, firstName: "Sam" }).returning();
  const [pet] = await db.insert(s.pets).values({ customerId: c!.id, name, species: "dog" }).returning();
  if (opts.app) await db.insert(s.pushTokens).values({ customerId: c!.id, token: `ExponentPushToken[med${randomInt(1e9)}]`, platform: "ios", appVersion: "1.0.2" });
  const ctx: CustomerContext = { kind: "customer", customerId: c!.id, email, needsOnboarding: false };
  return { ctx, pet: pet! };
}
type Customer = Awaited<ReturnType<typeof customer>>;

const daily = { name: "Apoquel", dose: "1 tablet", every: 1, unit: "day", times: ["20:00", "08:00"], startsOn: "2026-05-01", timeZone: LA };
const monthly = { ...daily, name: "Heartgard", dose: "1 chew", unit: "month", times: ["08:00"] };
const saved = at("2026-04-30", "12:00");
const add = (c: Customer, m: object = daily, now = saved) => addMedicine(c.ctx, c.pet.id, m, now);
const queue = (c: Customer, now: Date) => queueMedicineReminders({ now, env, customerId: c.ctx.customerId });
const reminders = (c: Customer) => getDb().select().from(s.notifications).where(and(eq(s.notifications.customerId, c.ctx.customerId), eq(s.notifications.template, "medicine_reminder")));
async function deliver(c: Customer, now: Date) {
  const ids = (await reminders(c)).map((r) => r.id);
  const [push, email] = [new TestPushSender(), new TestEmailSender()];
  await deliverQueuedPushes({ sender: push, ids, now: () => now.getTime() });
  await deliverQueuedEmails({ sender: email, ids, now: () => now.getTime() });
  return { push: push.sent, email: email.sent };
}

describe.skipIf(!run)("medicine on the log", () => {
  it("logs one given once, on any past day, with its dose and note", async () => {
    const { ctx, pet } = await customer();
    await addPetLog(ctx, { petId: pet.id, kind: "medicine", medicineName: " Benadryl ", dose: "1 tablet", day: "2025-03-01", note: "Itchy" });
    const log = await getPetLog(ctx, pet.id);
    expect(log.entries[0]).toMatchObject({ kind: "medicine", label: "Benadryl", day: "2025-03-01", note: "Itchy", medicine: { dose: "1 tablet" } });
    expect(log.medicines).toEqual([]);
    await expect(addPetLog(ctx, { petId: pet.id, kind: "medicine", medicineName: " " })).rejects.toMatchObject({ status: 422 });
    await expect(addPetLog(ctx, { petId: pet.id, kind: "medicine", medicineName: "x", day: "2999-01-01" })).rejects.toMatchObject({ status: 422 });
  });

  it("puts a dose on the log only once it's marked as given, and only once", async () => {
    const c = await customer();
    const { id } = await add(c);
    const now = at("2026-05-01", "21:30"); // already May 2 in the lab's time zone
    const before = await getPetLogHistory(c.ctx, c.pet.id, now);
    expect(before.count).toBe(0);
    expect(before.medicines).toMatchObject([{ name: "Apoquel", line: "Every day at 8:00 AM and 8:00 PM", due: "today at 8:00 PM", next: "tomorrow at 8:00 AM", mark: { day: "2026-05-01", time: "20:00" } }]);

    const slot = { day: "2026-05-01", time: "20:00" };
    await Promise.all([giveDose(c.ctx, id, slot, now), giveDose(c.ctx, id, slot, now)]);
    await giveDose(c.ctx, id, slot, now);
    const after = await getPetLogHistory(c.ctx, c.pet.id, now);
    expect(after.entries).toMatchObject([{ kind: "medicine", label: "Apoquel", day: "2026-05-01", medicine: { dose: "1 tablet" } }]);
    expect(after.medicines[0]).toMatchObject({ due: null, mark: null });
    // Any other dose can't be marked.
    await expect(giveDose(c.ctx, id, { day: "2026-05-04", time: "08:00" }, now)).rejects.toMatchObject({ status: 409 });

    // Removed from the log, it's due again.
    await deletePetLog(c.ctx, after.entries[0]!.id);
    expect((await getPetLog(c.ctx, c.pet.id, now)).medicines[0]!.due).toBe("today at 8:00 PM");
  });

  it("changes and stops, keeping what's on the log", async () => {
    const c = await customer();
    const { id } = await add(c);
    const now = at("2026-05-01", "08:05");
    await giveDose(c.ctx, id, { day: "2026-05-01", time: "08:00" }, now);
    await updateMedicine(c.ctx, id, { ...daily, name: "Apoquel 16 mg", times: ["09:00"] }, now);
    const log = await getPetLog(c.ctx, c.pet.id, at("2026-05-01", "09:30"));
    expect(log.entries[0]!.label).toBe("Apoquel"); // as it was called then
    expect(log.medicines).toMatchObject([{ name: "Apoquel 16 mg", due: null, next: "tomorrow at 9:00 AM" }]);
    await stopMedicine(c.ctx, id, now);
    const stopped = await getPetLog(c.ctx, c.pet.id, now);
    expect([stopped.medicines.length, stopped.count]).toEqual([0, 1]);
    await expect(updateMedicine(c.ctx, id, daily, now)).rejects.toMatchObject({ status: 404 });
  });

  it("is for the pet's owner only, checks what's entered and has a limit", async () => {
    const [a, b] = [await customer(), await customer("Bo")];
    const { id } = await add(a);
    const slot = { day: "2026-05-01", time: "08:00" };
    for (const attempt of [() => addMedicine(b.ctx, a.pet.id, daily, saved), () => updateMedicine(b.ctx, id, daily), () => stopMedicine(b.ctx, id), () => giveDose(b.ctx, id, slot), () => stopMedicine(a.ctx, "nope")]) {
      await expect(attempt()).rejects.toMatchObject({ status: 404 });
    }
    for (const bad of [{ name: "" }, { name: "x".repeat(61) }, { dose: "x".repeat(61) }, { times: ["25:00"] }, { timeZone: "Nowhere" }, { every: "1" }, { startsOn: "2020-01-01", endsOn: "2020-01-02" }]) {
      await expect(add(a, { ...daily, ...bad })).rejects.toMatchObject({ status: 422 });
    }
    for (let n = 1; n < MEDICINES_MAX; n++) await add(a);
    await expect(add(a)).rejects.toMatchObject({ status: 409 });
  });
});

describe.skipIf(!run)("medicine reminders", () => {
  it("a daily one sends one push per dose, at the owner's time, and no email", async () => {
    const c = await customer("Kaia", { app: true });
    await add(c);
    await queue(c, at("2026-05-01", "07:59"));
    expect(await reminders(c)).toHaveLength(0);
    const now = at("2026-05-01", "08:04");
    for (let i = 0; i < 3; i++) await queue(c, new Date(now.getTime() + i * 600_000));
    expect((await reminders(c)).map((r) => r.channel)).toEqual(["push"]);
    const sent = await deliver(c, now);
    expect(sent.push).toMatchObject([{ title: "Kaia's Apoquel is due", body: "1 tablet, due at 8:00 AM.", data: { path: `/v2/plan/log?pet=${c.pet.id}` } }]);
    await queue(c, at("2026-05-01", "20:01"));
    expect(await reminders(c)).toHaveLength(2);
    expect((await getPetLog(c.ctx, c.pet.id)).count).toBe(0); // never logged by itself
  });

  it("a monthly one emails too, and medicines due together share one message", async () => {
    const c = await customer("Kaia", { app: true });
    await add(c, monthly);
    await add(c, { ...monthly, name: "NexGard" });
    const now = at("2026-06-01", "08:01");
    await queue(c, now);
    const sent = await deliver(c, now);
    expect([sent.push.length, sent.email.length]).toEqual([1, 1]);
    expect(sent.push[0]!.body).toBe("Heartgard and NexGard.");
    expect(sent.email[0]!.text).toContain("Kaia: NexGard. 1 chew, due at 8:00 AM");
  });

  it("isn't queued when the dose is given, the medicine is stopped, it's off, or it's hours late", async () => {
    const now = at("2026-05-01", "08:01");
    const c = await customer("Kaia", { app: true });
    const { id } = await add(c);
    await giveDose(c.ctx, id, { day: "2026-05-01", time: "08:00" }, at("2026-05-01", "07:00"));
    await queue(c, now);
    await stopMedicine(c.ctx, id);
    await queue(c, at("2026-05-01", "20:01"));
    expect(await reminders(c)).toHaveLength(0);

    const off = await customer("Bo", { app: true });
    await add(off);
    await updateNotificationSettings(off.ctx, { medicineReminders: false });
    await queue(off, now);
    await updateNotificationSettings(off.ctx, { medicineReminders: true });
    await queue(off, at("2026-05-01", "12:00"));
    await queueMedicineReminders({ now, env: { APP_V2: "off" }, customerId: off.ctx.customerId });
    expect(await reminders(off)).toHaveLength(0);
  });

  it("isn't sent when something changed after it was queued", async () => {
    const now = at("2026-06-01", "08:01");
    const changes: Record<string, (c: Customer, id: string) => Promise<unknown>> = {
      given: (c, id) => giveDose(c.ctx, id, { day: "2026-06-01", time: "08:00" }, now),
      stopped: (c, id) => stopMedicine(c.ctx, id, now),
      moved: (c, id) => updateMedicine(c.ctx, id, { ...monthly, times: ["18:00"] }, now),
      petRemoved: (c) => deleteMyPet(c.ctx, c.pet.id),
      accountDeleted: (c) => deleteMyAccount(c.ctx, { confirm: "DELETE" }),
      turnedOff: (c) => updateNotificationSettings(c.ctx, { medicineReminders: false }),
    };
    for (const [why, change] of Object.entries(changes)) {
      const c = await customer("Kaia", { app: true });
      const { id } = await add(c, monthly);
      await queue(c, now);
      expect(await reminders(c), why).toHaveLength(2);
      await change(c, id);
      const sent = await deliver(c, now);
      expect([sent.push.length, sent.email.length], why).toEqual([0, 0]);
      expect((await reminders(c)).every((r) => r.status === "skipped"), why).toBe(true);
    }
  });

  it("doesn't remind again when a given dose is taken off the log", async () => {
    const c = await customer("Kaia", { app: true });
    const { id } = await add(c);
    const now = at("2026-05-01", "08:01");
    await queue(c, now);
    await giveDose(c.ctx, id, { day: "2026-05-01", time: "08:00" }, now);
    await deletePetLog(c.ctx, (await getPetLog(c.ctx, c.pet.id)).entries[0]!.id);
    await queue(c, new Date(now.getTime() + 600_000));
    expect(await reminders(c)).toHaveLength(1);
  });
});
