/**
 * The v2 Plan screen ("Kaia's health journey"), behind the APP_V2 flag like the rest of v2.
 *
 *   results + memberships ──► getAppV2Plan ──► timeline, stats, action plan, log
 *   Home's log card ──► getPetLog
 *   tick an item ──► setPlanItemChecked (pet_plan_checks)
 *   brushed / symptom / note ──► setBrushed, addPetLog, deletePetLog (pet_logs)
 *   shot ──► addPetLog (pet_shots, its paperwork in pet_records); reminders are in services/shots.ts
 *   medicine given once ──► addPetLog (pet_medicine_doses); on a schedule: services/medicines.ts
 *   photo on an entry ──► saved with it by addPetLog, read by getPetLogPhoto (pet_log_photos)
 *   cron, evening ──► queueLogReminders ──► push "Anything new with Kaia?"
 *
 * Every read and write is scoped to `ctx.customerId`. The web page and the mobile app both read
 * through here, so they always show the same plan.
 */
import {
  BRUSH_LABEL,
  LOG_REMINDER_ACTIVE_DAYS,
  PANELS,
  PET_LOG_NOTE_MAX,
  SHOT_EARLIEST_DAY,
  SHOT_NAME_MAX,
  V2_PANEL_NAME,
  addDays,
  addMonths,
  brushStreak,
  currentShots,
  isPetSymptom,
  isPlanDay,
  isShotTypeFor,
  logReminderCopy,
  logReminderDue,
  monthYear,
  newestPerPanel,
  nextShotProblem,
  petPhotoSchema,
  planDay,
  planItems,
  planMonth,
  shotLabel,
  symptomLabel,
  v2Date,
  v2MemberNextSteps,
  v2NextSteps,
  type Panel,
  type PetLogKind,
  type PlanItem,
  type Species,
} from "@petwealth/domain";
import { and, count, desc, eq, getDb, gte, inArray, schema as s } from "@petwealth/db";
import type { CustomerContext } from "../context";
import { invalid, notFound } from "../errors";
import { latestAiReports } from "./ai-reports";
import { canSeeAppV2, getAppV2Home, type AppV2KitAtHome, type AppV2Pet, type AppV2Result } from "./app-v2";
import { myMemberships, type MyMembership } from "./memberships";
import { notificationSettingsFor } from "./notification-settings";
import { petMedicines, readMedicineName, type PetMedicine } from "./medicines";
import { petRecordUrl, readDocument, saveRecord } from "./pet-records";
import { hasV2Device, queuePush } from "./push";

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
  kind: PetLogKind;
  day: string;
  symptom: string | null;
  /** "Bleeding gums", "Rabies shot", the name of a medicine, "Brushed teeth", or "Note" for a note. */
  label: string;
  note: string | null;
  /** Where the entry's photo is served (owner only), when it has one. */
  photoUrl: string | null;
  /** For a shot: when the next one is due, and whether a newer one of the same shot has been logged. */
  shot: { nextDueOn: string | null; replaced: boolean } | null;
  /** For a medicine: how much, as the owner wrote it. */
  medicine: { dose: string | null } | null;
  /** The paperwork attached to a shot (owner only), when there is any. */
  document: { url: string; mimeType: string; title: string } | null;
}

/**
 * The "Log for Kaia" card, the same on Plan and Home: the days in a row with a brush, and the
 * newest entries (brushing, shots, medicine, symptoms and notes).
 */
export interface PetLog {
  petId: string;
  /** Decides which shots there are to pick from. */
  species: Species;
  /** Today in the lab's time zone, yyyy-mm-dd. */
  today: string;
  brush: { current: number; brushedToday: boolean };
  /** Medicines on a schedule, ones due first. */
  medicines: PetMedicine[];
  /** The newest entries, newest first. */
  entries: PlanLogEntry[];
  /** How many entries there are in all. */
  count: number;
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
  log: PetLog | null;
}

/** How far back a brush, symptom or note can be logged. */
const LOG_BACKFILL_DAYS = 7;
/** How many entries the log card carries (the full log has the rest). */
const LOG_ENTRIES = 3;
/** How many entries the full log carries: years of daily logging. */
const LOG_HISTORY_ENTRIES = 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── Read ───────────────────────────────────────────────────────────────

