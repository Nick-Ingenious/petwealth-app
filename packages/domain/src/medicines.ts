/**
 * Medicine on a pet's log: when each dose of a repeating medicine is due, which one to mark as given
 * now, and when to remind. Pure rules shared by the API, the web portal and the mobile app.
 *
 * A dose is a day (yyyy-mm-dd) and a time (HH:MM) on the owner's clock, never a fixed moment, so
 * "8:00 AM" stays 8:00 AM when the clocks change. `timeZone` turns it into a moment.
 *
 * We record what the owner enters. We never suggest a medicine, a dose or a schedule.
 */
import { addDays, isPlanDay } from "./plan";

export const MEDICINE_UNITS = ["day", "week", "month"] as const;
export type MedicineUnit = (typeof MEDICINE_UNITS)[number];

export interface MedicineSchedule {
  /** Every N days, weeks or months, counted from `startsOn`. */
  every: number;
  unit: MedicineUnit;
  /** Times on a dose day, "HH:MM", earliest first. */
  times: string[];
  startsOn: string;
  /** The last day a dose can fall on, or null to keep going. */
  endsOn: string | null;
  /** IANA name, e.g. "America/Denver". */
  timeZone: string;
}

export interface DoseSlot {
  day: string;
  time: string;
}

export const MEDICINE_NAME_MAX = 60;
export const MEDICINE_DOSE_MAX = 60;
export const MEDICINE_EVERY_MAX = 52;
export const MEDICINE_TIMES_MAX = 4;
/** Medicines on a schedule at once, per pet. */
export const MEDICINES_MAX = 20;

// ── Checking what was entered ──────────────────────────────────────────

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isTimeZone(v: unknown): v is string {
  if (typeof v !== "string" || !v || v.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: v });
    return true;
  } catch {
    return false;
  }
}

/** Why this schedule can't be saved, or null when it's fine. */
export function scheduleProblem(s: { [K in keyof MedicineSchedule]?: unknown }): string | null {
  if (!(MEDICINE_UNITS as readonly unknown[]).includes(s.unit)) return "Pick how often it's given.";
  if (typeof s.every !== "number" || !Number.isInteger(s.every) || s.every < 1 || s.every > MEDICINE_EVERY_MAX) return `Repeat every 1 to ${MEDICINE_EVERY_MAX} ${s.unit as string}s.`;
  if (!Array.isArray(s.times) || !s.times.length || !s.times.every((t) => typeof t === "string" && TIME.test(t))) return "Pick a time for each dose.";
  if (s.times.length > MEDICINE_TIMES_MAX) return `Pick up to ${MEDICINE_TIMES_MAX} times a day.`;
  if (new Set(s.times).size !== s.times.length) return "Two doses have the same time.";
  if (!isPlanDay(s.startsOn)) return "Pick the first day.";
  if (s.endsOn != null && !isPlanDay(s.endsOn)) return "Pick the last day.";
  if (typeof s.endsOn === "string" && s.endsOn < s.startsOn) return "The last day has to be on or after the first day.";
  if (!isTimeZone(s.timeZone)) return "We could not read your time zone. Try again.";
  return null;
}

// ── Clock ──────────────────────────────────────────────────────────────

/** One per time zone: making one is slow, and the reminder job reads the clock many times per medicine. */
const clocks = new Map<string, Intl.DateTimeFormat>();

function clockFor(timeZone: string): Intl.DateTimeFormat {
  let clock = clocks.get(timeZone);
  if (!clock) {
    clock = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    clocks.set(timeZone, clock);
  }
  return clock;
}

