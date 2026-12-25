/**
 * Medicine on a schedule, and the reminder when a dose is due.
 *
 *   log card, "Repeats" ──► addMedicine ──► pet_medicines
 *   "Mark as given" ──► giveDose ──► a "medicine" entry on the log (pet_logs + pet_medicine_doses)
 *   notifications cron, every 10 min ──► queueMedicineReminders ──► notifications rows ──► sent in the same run
 *
 * A dose only gets on the log when the owner marks it as given, never by itself. Whether a reminder
 * is still wanted is checked again as it goes out, so a dose that has been given, or a medicine that
 * has been stopped, isn't reminded about. A medicine given once goes through addPetLog (plan.ts).
 */
import {
  MEDICINES_MAX,
  MEDICINE_DOSE_MAX,
  MEDICINE_NAME_MAX,
  clockIn,
  doseDaysAround,
  doseToMark,
  doseToRemind,
  doseWhen,
  medicineEmails,
  medicineState,
  scheduleLine,
  scheduleProblem,
  type DoseSlot,
  type MedicineDue,
  type MedicineSchedule,
} from "@petwealth/domain";
import { and, asc, count, eq, getDb, inArray, isNull, schema as s, type DbOrTx } from "@petwealth/db";
import type { CustomerContext } from "../context";
import { AppError, invalid, notFound } from "../errors";
import { canSeeAppV2 } from "./app-v2";
import { notificationSettingsFor } from "./notification-settings";
import { hasV2Device, queuePush } from "./push";

export const MEDICINE_REMINDER_TEMPLATE = "medicine_reminder";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type MedicineRow = typeof s.petMedicines.$inferSelect;

export interface PetMedicine {
  id: string;
  name: string;
  dose: string | null;
  schedule: MedicineSchedule;
  /** "Every day at 8:00 AM and 8:00 PM" */
  line: string;
  /** The dose whose time has come and isn't marked as given: "today at 8:00 AM". */
  due: string | null;
  /** The next one: "tomorrow at 8:00 AM". */
  next: string | null;
  /** What "Mark as given" marks now: the dose that's due, or the next one when it's close. */
  mark: DoseSlot | null;
}

const scheduleOf = (m: MedicineRow): MedicineSchedule => ({ every: m.every, unit: m.unit as MedicineSchedule["unit"], times: m.times, startsOn: m.startsOn, endsOn: m.endsOn, timeZone: m.timeZone });

/** The doses already marked as given that decide where these medicines stand now. */
async function givenDoses(medicines: MedicineRow[], now: Date, db: DbOrTx = getDb()): Promise<Map<string, DoseSlot[]>> {
  const given = new Map<string, DoseSlot[]>();
  if (!medicines.length) return given;
  const days = [...new Set(medicines.flatMap((m) => doseDaysAround(scheduleOf(m), now)))];
  if (!days.length) return given;
  const rows = await db
    .select({ medicineId: s.petMedicineDoses.medicineId, day: s.petMedicineDoses.dueDay, time: s.petMedicineDoses.dueTime })
    .from(s.petMedicineDoses)
    .where(and(inArray(s.petMedicineDoses.medicineId, medicines.map((m) => m.id)), inArray(s.petMedicineDoses.dueDay, days)));
  for (const r of rows) if (r.medicineId && r.day && r.time) given.set(r.medicineId, [...(given.get(r.medicineId) ?? []), { day: r.day, time: r.time }]);
  return given;
}

// ── Read ───────────────────────────────────────────────────────────────

/** A pet's medicines on a schedule, ones due first. Stopped and finished ones are left out (their doses stay on the log). */
export async function petMedicines(petId: string, now: Date): Promise<PetMedicine[]> {
  const rows = await getDb()
    .select()
    .from(s.petMedicines)
    .where(and(eq(s.petMedicines.petId, petId), isNull(s.petMedicines.stoppedAt)))
    .orderBy(asc(s.petMedicines.createdAt));
  const given = await givenDoses(rows, now);
  return rows
    .map((m) => ({ m, state: medicineState(scheduleOf(m), given.get(m.id) ?? [], m.activeFrom, now) }))
    .filter(({ state }) => !state.finished)
    .map(({ m, state }) => {
      const schedule = scheduleOf(m);
      const today = clockIn(m.timeZone, now).day;
      return {
        id: m.id,
        name: m.name,
        dose: m.dose,
        schedule,
        line: scheduleLine(schedule),
        due: state.due && doseWhen(state.due, today),
        next: state.next && doseWhen(state.next, today),
        mark: doseToMark(state),
      };
    })
    .sort((a, b) => Number(Boolean(b.due)) - Number(Boolean(a.due)));
}

// ── Write ──────────────────────────────────────────────────────────────