async function ownPet(customerId: string, petId: unknown) {
  if (typeof petId !== "string" || !UUID.test(petId)) throw notFound("Pet");
  const pet = await getDb().query.pets.findFirst({ where: and(eq(s.pets.id, petId), eq(s.pets.customerId, customerId)), columns: { id: true, name: true, species: true } });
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

/**
 * The pet's checklist: items from its results, each with whether it's been ticked. A member's
 * recheck step points to the included month 6 kit instead of another test to buy.
 */
async function petPlanItems(customerId: string, pet: { id: string; name: string }, results: AppV2Result[], membership: MyMembership | null = null) {
  const mine = results.filter((r) => r.petId === pet.id);
  const flagged = newestPerPanel(mine).filter((r) => r.detected > 0);
  const steps = membership ? v2MemberNextSteps(membership) : v2NextSteps;
  const items = planItems(pet.name, mine, steps, await aiNextSteps(customerId, flagged.map((r) => r.kitCode)));
  const checks = items.length
    ? await getDb()
        .select({ itemKey: s.petPlanChecks.itemKey })
        .from(s.petPlanChecks)
        .where(and(eq(s.petPlanChecks.petId, pet.id), inArray(s.petPlanChecks.itemKey, items.map((i) => i.key))))
    : [];
  const done = new Set(checks.map((c) => c.itemKey));
  return items.map((i) => ({ ...i, done: done.has(i.key) }));
}

/**
 * Next steps on a result screen: a member's recheck step points to the included month 6 kit, as
 * on the Plan. The kit must be the customer's (else the plain steps).
 */
export async function myResultNextSteps(ctx: CustomerContext, code: string, panel: Panel, detected: number) {
  if (!detected) return v2NextSteps(panel, detected);
  const kit = await getDb().query.kits.findFirst({
    where: and(eq(s.kits.code, code), eq(s.kits.customerId, ctx.customerId)),
    columns: { petId: true },
  });
  const membership = kit?.petId
    ? ((await myMemberships(ctx)).find((m) => m.petId === kit.petId && m.state === "active") ?? null)
    : null;
  return membership ? v2MemberNextSteps(membership)(panel, detected) : v2NextSteps(panel, detected);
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
      log: null,
    };
  }
  const pet = { id: found.id, name: found.name, photoUrl: found.photoUrl, species: found.species };
  const results = home.results.filter((r) => r.petId === pet.id);
  const membership = mine.find((m) => m.petId === pet.id && m.state === "active") ?? null;

  const [items, log] = await Promise.all([petPlanItems(ctx.customerId, pet, results, membership), petLog(pet, now)]);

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
    log,
  };
}

async function petLog(pet: { id: string; species: Species }, now: Date, limit = LOG_ENTRIES): Promise<PetLog> {
  const today = planDay(now);
  const petId = pet.id;
  const db = getDb();
  const ofPet = eq(s.petLogs.petId, petId);
  const [brushDays, rows, [total], shots, medicines] = await Promise.all([
    db.select({ day: s.petLogs.day }).from(s.petLogs).where(and(eq(s.petLogs.petId, petId), eq(s.petLogs.kind, "brush"))).orderBy(desc(s.petLogs.day)).limit(400),
    db
      .select({ log: s.petLogs, medicine: { name: s.petMedicineDoses.name, dose: s.petMedicineDoses.dose }, photoId: s.petLogPhotos.logId, record: { id: s.petRecords.id, mimeType: s.petRecords.mimeType, title: s.petRecords.title } })
      .from(s.petLogs)
      .leftJoin(s.petLogPhotos, eq(s.petLogPhotos.logId, s.petLogs.id))
      .leftJoin(s.petRecords, eq(s.petRecords.logId, s.petLogs.id))
      .leftJoin(s.petMedicineDoses, eq(s.petMedicineDoses.logId, s.petLogs.id))
      .where(ofPet)
      .orderBy(desc(s.petLogs.day), desc(s.petLogs.createdAt))
      .limit(limit),
    db.select({ n: count() }).from(s.petLogs).where(ofPet),
    // All of them, not just the ones shown: a shot can be replaced by one further up the log.
    db
      .select({ id: s.petLogs.id, petId: s.petLogs.petId, day: s.petLogs.day, createdAt: s.petLogs.createdAt, type: s.petShots.type, customName: s.petShots.customName, nextDueOn: s.petShots.nextDueOn })
      .from(s.petShots)
      .innerJoin(s.petLogs, eq(s.petLogs.id, s.petShots.logId))
      .where(eq(s.petLogs.petId, petId)),
    petMedicines(petId, now),
  ]);
  const shotById = new Map(shots.map((x) => [x.id, x]));
  const current = new Set(currentShots(shots).map((x) => x.id));
  const streak = brushStreak(brushDays.map((b) => b.day), today);
  return {
    petId,
    species: pet.species,
    today,
    brush: { current: streak.current, brushedToday: streak.brushedToday },
    medicines,
    entries: rows.map(({ log: l, photoId, record, medicine }) => {
      const shot = shotById.get(l.id);
      return {
        id: l.id,
        kind: l.kind as PlanLogEntry["kind"],
        day: l.day,
        symptom: l.symptom,
        label: shot ? shotLabel(shot.type, shot.customName) : medicine ? medicine.name : l.kind === "symptom" ? symptomLabel(l.symptom ?? "other") : l.kind === "brush" ? BRUSH_LABEL : "Note",
        note: l.note,
        photoUrl: photoId ? `/api/pet-logs/${l.id}/photo` : null,
        shot: shot ? { nextDueOn: shot.nextDueOn, replaced: !current.has(l.id) } : null,
        medicine: medicine ? { dose: medicine.dose } : null,
        document: record ? { url: petRecordUrl(record.id), mimeType: record.mimeType, title: record.title } : null,
      };
    }),
    count: total?.n ?? 0,
  };
}

