/**
 * The v2 Plan screen ("Kaia's health journey"), behind the APP_V2 flag like the rest of v2.
 *
 *   results + memberships ──► getAppV2Plan ──► timeline, stats, action plan, streak, log
 *   tick an item ──► setPlanItemChecked (pet_plan_checks)
 *   brushed / symptom / note ──► setBrushed, addPetLog, deletePetLog (pet_logs)
 *   cron, evening ──► queueBrushReminders ──► push "Brushing time for Kaia?"
 *
 * Every read and write is scoped to `ctx.customerId`. The web page and the mobile app both read
 * through here, so they always show the same plan.
 */
import {
  BRUSH_BACKFILL_DAYS,
  PANELS,
  PET_LOG_NOTE_MAX,
  V2_PANEL_NAME,
  addDays,
  addMonths,
  brushReminderCopy,
  brushStreak,
  isPetSymptom,
  isPlanDay,
  lastDays,
  monthYear,
  newestPerPanel,
  planDay,
  planItems,
  planMonth,
  symptomLabel,
  v2Date,
  v2NextSteps,
  type Panel,
  type PetLogKind,
  type PlanItem,
} from "@petwealth/domain";
import { and, desc, eq, getDb, gte, inArray, ne, schema as s } from "@petwealth/db";
import type { CustomerContext } from "../context";
import { invalid, notFound } from "../errors";
import { latestAiReports } from "./ai-reports";
import { canSeeAppV2, getAppV2Home, type AppV2KitAtHome, type AppV2Pet, type AppV2Result } from "./app-v2";
import { myMemberships, type MyMembership } from "./memberships";
import { queuePush } from "./push";

// ── Shapes ─────────────────────────────────────────────────────────────

export type PlanStepState = "done" | "now" | "next";

export interface PlanStep {
  state: PlanStepState;
  /** "Dec 6, 2026", "Now" or "June 2027". */
  when: string;
  title: string;
  body: string;
  /** Where tapping the step goes, under /v2 (e.g. "/results/PW-ABC123"), when anywhere. */
  link: string | null;
}

export interface PlanLogEntry {
  id: string;
  kind: Exclude<PetLogKind, "brush">;
  day: string;
  symptom: string | null;
  /** "Bleeding gums", or "Note" for a note. */
  label: string;
  note: string | null;
}

