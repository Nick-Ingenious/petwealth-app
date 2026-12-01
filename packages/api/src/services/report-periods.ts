/**
 * Date and number helpers for the monthly report. Pure functions, so the
 * period maths can be unit tested without a database. Months run in US
 * Eastern time (the business's day), like Shopify's own reports.
 */

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DAY = 86_400_000;
const WEEK = 7 * DAY;

export interface ReportPeriod {
  /** "YYYY-MM" */
  month: string;
  /** "November 2026" */
  monthLabel: string;
  from: Date;
  /** Exclusive. Now, for the current month. */
  to: Date;
  /** The same span at the start of the month before, for comparisons. */
  prevFrom: Date;
  prevTo: Date;
  /** True while the month is still running. */
  isPartial: boolean;
  /** "Nov 1-28, 2026" */
  label: string;
  /** "Oct 1-28" */
  prevLabel: string;
  /** "October" */
  prevMonthLabel: string;
}

export const REPORT_TIME_ZONE = "America/New_York";

const zoneParts = new Intl.DateTimeFormat("en-US", {
  timeZone: REPORT_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
});

/** The Eastern wall-clock time of `d`, as a Date whose UTC fields read that wall clock. */
export function easternWallClock(d: Date): Date {
  const p = Object.fromEntries(zoneParts.formatToParts(d).map((x) => [x.type, x.value]));
  return new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second), d.getUTCMilliseconds()));
}

/** Midnight Eastern at the start of year/month(0-based)/day, as a real instant. Handles daylight saving. */
export function easternMidnight(year: number, month0: number, day = 1): Date {
  const wall = Date.UTC(year, month0, day);
  let t = wall - (easternWallClock(new Date(wall)).getTime() - wall);
  t = wall - (easternWallClock(new Date(t)).getTime() - t);
  return new Date(t);
}

export const monthKey = (d: Date) => {
  const w = easternWallClock(d);
  return `${w.getUTCFullYear()}-${String(w.getUTCMonth() + 1).padStart(2, "0")}`;
};

const monthLabel = (d: Date) => {
  const w = easternWallClock(d);
  return `${MONTH_LONG[w.getUTCMonth()]} ${w.getUTCFullYear()}`;
};

/** "Nov 1-7", "Nov 29", for a half-open [from, to) range inside one month, in Eastern dates. */
export function dayRangeLabel(from: Date, to: Date): string {
  const a = easternWallClock(from);
  const b = easternWallClock(new Date(to.getTime() - 1));
  const first = a.getUTCDate();
  const last = b.getUTCDate();
  const m = MONTH_SHORT[a.getUTCMonth()];
  return first === last ? `${m} ${first}` : `${m} ${first}-${last}`;
}

/** The report month for `?month=YYYY-MM`; anything missing, malformed or in the future falls back to this month. */
export function resolvePeriod(month: string | undefined, now: Date): ReportPeriod {
  const today = easternWallClock(now);
  let [y, m0] = [today.getUTCFullYear(), today.getUTCMonth()];
  const m = month?.match(/^(\d{4})-(\d{2})$/);
  if (m) {
    const [py, pm0] = [Number(m[1]), Number(m[2]) - 1];
    if (pm0 >= 0 && pm0 <= 11 && py * 12 + pm0 <= y * 12 + m0) [y, m0] = [py, pm0];
  }
  const from = easternMidnight(y, m0);
  const end = easternMidnight(y, m0 + 1);
  const isPartial = now < end;
  const to = isPartial ? now : end;
  const prevFrom = easternMidnight(y, m0 - 1);
  // A month so far is compared with the same days of the month before; a finished month with the whole month before.
  const prevTo = isPartial ? new Date(Math.min(from.getTime(), prevFrom.getTime() + (to.getTime() - from.getTime()))) : from;
  return {
    month: monthKey(from),
    monthLabel: monthLabel(from),
    from,
    to,
    prevFrom,
    prevTo,
    isPartial,
    label: `${dayRangeLabel(from, to)}, ${easternWallClock(from).getUTCFullYear()}`,
    prevLabel: dayRangeLabel(prevFrom, prevTo),
    prevMonthLabel: MONTH_LONG[easternWallClock(prevFrom).getUTCMonth()]!,
  };
}

/** Seven-day buckets from the 1st (1-7, 8-14, ...), on Eastern calendar days. The last one may be short. */
export function weekBuckets(from: Date, to: Date): { label: string; from: Date; to: Date }[] {
  const out: { label: string; from: Date; to: Date }[] = [];
  const w = easternWallClock(from);
  for (let i = 0; ; i++) {
    const a = easternMidnight(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate() + i * 7);
    if (a >= to) break;
    const next = easternMidnight(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate() + (i + 1) * 7);
    const b = next < to ? next : to;
    out.push({ label: dayRangeLabel(a, b), from: a, to: b });
  }
  return out;
}

/** Which weekBuckets() index a timestamp falls in (Eastern calendar days). */
export const weekIndex = (at: Date, from: Date) =>
  Math.floor(Math.round((dayStart(easternWallClock(at)) - dayStart(easternWallClock(from))) / DAY) / 7);
const dayStart = (wall: Date) => Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate());

/** The last twelve months, newest first, for the month picker. */
export function recentMonths(now: Date, count = 12): { value: string; label: string }[] {
  return Array.from({ length: count }, (_, i) => {
    const today = easternWallClock(now);
    const d = easternMidnight(today.getUTCFullYear(), today.getUTCMonth() - i);
    return { value: monthKey(d), label: monthLabel(d) };
  });
}

export const pctChange = (cur: number, prev: number) => (prev === 0 ? null : Math.round(((cur - prev) / prev) * 100));

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Lab turnaround buckets. The first four sit inside the 48 hour promise. */
export const TURNAROUND_BINS = [
  { label: "0-12 h", maxHours: 12, onTime: true },
  { label: "12-24 h", maxHours: 24, onTime: true },
  { label: "24-36 h", maxHours: 36, onTime: true },
  { label: "36-48 h", maxHours: 48, onTime: true },
  { label: "48-72 h", maxHours: 72, onTime: false },
  { label: "72 h+", maxHours: Infinity, onTime: false },
] as const;

export const PROMISE_HOURS = 48;

export function binTurnarounds(hours: number[]) {
  const counts = TURNAROUND_BINS.map(() => 0);
  for (const h of hours) counts[TURNAROUND_BINS.findIndex((b) => h <= b.maxHours)]! += 1;
  return TURNAROUND_BINS.map((b, i) => ({ label: b.label, onTime: b.onTime, n: counts[i]! }));
}