/** The log card for one of the customer's pets (Home shows it without the rest of the plan). */
export async function getPetLog(ctx: CustomerContext, petId: unknown, now = new Date()): Promise<PetLog> {
  const pet = await ownPet(ctx.customerId, petId);
  return petLog(pet, now);
}

/** A pet's whole log, newest first: the "See all" screen behind the log card. */
export async function getPetLogHistory(ctx: CustomerContext, petId: unknown, now = new Date()): Promise<PetLog & { petName: string }> {
  const pet = await ownPet(ctx.customerId, petId);
  return { ...(await petLog(pet, now, LOG_HISTORY_ENTRIES)), petName: pet.name };
}

// ── Write ──────────────────────────────────────────────────────────────

/** Tick or untick an action plan item. Only items on the pet's current plan can be ticked. */
export async function setPlanItemChecked(ctx: CustomerContext, input: { petId?: unknown; itemKey?: unknown; checked?: unknown }) {
  const pet = await ownPet(ctx.customerId, input.petId);
  if (typeof input.itemKey !== "string" || !input.itemKey) throw invalid("Pick a step to tick off.");
  const [home, mine] = await Promise.all([getAppV2Home(ctx), myMemberships(ctx)]);
  const membership = mine.find((m) => m.petId === pet.id && m.state === "active") ?? null;
  const items = await petPlanItems(ctx.customerId, pet, home.results, membership);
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
  if (!isPlanDay(raw) || raw > today || raw < addDays(today, -(LOG_BACKFILL_DAYS - 1))) throw invalid(`Pick a day in the last ${LOG_BACKFILL_DAYS} days.`);
  return raw;
}

/**
 * Log (or take back) a brush on one of the last 7 days. Logging twice is the same as once.
 * Phones on 1.0.4 and older use this; newer ones and the portal save a brush with addPetLog.
 */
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

export interface PetLogInput {
  petId?: unknown;
  kind?: unknown;
  symptom?: unknown;
  note?: unknown;
  day?: unknown;
  photo?: unknown;
  /** For a shot: an id from SHOT_TYPES, the name when it's "other", the next due day and the paperwork (a data URL). */
  shotType?: unknown;
  shotName?: unknown;
  nextDueOn?: unknown;
  document?: unknown;
  /** For a medicine given once: its name and how much. */
  medicineName?: unknown;
  dose?: unknown;
}