export interface AppV2Plan {
  pets: Pick<AppV2Pet, "id" | "name" | "photoUrl">[];
  pet: Pick<AppV2Pet, "id" | "name" | "photoUrl" | "species"> | null;
  /** Today in the lab's time zone, yyyy-mm-dd. */
  today: string;
  /** "December 2026 · Month 3 of 12" for a member, "December 2026" otherwise. */
  eyebrow: string;
  membership: MyMembership | null;
  stats: { testsDone: number; toReview: number; stepsDone: number; stepsTotal: number };
  items: (PlanItem & { done: boolean })[];
  timeline: PlanStep[];
  brush: { current: number; best: number; brushedToday: boolean; week: { day: string; brushed: boolean }[] };
  logs: PlanLogEntry[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── Read ───────────────────────────────────────────────────────────────

async function ownPet(customerId: string, petId: unknown) {
  if (typeof petId !== "string" || !UUID.test(petId)) throw notFound("Pet");
  const pet = await getDb().query.pets.findFirst({ where: and(eq(s.pets.id, petId), eq(s.pets.customerId, customerId)), columns: { id: true, name: true } });
  if (!pet) throw notFound("Pet");
  return pet;
}

/** Approved AI summaries' next steps, by kit code, for the given released results. */
async function aiNextSteps(customerId: string, codes: string[]): Promise<Map<string, string[]>> {
  if (!codes.length) return new Map();
  const rows = await getDb()
    .select({ code: s.kits.code, id: s.labResults.id })
    .from(s.labResults)
    .innerJoin(s.kits, eq(s.kits.id, s.labResults.kitId))
    .where(and(eq(s.kits.customerId, customerId), inArray(s.kits.code, codes), eq(s.labResults.status, "released")))
    .orderBy(desc(s.labResults.releasedAt));
  const byCode = new Map<string, string>();
  for (const r of rows) if (r.code && !byCode.has(r.code)) byCode.set(r.code, r.id);
  const reports = await latestAiReports([...byCode.values()]);
  const out = new Map<string, string[]>();
  for (const [code, id] of byCode) {
    const report = reports.get(id);
    // Only what staff approved reaches the customer.
    if (report?.approved && report.content.nextSteps?.length) out.set(code, report.content.nextSteps);
  }
  return out;
}

/** The pet's checklist: items from its results, each with whether it's been ticked. */
async function petPlanItems(customerId: string, pet: { id: string; name: string }, results: AppV2Result[]) {
  const mine = results.filter((r) => r.petId === pet.id);
  const flagged = newestPerPanel(mine).filter((r) => r.detected > 0);
  const items = planItems(pet.name, mine, v2NextSteps, await aiNextSteps(customerId, flagged.map((r) => r.kitCode)));
  const checks = items.length
    ? await getDb()
        .select({ itemKey: s.petPlanChecks.itemKey })
        .from(s.petPlanChecks)
        .where(and(eq(s.petPlanChecks.petId, pet.id), inArray(s.petPlanChecks.itemKey, items.map((i) => i.key))))
    : [];
  const done = new Set(checks.map((c) => c.itemKey));
  return items.map((i) => ({ ...i, done: done.has(i.key) }));
}

/** "Oral", "Fecal and oral", "Fecal, oral and respiratory". */
const panelList = (panels: Panel[]) => {
  const names = panels.map((p, i) => (i ? V2_PANEL_NAME[p].toLowerCase() : V2_PANEL_NAME[p]));
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
};

/** One timeline step per day of results: "Complete Health Kit" or "Oral test", with what came back. */
function resultSteps(results: AppV2Result[]): PlanStep[] {
  const ready = results.filter((r) => r.status === "ready").sort((a, b) => a.date.localeCompare(b.date));
  const days = new Map<string, AppV2Result[]>();
  for (const r of ready) days.set(v2Date(r.date), [...(days.get(v2Date(r.date)) ?? []), r]);
  return [...days.entries()].map(([when, unsorted]) => {
    // Always fecal, oral, respiratory, whatever order the results came back in.
    const rs = PANELS.flatMap((p) => unsorted.filter((r) => r.panel === p));
    const panels = PANELS.filter((p) => rs.some((r) => r.panel === p));
    const title = panels.length === 3 ? "Complete Health Kit" : `${panelList(panels)} test${panels.length > 1 ? "s" : ""}`;
    const clear = rs.filter((r) => r.detected === 0).map((r) => r.panel);
    const parts = [
      ...rs.filter((r) => r.detected > 0).map((r) => `${V2_PANEL_NAME[r.panel]}: ${r.detected} finding${r.detected === 1 ? "" : "s"}.`),
      ...(clear.length ? [panels.length > 1 ? `${panelList(clear)}: all clear.` : "All clear."] : []),
    ];
    return { state: "done" as const, when, title, body: parts.join(" "), link: rs.length === 1 ? `/results/${rs[0]!.kitCode}` : "/results" };
  });
}

function timelineFor(results: AppV2Result[], kitsAtHome: AppV2KitAtHome[], items: { title: string; done: boolean }[], membership: MyMembership | null): PlanStep[] {
  // The last two days of results are enough history; older ones live on Results.
  const steps: PlanStep[] = resultSteps(results).slice(-2);

  const atLab = results.filter((r) => r.status === "processing");
  for (const r of atLab) steps.push({ state: "now", when: "Now", title: `${V2_PANEL_NAME[r.panel]} test at our lab`, body: "Results on the way", link: `/kits/${r.kitCode}` });
  for (const k of kitsAtHome) {
    const body = k.next === "ship" ? "Ready to mail to our lab" : k.next === "register" ? "Finish registering it" : "Collect the sample when you're ready";
    steps.push({ state: "now", when: "Now", title: `${V2_PANEL_NAME[k.panel]} kit at home`, body, link: `/kits/${k.code}` });
  }
  if (items.length) {
    const open = items.filter((i) => !i.done);
    steps.push(
      open.length
        ? { state: "now", when: "Now", title: "Action plan", body: open[0]!.title, link: null }
        : { state: "done", when: "Done", title: "Action plan", body: `All ${items.length} steps done`, link: null },
    );
  }

  const latest = newestPerPanel(results)[0];
  if (membership) {
    const kit = V2_PANEL_NAME[membership.month6Panel].toLowerCase();
    if (!membership.month6Sent) {
      steps.push({ state: "next", when: monthYear(membership.month6At), title: `Follow-up ${kit} test`, body: "Month 6 · included", link: null });
    } else if (!atLab.length && !kitsAtHome.length) {
      steps.push({ state: "now", when: "Now", title: `Month 6 ${kit} kit`, body: "On its way to you", link: null });
    }
    steps.push({
      state: "next",
      when: monthYear(membership.renewsAt),
      title: "Renews",
      body: membership.plan === "complete" ? "A new Complete Health Kit, to see what's changed" : "Your next test, to see what's changed",
      link: null,
    });
  } else if (latest) {
    steps.push({ state: "next", when: monthYear(addMonths(new Date(latest.date), 6).toISOString()), title: "Test again", body: `See what's changed since ${v2Date(latest.date, false)}`, link: "/shop" });
  } else if (!steps.length) {
    steps.push({ state: "next", when: "Anytime", title: "First test", body: "Fecal, oral or respiratory", link: "/shop" });
  }
  return steps;
}

/** Month N of 12 in the membership year (renewsAt is the end of it). */
function membershipMonth(m: MyMembership, now: Date): number {
  const start = addMonths(new Date(m.renewsAt), -12);
  let month = 1;
  while (month < 12 && addMonths(start, month) <= now) month++;
  return month;
}

/** Everything the Plan screen shows for one pet (the given one, else the one with the newest result). */
export async function getAppV2Plan(ctx: CustomerContext, petId?: string | null, now = new Date()): Promise<AppV2Plan> {
  const today = planDay(now);
  const [home, mine] = await Promise.all([getAppV2Home(ctx), myMemberships(ctx)]);
  const pets = home.pets.map((p) => ({ id: p.id, name: p.name, photoUrl: p.photoUrl }));
  const busiest = home.results[0]?.petId ?? home.kitsAtHome[0]?.petId;
  const found = home.pets.find((p) => p.id === petId) ?? home.pets.find((p) => p.id === busiest) ?? home.pets[0];
  if (!found) {
    return {
      pets,
      pet: null,
      today,
      eyebrow: planMonth(today),
      membership: null,
      stats: { testsDone: 0, toReview: 0, stepsDone: 0, stepsTotal: 0 },
      items: [],
      timeline: [],
      brush: { current: 0, best: 0, brushedToday: false, week: lastDays(today).map((day) => ({ day, brushed: false })) },
      logs: [],
    };
  }
  const pet = { id: found.id, name: found.name, photoUrl: found.photoUrl, species: found.species };
  const results = home.results.filter((r) => r.petId === pet.id);
  const membership = mine.find((m) => m.petId === pet.id && m.state === "active") ?? null;

  const db = getDb();
  const [items, brushDays, logRows] = await Promise.all([
    petPlanItems(ctx.customerId, pet, results),
    db.select({ day: s.petLogs.day }).from(s.petLogs).where(and(eq(s.petLogs.petId, pet.id), eq(s.petLogs.kind, "brush"))).orderBy(desc(s.petLogs.day)).limit(400),
    db
      .select()
      .from(s.petLogs)
      .where(and(eq(s.petLogs.petId, pet.id), ne(s.petLogs.kind, "brush")))
      .orderBy(desc(s.petLogs.day), desc(s.petLogs.createdAt))
      .limit(20),
  ]);
  const days = new Set(brushDays.map((b) => b.day));

  return {
    pets,
    pet,
    today,
    eyebrow: membership ? `${planMonth(today)} · Month ${membershipMonth(membership, now)} of 12` : planMonth(today),
    membership,
    stats: {
      testsDone: results.filter((r) => r.status === "ready").length,
      toReview: newestPerPanel(results).reduce((n, r) => n + r.detected, 0),
      stepsDone: items.filter((i) => i.done).length,
      stepsTotal: items.length,
    },
    items,
    timeline: timelineFor(
      results,
      home.kitsAtHome.filter((k) => k.petId === pet.id),
      items,
      membership,
    ),
    brush: { ...brushStreak(days, today), week: lastDays(today).map((day) => ({ day, brushed: days.has(day) })) },
    logs: logRows.map((l) => ({
      id: l.id,
      kind: l.kind as PlanLogEntry["kind"],
      day: l.day,
      symptom: l.symptom,
      label: l.kind === "symptom" ? symptomLabel(l.symptom ?? "other") : "Note",
      note: l.note,
    })),
  };
}

// ── Write ──────────────────────────────────────────────────────────────

/** Tick or untick an action plan item. Only items on the pet's current plan can be ticked. */
export async function setPlanItemChecked(ctx: CustomerContext, input: { petId?: unknown; itemKey?: unknown; checked?: unknown }) {
  const pet = await ownPet(ctx.customerId, input.petId);
  if (typeof input.itemKey !== "string" || !input.itemKey) throw invalid("Pick a step to tick off.");
  const items = await petPlanItems(ctx.customerId, pet, (await getAppV2Home(ctx)).results);
  if (!items.some((i) => i.key === input.itemKey)) throw invalid("That step isn't on the plan any more.");
  const db = getDb();
  if (input.checked === false) {
    await db.delete(s.petPlanChecks).where(and(eq(s.petPlanChecks.petId, pet.id), eq(s.petPlanChecks.itemKey, input.itemKey)));
  } else {
    await db.insert(s.petPlanChecks).values({ customerId: ctx.customerId, petId: pet.id, itemKey: input.itemKey }).onConflictDoNothing();
  }
  return { ok: true as const };
}

function logDay(raw: unknown, today: string): string {
  if (raw == null || raw === "") return today;
  if (!isPlanDay(raw) || raw > today || raw < addDays(today, -(BRUSH_BACKFILL_DAYS - 1))) throw invalid(`Pick a day in the last ${BRUSH_BACKFILL_DAYS} days.`);
  return raw;
}

/** Log (or take back) a brush on one of the last 7 days. Logging twice is the same as once. */
export async function setBrushed(ctx: CustomerContext, input: { petId?: unknown; day?: unknown; brushed?: unknown }, now = new Date()) {
  const pet = await ownPet(ctx.customerId, input.petId);
  const day = logDay(input.day, planDay(now));
  const db = getDb();
  if (input.brushed === false) {
    await db.delete(s.petLogs).where(and(eq(s.petLogs.petId, pet.id), eq(s.petLogs.kind, "brush"), eq(s.petLogs.day, day)));
  } else {
    await db.insert(s.petLogs).values({ customerId: ctx.customerId, petId: pet.id, kind: "brush", day }).onConflictDoNothing();
  }
  return { ok: true as const };
}

/** Log a symptom (with an optional note) or a note, today or on one of the last 7 days. */
export async function addPetLog(ctx: CustomerContext, input: { petId?: unknown; kind?: unknown; symptom?: unknown; note?: unknown; day?: unknown }, now = new Date()) {
  const pet = await ownPet(ctx.customerId, input.petId);
  const day = logDay(input.day, planDay(now));
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > PET_LOG_NOTE_MAX) throw invalid(`Keep the note under ${PET_LOG_NOTE_MAX} characters.`);
  let row: { kind: "symptom" | "note"; symptom: string | null };
  if (input.kind === "symptom") {
    if (!isPetSymptom(input.symptom)) throw invalid("Pick what you noticed.");
    row = { kind: "symptom", symptom: input.symptom };
  } else if (input.kind === "note") {
    if (!note) throw invalid("Write a note first.");
    row = { kind: "note", symptom: null };
  } else {
    throw invalid("Pick what to log.");
  }
  const [saved] = await getDb()
    .insert(s.petLogs)
    .values({ customerId: ctx.customerId, petId: pet.id, day, ...row, note: note || null })
    .returning({ id: s.petLogs.id });
  return { id: saved!.id };
}

/** Remove a symptom or note from the log (brushes are taken back with setBrushed). */
export async function deletePetLog(ctx: CustomerContext, id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) throw notFound("Log entry");
  const gone = await getDb()
    .delete(s.petLogs)
    .where(and(eq(s.petLogs.id, id), eq(s.petLogs.customerId, ctx.customerId), ne(s.petLogs.kind, "brush")))
    .returning({ id: s.petLogs.id });
  if (!gone.length) throw notFound("Log entry");
  return { ok: true as const };
}

