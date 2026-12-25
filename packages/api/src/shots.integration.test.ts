/**
 * Shots, shot reminders and pet records against a real database. Run with:
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Ids are random, so it can run repeatedly without reseeding.
 */
import { randomInt } from "node:crypto";
import { describe, expect, it } from "vitest";
import { and, eq, getDb, schema as s } from "@petwealth/db";
import { PET_DOCUMENT_MAX_BYTES, PET_RECORDS_MAX, addDays, planDay } from "@petwealth/domain";
import { TestEmailSender } from "@petwealth/integrations/email";
import { TestPushSender } from "@petwealth/integrations/push";
import type { CustomerContext } from "./context";
import { updateNotificationSettings } from "./services/notification-settings";
import { deliverQueuedEmails } from "./services/notifications";
import { addMyPetRecord, deleteMyPetRecord, getMyPetRecordFile, listMyPetRecords } from "./services/pet-records";
import { addPetLog, deletePetLog, getPetLog, getPetLogHistory } from "./services/plan";
import { deleteMyPet } from "./services/portal";
import { deliverQueuedPushes } from "./services/push";
import { queueShotReminders } from "./services/shots";

const run = process.env.RUN_DB_TESTS === "1";
const env = { APP_V2: "all" };
const dataUrl = (type: string, content: Buffer | string) => `data:${type};base64,${Buffer.from(content as string).toString("base64")}`;
const PDF = dataUrl("application/pdf", "%PDF-1.4 test certificate");
const PNG = dataUrl("image/png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]));

async function customer(name = "Kaia", opts: { species?: "dog" | "cat"; app?: boolean } = {}) {
  const db = getDb();
  const email = `shots.${randomInt(1e9)}@example.com`;
  const [c] = await db.insert(s.customers).values({ email, firstName: "Sam" }).returning();
  const [pet] = await db.insert(s.pets).values({ customerId: c!.id, name, species: opts.species ?? "dog" }).returning();
  if (opts.app) await db.insert(s.pushTokens).values({ customerId: c!.id, token: `ExponentPushToken[shots${randomInt(1e9)}]`, platform: "ios", appVersion: "1.0.2" });
  const ctx: CustomerContext = { kind: "customer", customerId: c!.id, email, needsOnboarding: false };
  return { ctx, pet: pet! };
}

const reminders = (customerId: string) => getDb().select().from(s.notifications).where(and(eq(s.notifications.customerId, customerId), eq(s.notifications.template, "shot_reminder")));

describe.skipIf(!run)("logging a shot", () => {
  it("saves the shot, its next date and its paperwork, which shows on the profile too", async () => {
    const { ctx, pet } = await customer();
    const today = planDay();
    await addPetLog(ctx, { petId: pet.id, kind: "shot", shotType: "rabies", day: "2024-05-01", nextDueOn: "2027-05-01", note: "Lot 12", document: PDF });

    const log = await getPetLog(ctx, pet.id);
    expect(log.species).toBe("dog");
    expect(log.entries[0]).toMatchObject({ kind: "shot", label: "Rabies shot", day: "2024-05-01", note: "Lot 12", shot: { nextDueOn: "2027-05-01", replaced: false } });
    const [record] = await listMyPetRecords(ctx, pet.id);
    expect(record).toMatchObject({ kind: "shot_record", title: "Rabies shot", onLog: true, url: log.entries[0]!.document!.url });

    // A newer rabies shot replaces it; a different shot doesn't.
    await addPetLog(ctx, { petId: pet.id, kind: "shot", shotType: "rabies", day: today });
    await addPetLog(ctx, { petId: pet.id, kind: "shot", shotType: "other", shotName: "Cytopoint" });
    const all = (await getPetLogHistory(ctx, pet.id)).entries;
    expect(all.map((e) => [e.label, e.shot?.replaced])).toEqual([["Cytopoint shot", false], ["Rabies shot", false], ["Rabies shot", true]]);

    // Deleting the entry deletes its paperwork.
    await deletePetLog(ctx, all[2]!.id);
    expect(await listMyPetRecords(ctx, pet.id)).toEqual([]);
    await expect(getMyPetRecordFile(ctx, record!.id)).rejects.toMatchObject({ status: 404 });
  });

  it("refuses a shot that doesn't make sense, and saves nothing", async () => {
    const { ctx, pet } = await customer("Miso", { species: "cat" });
    const shot = (extra: object) => addPetLog(ctx, { petId: pet.id, kind: "shot", shotType: "rabies", ...extra });
    await expect(shot({ shotType: "dhpp" })).rejects.toMatchObject({ status: 422 }); // a dog's shot
    await expect(shot({ shotType: "other" })).rejects.toMatchObject({ status: 422 });
    await expect(shot({ day: addDays(planDay(), 1) })).rejects.toMatchObject({ status: 422 });
    await expect(shot({ day: "2026-01-01", nextDueOn: "2026-01-01" })).rejects.toMatchObject({ status: 422 });
    await expect(shot({ document: dataUrl("text/html", "<script>") })).rejects.toThrow();
    await expect(shot({ document: dataUrl("application/pdf", "<script>") })).rejects.toMatchObject({ status: 422 });
    expect((await getPetLog(ctx, pet.id)).count).toBe(0);
  });

  it("logs shaking like any other symptom", async () => {
    const { ctx, pet } = await customer();
    await addPetLog(ctx, { petId: pet.id, kind: "symptom", symptom: "shaking" });
    expect((await getPetLog(ctx, pet.id)).entries[0]).toMatchObject({ kind: "symptom", symptom: "shaking", label: "Shaking", shot: null, document: null });
  });
});

describe.skipIf(!run)("pet records", () => {
  it("adds, opens and deletes a record, for the owner only", async () => {
    const a = await customer();
    const b = await customer("Bo");
    const record = await addMyPetRecord(a.ctx, a.pet.id, { kind: "certification", title: " Therapy dog ", document: PDF });
    await addMyPetRecord(a.ctx, a.pet.id, { kind: "insurance", document: PNG });
    expect((await listMyPetRecords(a.ctx, a.pet.id)).map((r) => r.title)).toEqual(["Insurance", "Therapy dog"]);
    const file = await getMyPetRecordFile(a.ctx, record.id);
    expect(file).toMatchObject({ mimeType: "application/pdf", fileName: "Therapy-dog.pdf" });
    expect(file.content.toString()).toBe("%PDF-1.4 test certificate");

    for (const attempt of [
      () => getMyPetRecordFile(b.ctx, record.id),
      () => deleteMyPetRecord(b.ctx, record.id),
      () => listMyPetRecords(b.ctx, a.pet.id),
      () => addMyPetRecord(b.ctx, a.pet.id, { kind: "other", document: PDF }),
      () => addPetLog(b.ctx, { petId: a.pet.id, kind: "shot", shotType: "rabies", document: PDF }),
      () => getMyPetRecordFile(a.ctx, "not-an-id"),
    ]) {
      await expect(attempt()).rejects.toMatchObject({ status: 404 });
    }

    await deleteMyPetRecord(a.ctx, record.id);
    await expect(getMyPetRecordFile(a.ctx, record.id)).rejects.toMatchObject({ status: 404 });
    expect(await getDb().select().from(s.petRecordFiles).where(eq(s.petRecordFiles.recordId, record.id))).toHaveLength(0);
  });

  it("checks the type, the content, the size and how many there are", async () => {
    const { ctx, pet } = await customer();
    const add = (document: string, kind = "other") => addMyPetRecord(ctx, pet.id, { kind, document });
    await expect(add(dataUrl("image/svg+xml", "<svg/>"))).rejects.toThrow();
    await expect(add(dataUrl("image/jpeg", "not a photo"))).rejects.toMatchObject({ status: 422 });
    await expect(add(dataUrl("application/pdf", Buffer.concat([Buffer.from("%PDF-1.4"), Buffer.alloc(PET_DOCUMENT_MAX_BYTES)])))).rejects.toThrow();
    await expect(add(PDF, "passport")).rejects.toThrow();
    await getDb().insert(s.petRecords).values(Array.from({ length: PET_RECORDS_MAX }, () => ({ customerId: ctx.customerId, petId: pet.id, kind: "other" as const, title: "x", mimeType: "image/png", sizeBytes: 1 })));
    await expect(add(PDF)).rejects.toMatchObject({ status: 409 });
  });
});

describe.skipIf(!run)("shot reminders", () => {
  const now = new Date(); // delivery reads the clock
  const today = planDay(now);
  const soon = addDays(today, 10);
  const given = addDays(today, -300);
  const shot = (c: Awaited<ReturnType<typeof customer>>, shotType: string, nextDueOn: string | undefined, day = given) => addPetLog(c.ctx, { petId: c.pet.id, kind: "shot", shotType, day, nextDueOn }, now);
  const queue = () => queueShotReminders({ now, env });

  it("sends one push and one email for the shots due together, once", async () => {
    const c = await customer("Kaia", { app: true });
    await shot(c, "rabies", soon);
    await shot(c, "dhpp", addDays(today, 5));
    await shot(c, "lyme", addDays(today, 60)); // not yet
    await shot(c, "bordetella", addDays(today, -1)); // already past
    await queueShotReminders({ now, env: { APP_V2: "off" } });
    expect(await reminders(c.ctx.customerId)).toHaveLength(0);
    await queue();
    await queue();
    const rows = await reminders(c.ctx.customerId);
    expect(rows.map((r) => r.channel).sort()).toEqual(["email", "email", "push", "push"]);

    const ids = rows.map((r) => r.id);
    const push = new TestPushSender();
    await deliverQueuedPushes({ sender: push, ids });
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0]).toMatchObject({ title: "Shots coming up for Kaia", data: { path: `/v2/plan/log?pet=${c.pet.id}` } });
    const email = new TestEmailSender();
    await deliverQueuedEmails({ sender: email, ids });
    expect(email.sent).toHaveLength(1);
    expect(email.sent[0]!.text).toContain("Kaia: DHPP shot");
    expect(email.sent[0]!.text).toContain("Kaia: Rabies shot");
    expect(email.sent[0]!.text).not.toMatch(/Lyme|Bordetella/);
  });

  it("starts a month before the due day", async () => {
    const c = await customer();
    await addPetLog(c.ctx, { petId: c.pet.id, kind: "shot", shotType: "rabies", day: "2026-01-24", nextDueOn: "2027-01-24" }, new Date("2026-12-01T17:00:00Z"));
    await queueShotReminders({ now: new Date("2026-12-23T15:00:00Z"), env });
    expect(await reminders(c.ctx.customerId)).toHaveLength(0);
    await queueShotReminders({ now: new Date("2026-12-24T15:00:00Z"), env });
    expect((await reminders(c.ctx.customerId)).map((r) => r.channel)).toEqual(["email"]); // no app, so no push
  });

  it("doesn't queue or send for a replaced or deleted shot, or a removed pet", async () => {
    const replaced = await customer("Replaced");
    await shot(replaced, "rabies", soon);
    await shot(replaced, "rabies", undefined, today);
    await queue();
    expect(await reminders(replaced.ctx.customerId)).toHaveLength(0);

    const after: Record<string, (c: Awaited<ReturnType<typeof customer>>, logId: string) => Promise<unknown>> = {
      replaced: (c) => shot(c, "rabies", addDays(today, 365), today),
      deleted: (c, logId) => deletePetLog(c.ctx, logId),
      petRemoved: (c) => deleteMyPet(c.ctx, c.pet.id),
      turnedOff: (c) => updateNotificationSettings(c.ctx, { shotReminders: false }),
    };
    for (const change of Object.values(after)) {
      const c = await customer("Bo", { app: true });
      const { id } = await shot(c, "rabies", soon);
      await queue();
      await change(c, id);
      const ids = (await reminders(c.ctx.customerId)).map((r) => r.id);
      expect(ids).toHaveLength(2);
      const [push, email] = [new TestPushSender(), new TestEmailSender()];
      await deliverQueuedPushes({ sender: push, ids });
      await deliverQueuedEmails({ sender: email, ids });
      expect([push.sent.length, email.sent.length]).toEqual([0, 0]);
      expect((await reminders(c.ctx.customerId)).every((r) => r.status === "skipped")).toBe(true);
    }
  });

  it("reminds once per due date even when the shot is logged again, and again for a new date", async () => {
    const c = await customer();
    const { id } = await shot(c, "rabies", soon);
    await queue();
    await deletePetLog(c.ctx, id);
    const again = await shot(c, "rabies", soon);
    await queue();
    expect(await reminders(c.ctx.customerId)).toHaveLength(1);
    await deletePetLog(c.ctx, again.id);
    await shot(c, "rabies", addDays(today, 12));
    await queue();
    expect(await reminders(c.ctx.customerId)).toHaveLength(2);
  });

  it("waits while turned off, and sends once turned back on", async () => {
    const c = await customer();
    await shot(c, "rabies", soon);
    await updateNotificationSettings(c.ctx, { shotReminders: false });
    await queue();
    expect(await reminders(c.ctx.customerId)).toHaveLength(0);
    await updateNotificationSettings(c.ctx, { shotReminders: true });
    await queue();
    expect(await reminders(c.ctx.customerId)).toHaveLength(1);
  });
});