/** A shot can be logged for any past day, so old paperwork can go in, with its next due date and a document. */
async function addShot(ctx: CustomerContext, pet: { id: string; species: Species }, input: PetLogInput, note: string, today: string) {
  const type = input.shotType;
  if (!isShotTypeFor(type, pet.species)) throw invalid("Pick which shot it was.");
  const customName = type === "other" && typeof input.shotName === "string" ? input.shotName.trim() : "";
  if (type === "other" && !customName) throw invalid("Write the name of the shot.");
  if (customName.length > SHOT_NAME_MAX) throw invalid(`Keep the name under ${SHOT_NAME_MAX} characters.`);
  const day = input.day == null || input.day === "" ? today : input.day;
  if (!isPlanDay(day) || day < SHOT_EARLIEST_DAY) throw invalid("Pick the date of the shot.");
  if (day > today) throw invalid("Pick today or an earlier date. Log a shot once it has been given.");
  const nextDueOn = input.nextDueOn == null || input.nextDueOn === "" ? null : input.nextDueOn;
  const problem = nextDueOn === null ? null : nextShotProblem(day, nextDueOn);
  if (problem) throw invalid(problem);
  const document = input.document == null || input.document === "" ? null : readDocument(input.document);

  return getDb().transaction(async (tx) => {
    const [saved] = await tx.insert(s.petLogs).values({ customerId: ctx.customerId, petId: pet.id, day, kind: "shot", note: note || null }).returning({ id: s.petLogs.id });
    await tx.insert(s.petShots).values({ logId: saved!.id, type, customName: customName || null, nextDueOn: nextDueOn as string | null });
    if (document) await saveRecord(tx, { customerId: ctx.customerId, petId: pet.id, logId: saved!.id, kind: "shot_record", title: shotLabel(type, customName), document });
    return { id: saved!.id };
  });
}

/** A medicine given once, on any past day. Ones on a schedule are in services/medicines.ts. */
async function addMedicineGiven(ctx: CustomerContext, pet: { id: string }, input: PetLogInput, note: string, today: string) {
  const { name, dose } = readMedicineName({ name: input.medicineName, dose: input.dose });
  const day = input.day == null || input.day === "" ? today : input.day;
  if (!isPlanDay(day) || day < SHOT_EARLIEST_DAY) throw invalid("Pick the date it was given.");
  if (day > today) throw invalid("Pick today or an earlier date. For a dose that's coming up, set it to repeat.");
  return getDb().transaction(async (tx) => {
    const [saved] = await tx.insert(s.petLogs).values({ customerId: ctx.customerId, petId: pet.id, day, kind: "medicine", note: note || null }).returning({ id: s.petLogs.id });
    await tx.insert(s.petMedicineDoses).values({ logId: saved!.id, name, dose });
    return { id: saved!.id };
  });
}

/**
 * Log a shot, a medicine given once, a brush or a symptom (each with an optional note and photo) or
 * a note. Brushes, symptoms and notes: today or one of the last 7 days, and one brush a day.
 */
export async function addPetLog(ctx: CustomerContext, input: PetLogInput, now = new Date()) {
  const pet = await ownPet(ctx.customerId, input.petId);
  if (input.kind === "shot" || input.kind === "medicine") {
    const shotNote = typeof input.note === "string" ? input.note.trim() : "";
    if (shotNote.length > PET_LOG_NOTE_MAX) throw invalid(`Keep the note under ${PET_LOG_NOTE_MAX} characters.`);
    return (input.kind === "shot" ? addShot : addMedicineGiven)(ctx, pet, input, shotNote, planDay(now));
  }
  const day = logDay(input.day, planDay(now));
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > PET_LOG_NOTE_MAX) throw invalid(`Keep the note under ${PET_LOG_NOTE_MAX} characters.`);
  let row: { kind: "brush" | "symptom" | "note"; symptom: string | null };
  if (input.kind === "brush") {
    row = { kind: "brush", symptom: null };
  } else if (input.kind === "symptom") {
    if (!isPetSymptom(input.symptom)) throw invalid("Pick what you noticed.");
    row = { kind: "symptom", symptom: input.symptom };
  } else if (input.kind === "note") {
    if (!note) throw invalid("Write a note first.");
    row = { kind: "note", symptom: null };
  } else {
    throw invalid("Pick what to log.");
  }
  // A data URL, already resized on the phone or in the browser.
  const photo = input.photo == null || input.photo === "" ? null : petPhotoSchema.parse(input.photo);
  return getDb().transaction(async (tx) => {
    const [saved] = await tx
      .insert(s.petLogs)
      .values({ customerId: ctx.customerId, petId: pet.id, day, ...row, note: note || null })
      .onConflictDoNothing() // only a second brush on the same day conflicts
      .returning({ id: s.petLogs.id });
    if (!saved) throw invalid("Brushing is already on the log for that day.");
    if (photo) {
      await tx.insert(s.petLogPhotos).values({
        logId: saved.id,
        mimeType: photo.slice(5, photo.indexOf(";")),
        contentBase64: photo.slice(photo.indexOf(",") + 1),
      });
    }
    return { id: saved.id };
  });
}

