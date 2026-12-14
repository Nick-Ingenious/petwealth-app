/**
 * The v2 Plan screen ("Kaia's health journey"): the action plan checklist, the daily log and the
 * brushing streak. Pure rules shared by the API, the web portal and the mobile app.
 *
 * Days are calendar days in the lab's time zone (America/New_York), the same zone the app uses for
 * dates everywhere else, so "today" means the same thing on the web, in the app and in the evening
 * reminder.
 */
import type { Panel } from "./catalog";

// ── Log ────────────────────────────────────────────────────────────────

export const PET_LOG_KINDS = ["brush", "symptom", "note"] as const;
export type PetLogKind = (typeof PET_LOG_KINDS)[number];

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
  { id: "low_energy", label: "Low energy", panel: null },
  { id: "not_eating", label: "Not eating", panel: null },
  { id: "other", label: "Something else", panel: null },
] as const satisfies readonly { id: string; label: string; panel: Panel | null }[];

export type PetSymptom = (typeof PET_SYMPTOMS)[number]["id"];
export const isPetSymptom = (v: unknown): v is PetSymptom => PET_SYMPTOMS.some((s) => s.id === v);
export const symptomLabel = (id: string) => PET_SYMPTOMS.find((s) => s.id === id)?.label ?? "Something else";

/** Longest note we keep. */
export const PET_LOG_NOTE_MAX = 500;

/** How far back a brush can be logged or taken back (the week strip on Plan). */
export const BRUSH_BACKFILL_DAYS = 7;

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

/** The last `n` days ending today, oldest first. */
export const lastDays = (today: string, n = BRUSH_BACKFILL_DAYS) => Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));

/** "December 2026", for the Plan eyebrow. */
export function planMonth(day: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
}

/** "M" for Monday, for the week strip. */
export const weekdayLetter = (day: string) => new Intl.DateTimeFormat("en-US", { weekday: "narrow", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

/** "Monday, December 14", for accessible labels. */
export const dayLabel = (day: string) => new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

/** "Today", "Yesterday" or "Dec 9", for the log list. */
export function relativeDay(day: string, today: string): string {
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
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
 * The evening push when today's brush isn't logged yet. Sent only to people who brushed in the
 * last week, so it keeps a routine going rather than nagging. Calm, no guilt.
 */
export function brushReminderCopy(pets: { name: string; streak: number }[]): { title: string; body: string } {
  if (pets.length === 1) {
    const p = pets[0]!;
    return p.streak > 0
      ? { title: `Brushing time for ${p.name}?`, body: `Log today's brush to keep ${p.name}'s ${p.streak}-day streak going.` }
      : { title: `Brushing time for ${p.name}?`, body: "A few minutes tonight picks the routine back up." };
  }
  const names = pets.map((p) => p.name);
  const list = names.length === 2 ? names.join(" and ") : "your pets";
  return { title: "Brushing time?", body: `Log today's brush for ${list} to keep the routine going.` };
}