export interface MedicineInput {
  name?: unknown;
  dose?: unknown;
  every?: unknown;
  unit?: unknown;
  times?: unknown;
  startsOn?: unknown;
  endsOn?: unknown;
  timeZone?: unknown;
}

/** The name and dose, as the owner wrote them. */
export function readMedicineName(input: { name?: unknown; dose?: unknown }): { name: string; dose: string | null } {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const dose = typeof input.dose === "string" ? input.dose.trim() : "";
  if (!name) throw invalid("Write the name of the medicine.");
  if (name.length > MEDICINE_NAME_MAX) throw invalid(`Keep the name under ${MEDICINE_NAME_MAX} characters.`);
  if (dose.length > MEDICINE_DOSE_MAX) throw invalid(`Keep the dose under ${MEDICINE_DOSE_MAX} characters.`);
  return { name, dose: dose || null };
}

function readMedicine(input: MedicineInput) {
  const schedule = { every: input.every, unit: input.unit, times: input.times, startsOn: input.startsOn, endsOn: input.endsOn || null, timeZone: input.timeZone };
  const named = readMedicineName(input);
  const problem = scheduleProblem(schedule);
  if (problem) throw invalid(problem);
  const ok = schedule as MedicineSchedule;
  return { ...named, ...ok, times: [...ok.times].sort() };
}

/** Put a medicine on a schedule. Nothing goes on the log until a dose is marked as given. */
export async function addMedicine(ctx: CustomerContext, petId: unknown, input: MedicineInput, now = new Date()) {
  if (typeof petId !== "string" || !UUID.test(petId)) throw notFound("Pet");
  const values = readMedicine(input);
  if (medicineState(values, [], now, now).finished) throw invalid("That schedule has no doses left. Pick a later last day.");
  return getDb().transaction(async (tx) => {
    // Locked, so two saves at once can't both slip under the limit.
    const [pet] = await tx.select({ id: s.pets.id }).from(s.pets).where(and(eq(s.pets.id, petId), eq(s.pets.customerId, ctx.customerId))).for("update");
    if (!pet) throw notFound("Pet");
    const [active] = await tx.select({ n: count() }).from(s.petMedicines).where(and(eq(s.petMedicines.petId, petId), isNull(s.petMedicines.stoppedAt)));
    if ((active?.n ?? 0) >= MEDICINES_MAX) throw new AppError(409, "too_many", `You can have ${MEDICINES_MAX} medicines on a schedule. Stop one first.`);
    const [saved] = await tx.insert(s.petMedicines).values({ customerId: ctx.customerId, petId, ...values, activeFrom: now }).returning({ id: s.petMedicines.id });
    return { id: saved!.id };
  });
}

/** The owner's medicine, still running. Locked when it's about to change. */
async function ownMedicine(db: DbOrTx, ctx: CustomerContext, id: unknown): Promise<MedicineRow> {
  if (typeof id !== "string" || !UUID.test(id)) throw notFound("Medicine");
  const [m] = await db
    .select()
    .from(s.petMedicines)
    .where(and(eq(s.petMedicines.id, id), eq(s.petMedicines.customerId, ctx.customerId), isNull(s.petMedicines.stoppedAt)))
    .for("update");
  if (!m) throw notFound("Medicine");
  return m;
}

/** Change a medicine. A new schedule counts from now on; doses already on the log stay as they were. */
export async function updateMedicine(ctx: CustomerContext, id: unknown, input: MedicineInput, now = new Date()) {
  const values = readMedicine(input);
  return getDb().transaction(async (tx) => {
    const m = await ownMedicine(tx, ctx, id);
    const when = (x: Omit<MedicineSchedule, "endsOn">) => JSON.stringify([x.every, x.unit, x.times, x.startsOn, x.timeZone]);
    const activeFrom = when(scheduleOf(m)) === when(values) ? m.activeFrom : now;
    if (medicineState(values, [], activeFrom, now).finished) throw invalid("That schedule has no doses left. Pick a later last day, or stop the medicine.");
    await tx.update(s.petMedicines).set({ ...values, activeFrom, updatedAt: now }).where(eq(s.petMedicines.id, m.id));
    return { ok: true as const };
  });
}

/** Stop a medicine: no more doses or reminders. What's on the log stays. */
export async function stopMedicine(ctx: CustomerContext, id: unknown, now = new Date()) {
  return getDb().transaction(async (tx) => {
    const m = await ownMedicine(tx, ctx, id);
    await tx.update(s.petMedicines).set({ stoppedAt: now, updatedAt: now }).where(eq(s.petMedicines.id, m.id));
    return { ok: true as const };
  });
}

/**
 * Mark the dose that's due (or the next one, when it's close) as given, which puts it on the log for
 * today by the owner's clock. Marking the same dose twice is the same as once.
 */