/** The day and time a clock in `timeZone` shows at this moment. */
export function clockIn(timeZone: string, at: Date): DoseSlot {
  const p = Object.fromEntries(clockFor(timeZone).formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/**
 * The moment a clock in `timeZone` shows this day and time. When the clocks go back and it shows it
 * twice, the first. When they go forward and it never does, the same distance past the gap (2:30 AM
 * becomes 3:30 AM), so no dose is lost.
 */
export function slotInstant(slot: DoseSlot, timeZone: string): Date {
  const wall = Date.parse(`${slot.day}T${slot.time}:00Z`);
  const offsetAt = (ms: number) => {
    const c = clockIn(timeZone, new Date(ms));
    return Date.parse(`${c.day}T${c.time}:00Z`) - ms;
  };
  const before = wall - offsetAt(wall - 24 * HOUR);
  const after = wall - offsetAt(wall + 24 * HOUR);
  const shows = (ms: number) => {
    const c = clockIn(timeZone, new Date(ms));
    return c.day === slot.day && c.time === slot.time;
  };
  return new Date(!shows(before) && shows(after) ? after : before);
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;

// ── Dose days ──────────────────────────────────────────────────────────

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY);

/**
 * Dose day number `n` (0 is the first). Monthly keeps the first day's date, or the month's last day
 * when it's shorter: Jan 31, Feb 28, Mar 31.
 */
function doseDay(s: MedicineSchedule, n: number): string {
  if (s.unit !== "month") return addDays(s.startsOn, n * s.every * (s.unit === "week" ? 7 : 1));
  const [y, m, d] = s.startsOn.split("-").map(Number) as [number, number, number];
  const month = m - 1 + n * s.every;
  const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, month, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Which dose day is on or just before `day` (-1 before the first). */
function doseDayIndex(s: MedicineSchedule, day: string): number {
  if (day < s.startsOn) return -1;
  if (s.unit !== "month") return Math.floor(daysBetween(s.startsOn, day) / (s.every * (s.unit === "week" ? 7 : 1)));
  const [y, m] = s.startsOn.split("-").map(Number) as [number, number];
  const [ty, tm] = day.split("-").map(Number) as [number, number];
  const n = Math.floor(((ty - y) * 12 + tm - m) / s.every);
  return doseDay(s, n) <= day ? n : n - 1;
}

const slotKey = (x: DoseSlot) => `${x.day}T${x.time}`;

/** The doses from a few dose days either side of now, in order. */
function slotsAround(s: MedicineSchedule, now: Date): (DoseSlot & { at: number })[] {
  const today = clockIn(s.timeZone, now).day;
  const n = doseDayIndex(s, s.endsOn && s.endsOn < today ? s.endsOn : today);
  const out: (DoseSlot & { at: number })[] = [];
  for (let i = Math.max(0, n - 1); i <= Math.max(0, n) + 2; i++) {
    const day = doseDay(s, i);
    if (s.endsOn && day > s.endsOn) break;
    for (const time of [...s.times].sort()) out.push({ day, time, at: slotInstant({ day, time }, s.timeZone).getTime() });
  }
  return out;
}

/** The dose days that decide where a medicine stands now. */
export const doseDaysAround = (s: MedicineSchedule, now: Date): string[] => [...new Set(slotsAround(s, now).map((x) => x.day))];

// ── Where a medicine stands ────────────────────────────────────────────

/** After the last dose of a finished course, how long it can still be marked as given. */
const LAST_DOSE_OPEN_MS = 7 * DAY;

export interface MedicineState {
  /** The dose to give now: its time has come and it isn't marked as given. */
  due: DoseSlot | null;
  /** The next one after that. */
  next: DoseSlot | null;
  /** The next dose is close enough to mark early. */
  nextIsClose: boolean;
  /** Past its last day, with nothing left to mark. */
  finished: boolean;
}

/**
 * Where a medicine stands. Only the latest dose can be due: once the next one's time comes, a missed
 * one is left as not given, so nobody is asked to catch up. Doses before `activeFrom` (when the
 * schedule was saved) never count.
 *
 * `given` are the doses marked as given, by the time they were due. When the times were changed since,
 * a dose given that day still covers that day's earliest dose, so it isn't asked for twice.
 */
export function medicineState(s: MedicineSchedule, given: DoseSlot[], activeFrom: Date, now: Date): MedicineState {
  const all = slotsAround(s, now);
  const done = new Set(given.map(slotKey));
  for (const day of new Set(all.map((x) => x.day))) {
    const slots = all.filter((x) => x.day === day);
    const moved = given.filter((g) => g.day === day && !slots.some((x) => x.time === g.time)).length;
    for (const x of slots.filter((x) => !done.has(slotKey(x))).slice(0, moved)) done.add(slotKey(x));
  }
  const live = all.filter((x) => x.at >= activeFrom.getTime());
  const past = all.filter((x) => x.at <= now.getTime());
  const last = past.at(-1);
  const upcoming = live.filter((x) => x.at > now.getTime() && !done.has(slotKey(x)));
  const following = all.find((x) => x.at > now.getTime());
  const open = last && last.at >= activeFrom.getTime() && !done.has(slotKey(last)) && (following || now.getTime() - last.at <= LAST_DOSE_OPEN_MS);
  const next = upcoming[0];
  // Early means within a quarter of the gap before it, up to 3 days: 3 hours for twice a day.
  const i = next ? all.indexOf(next) : -1;
  const gap = next ? next.at - (all[i - 1]?.at ?? next.at - ((all[i + 1]?.at ?? next.at + DAY) - next.at)) : 0;
  const pick = (x: DoseSlot | undefined) => (x ? { day: x.day, time: x.time } : null);
  return {
    due: open ? pick(last) : null,
    next: pick(next),
    nextIsClose: Boolean(next) && next!.at - now.getTime() <= Math.min(gap / 4, 3 * DAY),
    finished: !open && !next,
  };
}

/** The dose "Mark as given" is about: the one that's due, else the next one when it's close. */
export const doseToMark = (state: MedicineState): DoseSlot | null => state.due ?? (state.nextIsClose ? state.next : null);

/** A reminder this late is no use any more (the job was down, or reminders were off until now). */
export const MEDICINE_REMINDER_WINDOW_MS = 3 * HOUR;

/** The dose to remind about now, if any. */
export function doseToRemind(s: MedicineSchedule, given: DoseSlot[], activeFrom: Date, now: Date): DoseSlot | null {
  const { due } = medicineState(s, given, activeFrom, now);
  return due && now.getTime() - slotInstant(due, s.timeZone).getTime() <= MEDICINE_REMINDER_WINDOW_MS ? due : null;
}

/** Email as well as a push only when doses are a week or more apart, so a daily medicine never fills an inbox. */
export const medicineEmails = (s: Pick<MedicineSchedule, "every" | "unit">) => s.unit !== "day" || s.every >= 7;

// ── Words ──────────────────────────────────────────────────────────────

/** "8:00 AM" */
export function clockTime(time: string): string {
  const [h, m] = time.split(":").map(Number) as [number, number];
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const join = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** "Every day at 8:00 AM and 8:00 PM", "Every 2 weeks at 9:00 AM". */
export function scheduleLine(s: Pick<MedicineSchedule, "every" | "unit" | "times">): string {
  return `Every ${s.every === 1 ? s.unit : `${s.every} ${s.unit}s`} at ${join([...s.times].sort().map(clockTime))}`;
}

/** "today at 8:00 AM", "tomorrow at 8:00 AM", "Jan 31 at 8:00 AM" (with the year when it isn't this one). */
export function doseWhen(slot: DoseSlot, today: string): string {
  const day =
    slot.day === today
      ? "today"
      : slot.day === addDays(today, 1)
        ? "tomorrow"
        : slot.day === addDays(today, -1)
          ? "yesterday"
          : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: slot.day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric", timeZone: "UTC" }).format(new Date(`${slot.day}T12:00:00Z`));
  return `${day} at ${clockTime(slot.time)}`;
}

/** What the form says about reminders for this schedule. */
export function medicineReminderHint(s: Pick<MedicineSchedule, "every" | "unit">): string {
  return medicineEmails(s)
    ? "We'll send a notification to your phone and an email when each dose is due."
    : "We'll send a notification to your phone when each dose is due. You need the Petwealth app for these.";
}

export interface MedicineDue {
  petName: string;
  name: string;
  dose: string | null;
  /** "HH:MM" */
  time: string;
}

/** The push (and the email's subject) for the doses due now. */
export function medicineReminderCopy(due: MedicineDue[]): { title: string; body: string } {
  const first = due[0]!;
  if (due.length === 1) {
    return { title: `${first.petName}'s ${first.name} is due`, body: `${first.dose ? `${first.dose}, due` : "Due"} at ${clockTime(first.time)}.` };
  }
  const pets = [...new Set(due.map((d) => d.petName))];
  return { title: `Medicine due for ${pets.length > 2 ? "your pets" : join(pets)}`, body: `${join([...new Set(due.map((d) => d.name))])}.` };
}
