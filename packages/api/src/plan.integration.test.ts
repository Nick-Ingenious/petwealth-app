/**
 * The v2 Plan screen against a real database. Run with:
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Ids are random, so it can run repeatedly without reseeding.
 */
import { randomInt } from "node:crypto";
import { describe, expect, it } from "vitest";
import { and, eq, getDb, schema as s } from "@petwealth/db";
import { addDays, planDay, type Panel, type TargetResult } from "@petwealth/domain";
import { TestPushSender } from "@petwealth/integrations/push";
import type { CustomerContext } from "./context";
import { addPetLog, deletePetLog, getAppV2Plan, getPetLog, getPetLogHistory, getPetLogPhoto, myResultNextSteps, queueLogReminders, setBrushed, setPlanItemChecked } from "./services/plan";
import { deliverQueuedPushes } from "./services/push";
import { freshKitCode } from "./test-kit-codes";

const run = process.env.RUN_DB_TESTS === "1";
// Mid-afternoon in New York, so "today" is the same day in UTC and in the lab's zone.
const NOW = new Date("2026-12-14T19:00:00Z");
const TODAY = "2026-12-14";

async function customerWithPet(name = "Kaia") {
  const db = getDb();
  const email = `plan.${randomInt(1e9)}@example.com`;
  const [c] = await db.insert(s.customers).values({ email, firstName: "Sam" }).returning();
  const [pet] = await db.insert(s.pets).values({ customerId: c!.id, name, species: "dog" }).returning();
  const ctx: CustomerContext = { kind: "customer", customerId: c!.id, email, needsOnboarding: false };
  return { ctx, pet: pet! };
}

const target = (name: string, call: TargetResult["call"]): TargetResult => ({ labCode: name, name, cq: call === "detected" ? 28 : null, ampStatus: call === "detected" ? "Amp" : "No Amp", call, wells: [] });

/** A completed kit with a released result: `detected` targets found out of `tested`. */
async function releasedResult(ctx: CustomerContext, petId: string, panel: Panel, detected: number, tested = 10, releasedAt = new Date("2026-12-06T15:00:00Z")) {
  const db = getDb();
  const [kit] = await db
    .insert(s.kits)
    .values({ code: await freshKitCode("dog", panel), customerId: ctx.customerId, petId, species: "dog", panel, status: "completed", statusChangedAt: releasedAt })
    .returning();
  const targets = Array.from({ length: tested }, (_, i) => target(`T${i}`, i < detected ? "detected" : "not_detected"));
  const [result] = await db
    .insert(s.labResults)
    .values({ kitId: kit!.id, status: "released", healthStatus: detected ? "needs_attention" : "clean", raw: {}, targets, reportedAt: releasedAt, releasedAt })
    .returning();
  return { kit: kit!, result: result! };
}