/** The photo on a log entry, for the pet's owner only. */
export async function getPetLogPhoto(ctx: CustomerContext, id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) throw notFound("Photo");
  const [photo] = await getDb()
    .select({ mimeType: s.petLogPhotos.mimeType, contentBase64: s.petLogPhotos.contentBase64 })
    .from(s.petLogPhotos)
    .innerJoin(s.petLogs, eq(s.petLogs.id, s.petLogPhotos.logId))
    .where(and(eq(s.petLogs.id, id), eq(s.petLogs.customerId, ctx.customerId)));
  if (!photo) throw notFound("Photo");
  return { mimeType: photo.mimeType, content: Buffer.from(photo.contentBase64, "base64") };
}

/** Remove an entry, and its photo or paperwork, from the log. */
export async function deletePetLog(ctx: CustomerContext, id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) throw notFound("Log entry");
  const gone = await getDb()
    .delete(s.petLogs)
    .where(and(eq(s.petLogs.id, id), eq(s.petLogs.customerId, ctx.customerId)))
    .returning({ id: s.petLogs.id });
  if (!gone.length) throw notFound("Log entry");
  return { ok: true as const };
}

// ── Evening reminder ───────────────────────────────────────────────────

export const LOG_REMINDER_TEMPLATE = "log_reminder";

/**
 * Pets to ask about tonight (for one customer, or everyone): something logged for them in the last
 * two weeks (brushing counts), but nothing yet today. People who never log aren't nagged.
 */
async function petsToNudge(today: string, customerId?: string) {
  const rows = await getDb()
    .select({ customerId: s.petLogs.customerId, petId: s.petLogs.petId, name: s.pets.name, day: s.petLogs.day })
    .from(s.petLogs)
    .innerJoin(s.pets, eq(s.pets.id, s.petLogs.petId))
    .where(and(gte(s.petLogs.day, addDays(today, -(LOG_REMINDER_ACTIVE_DAYS - 1))), customerId ? eq(s.petLogs.customerId, customerId) : undefined));
  const byPet = new Map<string, { customerId: string; petId: string; name: string; today: boolean }>();
  for (const r of rows) {
    const p = byPet.get(r.petId) ?? { customerId: r.customerId, petId: r.petId, name: r.name, today: false };
    if (r.day === today) p.today = true;
    byPet.set(r.petId, p);
  }
  return [...byPet.values()].filter((p) => !p.today);
}

/** The push for one customer, worked out when it goes out (logging since queueing cancels it). */
export async function logReminderFor(customerId: string, now = new Date()): Promise<{ title: string; body: string; path: string } | null> {
  const pets = await petsToNudge(planDay(now), customerId);
  if (!pets.length) return null;
  return { ...logReminderCopy(pets.map((p) => p.name)), path: `/v2/plan?pet=${pets[0]!.petId}` };
}

/**
 * Queue tonight's log reminders (evening cron). One per customer per day, only for customers who
 * see the v2 app, have it on a device that has the v2 screens (1.0.2 or later) and haven't turned it off (or chose weekly, on Sundays). Returns how many were queued.
 */
export async function queueLogReminders(opts: { now?: Date; env?: Record<string, string | undefined> } = {}) {
  const now = opts.now ?? new Date();
  const db = getDb();
  const customerIds = [...new Set((await petsToNudge(planDay(now))).map((p) => p.customerId))];
  let queued = 0;
  for (const customerId of customerIds) {
    const customer = await db.query.customers.findFirst({ where: eq(s.customers.id, customerId), columns: { id: true, email: true, deletedAt: true } });
    if (!customer || customer.deletedAt) continue;
    if (!(await canSeeAppV2({ kind: "customer", customerId, email: customer.email, needsOnboarding: false }, opts.env))) continue;
    // Only phones on 1.0.2 or later can open the Plan screen the reminder points to.
    if (!(await hasV2Device(customerId, db))) continue;
    // Off, or weekly and not the day for it (v2 Notifications screen).
    if (!logReminderDue((await notificationSettingsFor(customerId, db)).logReminders, planDay(now))) continue;
    const [already] = await db
      .select({ id: s.notifications.id })
      .from(s.notifications)
      .where(and(eq(s.notifications.customerId, customerId), eq(s.notifications.template, LOG_REMINDER_TEMPLATE), gte(s.notifications.createdAt, new Date(now.getTime() - 20 * 3600_000))))
      .limit(1);
    if (already) continue;
    if (await queuePush(db, { customerId, kitId: null, template: LOG_REMINDER_TEMPLATE, createdAt: now })) queued++;
  }
  return { queued };
}