// ── Evening reminder ───────────────────────────────────────────────────

export const BRUSH_REMINDER_TEMPLATE = "brush_reminder";

/**
 * Pets that need tonight's reminder (for one customer, or everyone): brushed at least once in the
 * last week, but not today. Each with its streak (alive when brushed yesterday, else 0).
 */
async function petsToRemind(today: string, customerId?: string) {
  const rows = await getDb()
    .select({ customerId: s.petLogs.customerId, petId: s.petLogs.petId, name: s.pets.name, day: s.petLogs.day })
    .from(s.petLogs)
    .innerJoin(s.pets, eq(s.pets.id, s.petLogs.petId))
    .where(and(eq(s.petLogs.kind, "brush"), gte(s.petLogs.day, addDays(today, -400)), customerId ? eq(s.petLogs.customerId, customerId) : undefined));
  const byPet = new Map<string, { customerId: string; petId: string; name: string; days: Set<string> }>();
  for (const r of rows) {
    const p = byPet.get(r.petId) ?? { customerId: r.customerId, petId: r.petId, name: r.name, days: new Set<string>() };
    p.days.add(r.day);
    byPet.set(r.petId, p);
  }
  const weekAgo = addDays(today, -(BRUSH_BACKFILL_DAYS - 1));
  return [...byPet.values()]
    .filter((p) => !p.days.has(today) && [...p.days].some((d) => d >= weekAgo))
    .map((p) => ({ customerId: p.customerId, petId: p.petId, name: p.name, streak: brushStreak(p.days, today).current }));
}

