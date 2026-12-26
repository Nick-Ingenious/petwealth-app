/**
 * Shots on a pet's log: the list to pick from, when the next one is due and when to remind. Pure
 * rules shared by the API, the web portal and the mobile app. Days are yyyy-mm-dd (see plan.ts).
 *
 * The list is the common vaccines for each species plus "Other", which takes any name. It is a
 * convenience for logging, not advice: we never suggest which shots a pet needs or when.
 */
import type { Species } from "./catalog";
import { addDays, isPlanDay } from "./plan";

export const SHOT_TYPES = [
  { id: "rabies", label: "Rabies", detail: null, species: ["dog", "cat"] },
  { id: "dhpp", label: "DHPP", detail: "distemper, parvo", species: ["dog"] },
  { id: "bordetella", label: "Bordetella", detail: "kennel cough", species: ["dog"] },
  { id: "leptospirosis", label: "Leptospirosis", detail: null, species: ["dog"] },
  { id: "lyme", label: "Lyme", detail: null, species: ["dog"] },
  { id: "canine_influenza", label: "Canine influenza", detail: "dog flu", species: ["dog"] },
  { id: "fvrcp", label: "FVRCP", detail: "distemper, upper respiratory", species: ["cat"] },
  { id: "felv", label: "FeLV", detail: "feline leukemia", species: ["cat"] },
  { id: "other", label: "Other", detail: null, species: ["dog", "cat"] },
] as const satisfies readonly { id: string; label: string; detail: string | null; species: readonly Species[] }[];

export type ShotType = (typeof SHOT_TYPES)[number]["id"];

/** The choices for one species, "Other" last. */
export const shotTypesFor = (species: Species) => SHOT_TYPES.filter((t) => (t.species as readonly Species[]).includes(species));
export const isShotTypeFor = (v: unknown, species: Species): v is ShotType => shotTypesFor(species).some((t) => t.id === v);

/** "DHPP (distemper, parvo)", for the list to pick from. */
export const shotOptionLabel = (t: { label: string; detail: string | null }) => (t.detail ? `${t.label} (${t.detail})` : t.label);

/** "Rabies shot", or "Cytopoint injection" when the name typed for "Other" already says what it is. */
export function shotLabel(type: string, customName: string | null): string {
  const name = type === "other" ? customName?.trim() : SHOT_TYPES.find((t) => t.id === type)?.label;
  if (!name) return "Shot";
  return /\b(shots?|injections?|vaccines?|vaccinations?|boosters?)$/i.test(name) ? name : `${name} shot`;
}

/** Longest name for an "Other" shot. */
export const SHOT_NAME_MAX = 60;

/** Which shots replace each other: the same type, or for "Other" the same name whatever its case and spacing. */
export function shotKey(type: string, customName: string | null): string {
  return type === "other" ? `other:${(customName ?? "").trim().toLowerCase().replace(/\s+/g, " ")}` : type;
}

/** How far back a shot can be logged, so old paperwork can be added. */
export const SHOT_EARLIEST_DAY = "1990-01-01";
/** The furthest a next shot can be from the last one. */
const NEXT_SHOT_MAX_DAYS = 3660;

/** Why this next due day can't be saved, or null when it's fine. */
export function nextShotProblem(givenOn: string, nextDueOn: unknown): string | null {
  if (!isPlanDay(nextDueOn)) return "Pick a date for the next shot.";
  if (nextDueOn <= givenOn) return "The next shot has to be after this one.";
  if (nextDueOn > addDays(givenOn, NEXT_SHOT_MAX_DAYS)) return "Pick a next shot date within 10 years.";
  return null;
}

/** The same day a month earlier, or that month's last day (Mar 31 gives Feb 28). */
export function monthBefore(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 2, Math.min(d, last))).toISOString().slice(0, 10);
}

/**
 * Is it time to remind about this due day? From a month before through the day itself. A shot logged
 * with less than a month to go is reminded on the next daily run, and one already past due never is.
 */
export const shotReminderDue = (dueOn: string, today: string) => monthBefore(dueOn) <= today && today <= dueOn;

interface LoggedShot {
  petId: string;
  type: string;
  customName: string | null;
  day: string;
  createdAt: Date;
}

/** The newest of each shot for each pet. An older one has been replaced, so its due date no longer counts. */
export function currentShots<S extends LoggedShot>(shots: S[]): S[] {
  const newest = new Map<string, S>();
  for (const shot of shots) {
    const key = `${shot.petId}:${shotKey(shot.type, shot.customName)}`;
    const held = newest.get(key);
    if (!held || shot.day > held.day || (shot.day === held.day && shot.createdAt > held.createdAt)) newest.set(key, shot);
  }
  return [...newest.values()];
}

/** "Jan 24, 2027": a due day, always with its year. */
export const shotDay = (day: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

/** The line under a logged shot, or null when there is no next date or a newer shot replaced it. */
export function nextShotLine(nextDueOn: string | null, today: string, replaced = false): string | null {
  if (!nextDueOn || replaced) return null;
  return nextDueOn < today ? `Next shot was due ${shotDay(nextDueOn)}` : `Next shot due ${shotDay(nextDueOn)}`;
}

/** What the form says about the reminder for a due day that can be saved. */
export function shotReminderHint(dueOn: string, today: string): string {
  if (dueOn < today) return "This date has passed, so we won't send a reminder.";
  const remindOn = monthBefore(dueOn);
  return remindOn > today ? `We'll remind you on ${shotDay(remindOn)}, a month before.` : "That's less than a month away, so we'll remind you within a day.";
}

// ── Reminder ───────────────────────────────────────────────────────────

export interface ShotDue {
  petName: string;
  /** From shotLabel: "Rabies shot". */
  label: string;
  dueOn: string;
}

const join = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** The push (and the email's subject) for the shots coming up, soonest first. */
export function shotReminderCopy(shots: ShotDue[]): { title: string; body: string } {
  const due = [...shots].sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const first = due[0]!;
  if (due.length === 1) {
    return { title: `${first.petName}'s next ${first.label}`, body: `It's due ${shotDay(first.dueOn)}. A good time to book it with your vet.` };
  }
  const pets = [...new Set(due.map((d) => d.petName))];
  const who = pets.length > 2 ? "your pets" : join(pets);
  return { title: `Shots coming up for ${who}`, body: `${due.length} are due, the first on ${shotDay(first.dueOn)}. A good time to book with your vet.` };
}

// ── Log filter ─────────────────────────────────────────────────────────

/** What an entry counts as in the log's filter: "shot", "medicine", "brush", "note", or the symptom itself ("shaking"). */
export const logEntryType = (e: { kind: string; symptom: string | null }) => (e.kind === "symptom" ? (e.symptom ?? "other") : e.kind);

/** The filter's choices: only types that are in the log. Shots, medicine and brushing first, then symptoms by how often, then notes. */
export function logFilters(entries: { kind: string; symptom: string | null; label: string }[]): { id: string; label: string; count: number }[] {
  const byType = new Map<string, { id: string; label: string; count: number }>();
  for (const e of entries) {
    const id = logEntryType(e);
    const f = byType.get(id) ?? { id, label: id === "shot" ? "Shots" : id === "medicine" ? "Medicine" : id === "note" ? "Notes" : e.label, count: 0 };
    f.count++;
    byType.set(id, f);
  }
  const rank = (id: string) => (id === "shot" ? 0 : id === "medicine" ? 1 : id === "brush" ? 2 : id === "note" ? 4 : 3);
  return [...byType.values()].sort((a, b) => rank(a.id) - rank(b.id) || b.count - a.count || a.label.localeCompare(b.label));
}