describe.skipIf(!run)("v2 plan", () => {
  it("builds the plan from results, and ticks items off per pet", async () => {
    const { ctx, pet } = await customerWithPet();
    const { kit } = await releasedResult(ctx, pet.id, "oral", 2, 10);
    await releasedResult(ctx, pet.id, "fecal", 0, 28);

    let plan = await getAppV2Plan(ctx, pet.id, NOW);
    expect(plan.pet?.name).toBe("Kaia");
    expect(plan.eyebrow).toBe("December 2026");
    expect(plan.stats).toEqual({ testsDone: 2, toReview: 2, stepsDone: 0, stepsTotal: 4 });
    expect(plan.items.map((i) => i.title)).toEqual(["Read Kaia's results", "Share these results with your vet", "Start a brushing routine", "Recheck in 6 months"]);
    expect(plan.timeline[0]).toMatchObject({ state: "done", when: "Dec 6, 2026", title: "Fecal and oral tests", body: "Oral: 2 findings. Fecal: all clear." });
    expect(plan.timeline.find((st) => st.state === "now")).toMatchObject({ title: "Action plan", body: "Read Kaia's results" });
    expect(plan.timeline.at(-1)).toMatchObject({ state: "next", title: "Test again", when: "June 2027" });

    await setPlanItemChecked(ctx, { petId: pet.id, itemKey: `${kit.code}:read`, checked: true });
    await setPlanItemChecked(ctx, { petId: pet.id, itemKey: `${kit.code}:read`, checked: true }); // twice is once
    plan = await getAppV2Plan(ctx, pet.id, NOW);
    expect(plan.stats.stepsDone).toBe(1);
    expect(plan.items[0]!.done).toBe(true);
    expect(plan.timeline.find((st) => st.state === "now")?.body).toBe("Share these results with your vet");

    await setPlanItemChecked(ctx, { petId: pet.id, itemKey: `${kit.code}:read`, checked: false });
    expect((await getAppV2Plan(ctx, pet.id, NOW)).stats.stepsDone).toBe(0);

    await expect(setPlanItemChecked(ctx, { petId: pet.id, itemKey: "PW-NOPE:read", checked: true })).rejects.toMatchObject({ status: 422 });
  });

  it("uses the approved AI summary's next steps, never a draft", async () => {
    const { ctx, pet } = await customerWithPet();
    const { result, kit } = await releasedResult(ctx, pet.id, "oral", 1);
    const content = { summary: "x", findings: [], nextSteps: ["Book a dental check with your vet"], vetUrgency: "soon", vetReason: "x" };
    const [draft] = await getDb().insert(s.aiReports).values({ labResultId: result.id, version: 1, model: "test", content }).returning();
    expect((await getAppV2Plan(ctx, pet.id, NOW)).items.map((i) => i.title)).toContain("Start a brushing routine");

    await getDb().update(s.aiReports).set({ reviewedAt: new Date() }).where(eq(s.aiReports.id, draft!.id));
    const plan = await getAppV2Plan(ctx, pet.id, NOW);
    expect(plan.items.map((i) => i.key)).toEqual([`${kit.code}:read`, `${kit.code}:ai:book-a-dental-check-with-your-vet`]);
  });

  it("shows a member's year: month 6 kit and renewal", async () => {
    const { ctx, pet } = await customerWithPet();
    await releasedResult(ctx, pet.id, "oral", 0);
    await getDb()
      .insert(s.memberships)
      .values({
        customerId: ctx.customerId,
        petId: pet.id,
        plan: "complete",
        species: "dog",
        startedAt: new Date("2026-10-01T15:00:00Z"),
        currentPeriodStart: new Date("2026-10-01T15:00:00Z"),
        renewsAt: new Date("2027-10-01T15:00:00Z"),
        shopifyOrderId: `plan-${randomInt(1e9)}`,
        lastShopifyOrderId: "x",
      });
    const plan = await getAppV2Plan(ctx, pet.id, NOW);
    expect(plan.eyebrow).toBe("December 2026 · Month 3 of 12");
    expect(plan.items).toEqual([]);
    expect(plan.timeline.slice(-2)).toMatchObject([
      { state: "next", when: "April 2027", title: "Follow-up fecal test", body: "Month 6 · included" },
      { state: "next", when: "October 2027", title: "Renews" },
    ]);
  });

  it("points a member's oral recheck to the included month 6 kit, and it can be ticked", async () => {
    const { ctx, pet } = await customerWithPet();
    await releasedResult(ctx, pet.id, "oral", 2);
    await getDb()
      .insert(s.memberships)
      .values({
        customerId: ctx.customerId,
        petId: pet.id,
        plan: "complete",
        species: "dog",
        startedAt: new Date("2026-10-01T15:00:00Z"),
        currentPeriodStart: new Date("2026-10-01T15:00:00Z"),
        renewsAt: new Date("2027-10-01T15:00:00Z"),
        shopifyOrderId: `plan-${randomInt(1e9)}`,
        lastShopifyOrderId: "x",
      });
    const plan = await getAppV2Plan(ctx, pet.id, NOW);
    expect(plan.items.map((i) => i.title)).toEqual(["Read Kaia's results", "Share these results with your vet", "Start a brushing routine", "Month 6 oral test"]);
    expect(plan.items.at(-1)!.body).toMatch(/included in the membership\. Nothing to buy\.$/);
    expect(plan.timeline.find((st) => st.title === "Follow-up oral test")).toMatchObject({ when: "April 2027" });

    await setPlanItemChecked(ctx, { petId: pet.id, itemKey: plan.items.at(-1)!.key, checked: true });
    expect((await getAppV2Plan(ctx, pet.id, NOW)).items.at(-1)!.done).toBe(true);
  });

  it("points a member's result screen recheck to the month 6 kit, and only for their own kit", async () => {
    const { ctx, pet } = await customerWithPet();
    const { kit } = await releasedResult(ctx, pet.id, "oral", 2);
    const plain = await myResultNextSteps(ctx, kit.code!, "oral", 2);
    expect(plain.at(-1)!.title).not.toMatch(/Month 6/);

    await getDb().insert(s.memberships).values({
      customerId: ctx.customerId,
      petId: pet.id,
      plan: "complete",
      species: "dog",
      startedAt: new Date("2026-10-01T15:00:00Z"),
      currentPeriodStart: new Date("2026-10-01T15:00:00Z"),
      renewsAt: new Date("2027-10-01T15:00:00Z"),
      shopifyOrderId: `result-${randomInt(1e9)}`,
      lastShopifyOrderId: "x",
    });
    const steps = await myResultNextSteps(ctx, kit.code!, "oral", 2);
    expect(steps.map((st) => st.title)).toEqual([...plain.slice(0, -1).map((st) => st.title), "Month 6 oral test"]);
    // All clear: nothing to recheck, so the plain steps.
    expect(await myResultNextSteps(ctx, kit.code!, "oral", 0)).toEqual(await myResultNextSteps((await customerWithPet()).ctx, kit.code!, "oral", 0));
    // Someone else's kit code gets the plain steps.
    expect(await myResultNextSteps((await customerWithPet()).ctx, kit.code!, "oral", 2)).toEqual(plain);
  });

  it("logs brushing once a day and counts the streak", async () => {
    const { ctx, pet } = await customerWithPet();
    for (const day of [addDays(TODAY, -2), addDays(TODAY, -1)]) await setBrushed(ctx, { petId: pet.id, day, brushed: true }, NOW);
    expect((await getAppV2Plan(ctx, pet.id, NOW)).log?.brush).toEqual({ current: 2, brushedToday: false });

    await setBrushed(ctx, { petId: pet.id, brushed: true }, NOW);
    await setBrushed(ctx, { petId: pet.id, brushed: true }, NOW); // twice is once
    expect((await getPetLog(ctx, pet.id, NOW)).brush).toEqual({ current: 3, brushedToday: true });
    expect(await getDb().select().from(s.petLogs).where(and(eq(s.petLogs.petId, pet.id), eq(s.petLogs.day, TODAY)))).toHaveLength(1);

    // Taking back today's brush.
    await setBrushed(ctx, { petId: pet.id, brushed: false }, NOW);
    expect((await getPetLog(ctx, pet.id, NOW)).brush).toEqual({ current: 2, brushedToday: false });

    await expect(setBrushed(ctx, { petId: pet.id, day: addDays(TODAY, -7), brushed: true }, NOW)).rejects.toMatchObject({ status: 422 });
    await expect(setBrushed(ctx, { petId: pet.id, day: addDays(TODAY, 1), brushed: true }, NOW)).rejects.toMatchObject({ status: 422 });
  });

  it("puts brushing on the log like any other entry, once a day", async () => {
    const { ctx, pet } = await customerWithPet();
    const { id } = await addPetLog(ctx, { petId: pet.id, kind: "brush", note: " New toothpaste " }, NOW);
    const log = await getPetLog(ctx, pet.id, NOW);
    expect(log).toMatchObject({ count: 1, brush: { current: 1, brushedToday: true } });
    expect(log.entries).toMatchObject([{ id, kind: "brush", day: TODAY, label: "Brushed teeth", note: "New toothpaste" }]);
    await expect(addPetLog(ctx, { petId: pet.id, kind: "brush" }, NOW)).rejects.toMatchObject({ status: 422 });

    // One logged with a tap in an older app shows too, and either can be removed.
    await setBrushed(ctx, { petId: pet.id, day: addDays(TODAY, -1), brushed: true }, NOW);
    expect((await getPetLogHistory(ctx, pet.id, NOW)).entries.map((e) => e.label)).toEqual(["Brushed teeth", "Brushed teeth"]);
    await deletePetLog(ctx, id);
    expect(await getPetLog(ctx, pet.id, NOW)).toMatchObject({ count: 1, brush: { current: 1, brushedToday: false } });
  });

  it("keeps the log card short and the full log whole", async () => {
    const { ctx, pet } = await customerWithPet();
    for (let i = 0; i < 5; i++) await addPetLog(ctx, { petId: pet.id, kind: "note", note: `Note ${i}`, day: addDays(TODAY, -i) }, NOW);

    const card = await getPetLog(ctx, pet.id, NOW);
    expect(card.count).toBe(5);
    expect(card.entries.map((e) => e.note)).toEqual(["Note 0", "Note 1", "Note 2"]);

    const all = await getPetLogHistory(ctx, pet.id, NOW);
    expect(all).toMatchObject({ petId: pet.id, petName: "Kaia", count: 5 });
    expect(all.entries.map((e) => e.note)).toEqual(["Note 0", "Note 1", "Note 2", "Note 3", "Note 4"]);

    const other = await customerWithPet("Milo");
    await expect(getPetLogHistory(other.ctx, pet.id, NOW)).rejects.toMatchObject({ status: 404 });
  });

  it("logs symptoms and notes, newest first, and deletes them", async () => {
    const { ctx, pet } = await customerWithPet();
    await addPetLog(ctx, { petId: pet.id, kind: "symptom", symptom: "bleeding_gums", note: "A little on the toy", day: addDays(TODAY, -1) }, NOW);
    const { id } = await addPetLog(ctx, { petId: pet.id, kind: "note", note: "  Switched to a softer brush  " }, NOW);

    const plan = await getAppV2Plan(ctx, pet.id, NOW);
    expect(plan.log?.count).toBe(2);
    expect(plan.log?.entries).toMatchObject([
      { id, kind: "note", day: TODAY, label: "Note", note: "Switched to a softer brush" },
      { kind: "symptom", day: addDays(TODAY, -1), symptom: "bleeding_gums", label: "Bleeding gums", note: "A little on the toy" },
    ]);

    await expect(addPetLog(ctx, { petId: pet.id, kind: "symptom", symptom: "made_up" }, NOW)).rejects.toMatchObject({ status: 422 });
    await expect(addPetLog(ctx, { petId: pet.id, kind: "note", note: "   " }, NOW)).rejects.toMatchObject({ status: 422 });
    await expect(addPetLog(ctx, { petId: pet.id, kind: "note", note: "x".repeat(501) }, NOW)).rejects.toMatchObject({ status: 422 });

    await deletePetLog(ctx, id);
    expect((await getPetLog(ctx, pet.id, NOW)).entries).toHaveLength(1);
    await expect(deletePetLog(ctx, id)).rejects.toMatchObject({ status: 404 });
  });

  it("keeps a photo with a log entry, for its owner only, until the entry is removed", async () => {
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
    const { ctx, pet } = await customerWithPet();
    const other = await customerWithPet("Miso");
    const { id } = await addPetLog(ctx, { petId: pet.id, kind: "symptom", symptom: "bleeding_gums", photo: png }, NOW);
    await addPetLog(ctx, { petId: pet.id, kind: "symptom", symptom: "bad_breath", photo: "", day: addDays(TODAY, -1) }, NOW);

    const card = await getPetLog(ctx, pet.id, NOW);
    expect(card.entries.map((e) => e.photoUrl)).toEqual([`/api/pet-logs/${id}/photo`, null]);
    const photo = await getPetLogPhoto(ctx, id);
    expect(photo.mimeType).toBe("image/png");
    expect(photo.content.toString("base64")).toBe(png.split(",")[1]);
    await expect(getPetLogPhoto(other.ctx, id)).rejects.toMatchObject({ status: 404 });
    await expect(getPetLogPhoto(ctx, "nope")).rejects.toMatchObject({ status: 404 });

    // A file that isn't a photo saves nothing.
    await expect(addPetLog(ctx, { petId: pet.id, kind: "symptom", symptom: "vomiting", photo: "data:text/html;base64,PGgxPg==" }, NOW)).rejects.toThrow();
    expect((await getPetLog(ctx, pet.id, NOW)).count).toBe(2);

    await deletePetLog(ctx, id);
    expect(await getDb().select().from(s.petLogPhotos).where(eq(s.petLogPhotos.logId, id))).toHaveLength(0);
  });

  it("keeps each customer to their own pets", async () => {
    const a = await customerWithPet();
    const b = await customerWithPet("Miso");
    await expect(setBrushed(b.ctx, { petId: a.pet.id, brushed: true }, NOW)).rejects.toMatchObject({ status: 404 });
    await expect(addPetLog(b.ctx, { petId: a.pet.id, kind: "note", note: "hi" }, NOW)).rejects.toMatchObject({ status: 404 });
    const { id } = await addPetLog(a.ctx, { petId: a.pet.id, kind: "note", note: "mine" }, NOW);
    await expect(deletePetLog(b.ctx, id)).rejects.toMatchObject({ status: 404 });
    await expect(getPetLog(b.ctx, a.pet.id, NOW)).rejects.toMatchObject({ status: 404 });
    // Asking for someone else's pet shows your own instead.
    expect((await getAppV2Plan(b.ctx, a.pet.id, NOW)).pet?.id).toBe(b.pet.id);
  });

  it("sends one evening log reminder to people who log, only to v2 customers with the app", async () => {
    const env = { APP_V2: "all" };
    const now = new Date(); // queueing and delivery read the clock
    const today = planDay(now);
    const withApp = async (name: string, appVersion: string | null = "1.0.2") => {
      const c = await customerWithPet(name);
      await getDb().insert(s.pushTokens).values({ customerId: c.ctx.customerId, token: `ExponentPushToken[plan${randomInt(1e9)}]`, platform: "ios", appVersion });
      return c;
    };
    const { ctx, pet } = await withApp("Kaia");
    await addPetLog(ctx, { petId: pet.id, kind: "symptom", symptom: "bad_breath", day: addDays(today, -3) }, now);

    const mine = (customerId: string) =>
      getDb().select().from(s.notifications).where(and(eq(s.notifications.customerId, customerId), eq(s.notifications.template, "log_reminder")));

    // Nobody while the flag is off.
    await queueLogReminders({ now, env: { APP_V2: "off" } });
    expect(await mine(ctx.customerId)).toHaveLength(0);

    await queueLogReminders({ now, env });
    await queueLogReminders({ now, env }); // once a day
    const rows = await mine(ctx.customerId);
    expect(rows).toHaveLength(1);

    const sender = new TestPushSender();
    await deliverQueuedPushes({ sender, ids: rows.map((r) => r.id) });
    expect(sender.sent[0]).toMatchObject({ title: "Anything new with Kaia?", body: "Log poop, gums, coughing or brushing in a few taps.", data: { path: `/v2/plan?pet=${pet.id}` } });

    // Logging anything (a brush counts) after queueing cancels the push at send time.
    const other = await withApp("Miso");
    await setBrushed(other.ctx, { petId: other.pet.id, day: addDays(today, -1), brushed: true }, now);
    await queueLogReminders({ now, env });
    await setBrushed(other.ctx, { petId: other.pet.id, brushed: true }, now);
    const [queued] = await mine(other.ctx.customerId);
    expect((await deliverQueuedPushes({ sender: new TestPushSender(), ids: [queued!.id] })).skipped).toBe(1);

    // Never logged, or not in the last two weeks: no nudge.
    const quiet = await withApp("Pip");
    await addPetLog(quiet.ctx, { petId: quiet.pet.id, kind: "note", note: "old", day: addDays(today, -6) }, now);
    await getDb().update(s.petLogs).set({ day: addDays(today, -20) }).where(eq(s.petLogs.petId, quiet.pet.id));
    const never = await withApp("Bo");
    await queueLogReminders({ now, env });
    expect(await mine(quiet.ctx.customerId)).toHaveLength(0);
    expect(await mine(never.ctx.customerId)).toHaveLength(0);

    // No device, no reminder.
    const noApp = await customerWithPet("Rex");
    await addPetLog(noApp.ctx, { petId: noApp.pet.id, kind: "note", note: "hi", day: addDays(today, -1) }, now);
    await queueLogReminders({ now, env });
    expect(await mine(noApp.ctx.customerId)).toHaveLength(0);

    // Only an older app (1.0.1, no Plan screen): no reminder.
    const oldApp = await withApp("Ziggy", "1.0.1");
    await addPetLog(oldApp.ctx, { petId: oldApp.pet.id, kind: "note", note: "from the web", day: addDays(today, -1) }, now);
    await queueLogReminders({ now, env });
    expect(await mine(oldApp.ctx.customerId)).toHaveLength(0);
  });
});