/** The push for one customer, worked out when it goes out (a brush logged since queueing cancels it). */
export async function brushReminderFor(customerId: string, now = new Date()): Promise<{ title: string; body: string; path: string } | null> {
  const pets = await petsToRemind(planDay(now), customerId);
  if (!pets.length) return null;
  return { ...brushReminderCopy(pets), path: `/v2/plan?pet=${pets[0]!.petId}` };
}

/**
 * Queue tonight's brushing reminders (evening cron). One per customer per day, only for customers
 * who see the v2 app and have it on a device. Returns how many were queued.
 */
export async function queueBrushReminders(opts: { now?: Date; env?: Record<string, string | undefined> } = {}) {
  const now = opts.now ?? new Date();
  const db = getDb();
  const customerIds = [...new Set((await petsToRemind(planDay(now))).map((p) => p.customerId))];
  let queued = 0;
  for (const customerId of customerIds) {
    const customer = await db.query.customers.findFirst({ where: eq(s.customers.id, customerId), columns: { id: true, email: true, deletedAt: true } });
    if (!customer || customer.deletedAt) continue;
    if (!(await canSeeAppV2({ kind: "customer", customerId, email: customer.email, needsOnboarding: false }, opts.env))) continue;
    const [already] = await db
      .select({ id: s.notifications.id })
      .from(s.notifications)
      .where(and(eq(s.notifications.customerId, customerId), eq(s.notifications.template, BRUSH_REMINDER_TEMPLATE), gte(s.notifications.createdAt, new Date(now.getTime() - 20 * 3600_000))))
      .limit(1);
    if (already) continue;
    if (await queuePush(db, { customerId, kitId: null, template: BRUSH_REMINDER_TEMPLATE, createdAt: now })) queued++;
  }
  return { queued };
}