export async function giveDose(ctx: CustomerContext, id: unknown, slot: { day?: unknown; time?: unknown }, now = new Date()) {
  return getDb().transaction(async (tx) => {
    const m = await ownMedicine(tx, ctx, id);
    const given = (await givenDoses([m], now, tx)).get(m.id) ?? [];
    if (given.some((g) => g.day === slot.day && g.time === slot.time)) return { ok: true as const };
    const mark = doseToMark(medicineState(scheduleOf(m), given, m.activeFrom, now));
    if (!mark || mark.day !== slot.day || mark.time !== slot.time) throw new AppError(409, "dose_changed", "That dose isn't the one due any more. Refresh to see the latest.");
    const [log] = await tx.insert(s.petLogs).values({ customerId: ctx.customerId, petId: m.petId, kind: "medicine", day: clockIn(m.timeZone, now).day }).returning({ id: s.petLogs.id });
    await tx.insert(s.petMedicineDoses).values({ logId: log!.id, medicineId: m.id, name: m.name, dose: m.dose, dueDay: mark.day, dueTime: mark.time });
    return { ok: true as const };
  });
}

// ── Reminders ──────────────────────────────────────────────────────────

export type DueMedicine = MedicineDue & { petId: string };

/** Of these medicines, the doses that still need a reminder now. */
export async function dueMedicinesFor(medicineIds: (string | null)[], now = new Date()): Promise<DueMedicine[]> {
  // Null once the medicine's pet is removed.
  const ids = [...new Set(medicineIds.filter((id): id is string => !!id))];
  if (!ids.length) return [];
  const rows = await getDb()
    .select({ m: s.petMedicines, petName: s.pets.name })
    .from(s.petMedicines)
    .innerJoin(s.pets, eq(s.pets.id, s.petMedicines.petId))
    .where(and(inArray(s.petMedicines.id, ids), isNull(s.petMedicines.stoppedAt)))
    .orderBy(asc(s.petMedicines.createdAt));
  const given = await givenDoses(rows.map((r) => r.m), now);
  return rows.flatMap(({ m, petName }) => {
    const slot = doseToRemind(scheduleOf(m), given.get(m.id) ?? [], m.activeFrom, now);
    return slot ? [{ petId: m.petId, petName, name: m.name, dose: m.dose, time: slot.time }] : [];
  });
}

/**
 * Queue a reminder for each dose whose time has come (notifications cron, just before it sends).
 * Each dose gets one, however often this runs (pet_medicine_reminders). A push every time, and an
 * email too when doses are a week or more apart. Returns how many doses were queued.
 */
export async function queueMedicineReminders(opts: { now?: Date; env?: Record<string, string | undefined>; customerId?: string } = {}): Promise<{ queued: number }> {
  const now = opts.now ?? new Date();
  const db = getDb();
  const rows = await db
    .select({ m: s.petMedicines, email: s.customers.email })
    .from(s.petMedicines)
    .innerJoin(s.customers, eq(s.customers.id, s.petMedicines.customerId))
    .where(and(isNull(s.petMedicines.stoppedAt), isNull(s.customers.deletedAt), opts.customerId ? eq(s.petMedicines.customerId, opts.customerId) : undefined));
  // Most medicines aren't due at any one moment, so what's been given is only read for the rest.
  const timely = rows.filter(({ m }) => doseToRemind(scheduleOf(m), [], m.activeFrom, now));
  const given = await givenDoses(timely.map((r) => r.m), now);

  const byCustomer = new Map<string, { email: string; due: { m: MedicineRow; slot: DoseSlot }[] }>();
  for (const { m, email } of timely) {
    const slot = doseToRemind(scheduleOf(m), given.get(m.id) ?? [], m.activeFrom, now);
    if (!slot) continue;
    const c = byCustomer.get(m.customerId) ?? { email, due: [] };
    c.due.push({ m, slot });
    byCustomer.set(m.customerId, c);
  }

  let queued = 0;
  for (const [customerId, { email, due }] of byCustomer) {
    if (!(await canSeeAppV2({ kind: "customer", customerId, email, needsOnboarding: false }, opts.env))) continue;
    if (!(await notificationSettingsFor(customerId, db)).medicineReminders) continue;
    const push = await hasV2Device(customerId, db);
    queued += await db.transaction(async (tx) => {
      let n = 0;
      for (const { m, slot } of due) {
        const first = await tx.insert(s.petMedicineReminders).values({ medicineId: m.id, dueDay: slot.day, dueTime: slot.time }).onConflictDoNothing().returning({ medicineId: s.petMedicineReminders.medicineId });
        if (!first.length) continue;
        const row = { customerId, kitId: null, petMedicineId: m.id, template: MEDICINE_REMINDER_TEMPLATE, createdAt: now } as const;
        if (medicineEmails(scheduleOf(m))) await tx.insert(s.notifications).values({ ...row, channel: "email" });
        if (push) await queuePush(tx, row);
        n++;
      }
      return n;
    });
  }
  return { queued };
}
