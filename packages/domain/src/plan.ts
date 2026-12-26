/**
 * The v2 Plan screen ("Kaia's health journey"): the action plan checklist and the pet's log (brushing
 * plus anything noticed at home). Pure rules shared by the API, the web portal and the
 * mobile app.
 *
 * Days are calendar days in the lab's time zone (America/New_York), the same zone the app uses for
 * dates everywhere else, so "today" means the same thing on the web, in the app and in the evening
 * reminder.
 */
import type { Panel } from "./catalog";

// ── Log ────────────────────────────────────────────────────────────────

export const PET_LOG_KINDS = ["brush", "symptom", "note", "shot", "medicine"] as const;
export type PetLogKind = (typeof PET_LOG_KINDS)[number];

/** Brushing on the log, and the button that adds it. */
export const BRUSH_LABEL = "Brushed teeth";

/**
 * Things a pet parent can notice and log. `panel` ties a symptom to the test that looks at that
 * area. Plain words: what you see, never a condition.
 */
export const PET_SYMPTOMS = [
  { id: "irregular_poop", label: "Irregular poop", panel: "fecal" },
  { id: "vomiting", label: "Vomiting", panel: "fecal" },
  { id: "bleeding_gums", label: "Bleeding gums", panel: "oral" },
  { id: "bad_breath", label: "Bad breath", panel: "oral" },
  { id: "broken_tooth", label: "Lost or broken tooth", panel: "oral" },
  { id: "cough_sneeze", label: "Coughing or sneezing", panel: "respiratory" },
  { id: "shaking", label: "Shaking", panel: null },
  { id: "low_energy", label: "Low energy", panel: null },
  { id: "not_eating", label: "Not eating", panel: null },
  { id: "other", label: "Something else", panel: null },
] as const satisfies readonly { id: string; label: string; panel: Panel | null }[];

export type PetSymptom = (typeof PET_SYMPTOMS)[number]["id"];
export const isPetSymptom = (v: unknown): v is PetSymptom => PET_SYMPTOMS.some((s) => s.id === v);
export const symptomLabel = (id: string) => PET_SYMPTOMS.find((s) => s.id === id)?.label ?? "Something else";

/** Longest note we keep. */
export const PET_LOG_NOTE_MAX = 500;

/** The evening log reminder goes to people who logged anything for a pet in this many days. */
export const LOG_REMINDER_ACTIVE_DAYS = 14;

// ── Days ───────────────────────────────────────────────────────────────

export const PLAN_TIME_ZONE = "America/New_York";

/** "2026-12-14": the calendar day in the lab's time zone. */
export function planDay(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: PLAN_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** Add whole days to a yyyy-mm-dd day. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const isPlanDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) && addDays(v, 0) === v;


/** "December 2026", for the Plan eyebrow. */
export function planMonth(day: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
}



/** "Today", "Yesterday" or "Dec 9", for the log list. */
export function relativeDay(day: string, today: string): string {
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  // A day from an earlier year carries the year, so a long log never mixes up two Decembers.
  const year = day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year, timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
}

// ── Streak ─────────────────────────────────────────────────────────────

/**
 * Days in a row with a brush. A streak stays alive through today until the day is over: brushed
 * yesterday but not yet today still counts, so the number doesn't drop to 0 every morning.
 */
export function brushStreak(days: Iterable<string>, today: string): { current: number; brushedToday: boolean; best: number } {
  const set = new Set(days);
  const brushedToday = set.has(today);
  let current = 0;
  for (let d = brushedToday ? today : addDays(today, -1); set.has(d); d = addDays(d, -1)) current++;
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of [...set].sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { current, brushedToday, best };
}

// ── Action plan ────────────────────────────────────────────────────────

export interface PlanItem {
  /** Stable per result, so a new result brings a fresh checklist and old ticks stay put. */
  key: string;
  title: string;
  body: string | null;
  panel: Panel | null;
}

/** The bits of a result the plan needs. */
export interface PlanResult {
  kitCode: string;
  panel: Panel;
  status: "ready" | "processing";
  date: string;
  detected: number;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

/** Newest released result on each panel, newest first. */
export function newestPerPanel<R extends PlanResult>(results: R[]): R[] {
  const ready = results.filter((r) => r.status === "ready").sort((a, b) => b.date.localeCompare(a.date));
  return ready.filter((r, i) => ready.findIndex((o) => o.panel === r.panel) === i);
}

/**
 * The action plan for one pet, from its newest released result on each panel:
 *  - "Read Kaia's results" first;
 *  - for each panel with something detected: the approved AI summary's next steps when there is
 *    one (`aiSteps`, by kit code), otherwise the standard steps for that panel (`stepsFor`);
 *  - the same step from two panels ("Share these results with your vet") shows once.
 * A pet whose newest results are all clear gets no checklist (the screen says so instead).
 */
export function planItems(
  petName: string,
  results: PlanResult[],
  stepsFor: (panel: Panel, detected: number) => { title: string; body: string }[],
  aiSteps: Map<string, string[]> = new Map(),
): PlanItem[] {
  const newest = newestPerPanel(results);
  const flagged = newest.filter((r) => r.detected > 0);
  if (!flagged.length) return [];

  const items: PlanItem[] = [{ key: `${flagged[0]!.kitCode}:read`, title: `Read ${petName}'s results`, body: null, panel: null }];
  const seen = new Set<string>();
  for (const r of flagged) {
    const ai = aiSteps.get(r.kitCode)?.map((s) => s.trim()).filter(Boolean);
    const steps = ai?.length ? ai.map((title) => ({ title, body: null as string | null })) : stepsFor(r.panel, r.detected);
    for (const step of steps) {
      const id = slug(step.title);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      items.push({ key: `${r.kitCode}:${ai?.length ? "ai:" : ""}${id}`, title: step.title, body: step.body, panel: r.panel });
    }
  }
  return items;
}

// ── Evening reminder ───────────────────────────────────────────────────

/**
 * The evening nudge to log, for people who logged something for a pet lately but nothing today.
 * Calm and open: what's new, never a streak to keep or a guilt trip.
 */
export function logReminderCopy(names: string[]): { title: string; body: string } {
  const who = names.length === 1 ? names[0]! : names.length === 2 ? names.join(" or ") : "your pets";
  return { title: `Anything new with ${who}?`, body: "Log poop, gums, coughing or brushing in a few taps." };
}
