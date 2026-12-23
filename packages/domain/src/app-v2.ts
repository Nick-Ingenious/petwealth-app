/**
 * Presentation rules for the v2 customer app (Home, Results, Kits), shared by the web portal and
 * the mobile app so both say and draw the same thing. Pure: no data access.
 */
import type { Panel } from "./catalog";
import type { KitStatus } from "./kit-lifecycle";
import { month6ShipsLabel } from "./membership";

/** Status colors (traffic-light palette: interface states only). */
export const V2_STATUS = { detected: "#F26B1D", clear: "#2FA866", pending: "#C9C2B8", none: "#C9C2B8" } as const;

export const V2_PANEL_NAME: Record<Panel, string> = { fecal: "Fecal", oral: "Oral", respiratory: "Respiratory" };

/** The bits of a result the summary pieces need. */
export interface V2ResultSummary {
  status: "ready" | "processing";
  tested: number;
  detected: number;
}

export type V2PetStatus = "attention" | "pending" | "clear" | "none";

/**
 * Where a pet stands (something to look at, at the lab, all clear, nothing yet) and the result
 * behind it: the one with findings if there is one, else the newest. Each panel is judged by its
 * newest result, so a clear oral test doesn't hide fecal findings.
 */
export function v2PetStatus<R extends V2ResultSummary & { petId: string | null; panel: Panel; date: string }>(
  results: R[],
  petId: string,
): { status: V2PetStatus; result: R | null } {
  const mine = results.filter((r) => r.petId === petId).sort((a, b) => b.date.localeCompare(a.date));
  const result = mine[0] ?? null;
  if (!result) return { status: "none", result };
  const newestPerPanel = mine.filter((r, i) => mine.findIndex((o) => o.panel === r.panel) === i);
  const flagged = newestPerPanel.find((r) => r.status === "ready" && r.detected > 0);
  if (flagged) return { status: "attention", result: flagged };
  if (newestPerPanel.some((r) => r.status === "processing")) return { status: "pending", result };
  return { status: "clear", result };
}

/** Heading for a kit the customer has mailed: on its way until the lab scans it in, then at the lab. */
export function v2ShippedTitle(status: KitStatus): string {
  return ["received_at_lab", "processing", "rerun", "completed"].includes(status) ? "At the lab" : "On its way to the lab";
}

/** "2 findings to review" / "All clear" / "Results on the way". */
export function v2Headline(r: V2ResultSummary): string {
  if (r.status === "processing") return "Results on the way";
  return r.detected === 0 ? "All clear" : `${r.detected} finding${r.detected === 1 ? "" : "s"} to review`;
}

/**
 * "2 detected · 26 not detected · 28 tested" and friends, under a result's headline. A processing
 * result ends in "*": show V2_LAB_FOOTNOTE under it.
 */
export const V2_LAB_FOOTNOTE = "*Once your sample reaches our lab.";

export function v2Counts(r: V2ResultSummary): string {
  if (r.status === "processing") return "Usually 24 to 48 hours.*";
  if (r.detected) return `${r.detected} detected · ${r.tested - r.detected} not detected · ${r.tested} tested`;
  return r.tested ? `Nothing detected · ${r.tested} tested` : "Nothing detected";
}

/**
 * Findings bar, sized to the test: one green segment for everything that came back clear, then one
 * pill per finding. A finding never drops below about an eighth of the bar so it stays visible on
 * a 28-target panel.
 */
export function v2BarSegments(r: V2ResultSummary): { color: string; flex: number }[] {
  if (r.status === "processing") return [{ color: V2_STATUS.pending, flex: 1 }];
  const clear = Math.max(0, r.tested - r.detected);
  const pill = Math.max(1, r.tested * 0.12);
  return [
    ...(clear > 0 ? [{ color: V2_STATUS.clear, flex: clear }] : []),
    ...Array.from({ length: r.detected }, () => ({ color: V2_STATUS.detected, flex: pill })),
  ];
}

/** Next steps when something was detected, by panel. Calm, and the vet makes the call. */
const NEXT_STEPS: Record<Panel, { title: string; body: string }[]> = {
  oral: [
    { title: "Share these results with your vet", body: "Ask about a dental exam. Your vet can confirm what's happening below the gumline." },
    { title: "Start a brushing routine", body: "A few minutes a day with a pet toothpaste helps keep the gumline clean." },
    { title: "Recheck in 6 months", body: "A follow-up oral test shows what's changed." },
  ],
  fecal: [
    { title: "Share these results with your vet", body: "Your vet can confirm the finding and talk you through what to do next." },
    { title: "Keep things clean at home", body: "Clean up stool or the litter box promptly and wash your hands after. Some fecal pathogens can pass to people." },
    { title: "Retest after your vet's plan", body: "A follow-up fecal test shows whether it has cleared." },
  ],
  respiratory: [
    { title: "Share these results with your vet", body: "Your vet can confirm the finding and recommend care." },
    { title: "Keep an eye on symptoms", body: "Watch for coughing, sneezing or nasal discharge, and call your vet if they get worse." },
    { title: "Retest after your vet's plan", body: "A follow-up respiratory test shows whether it has cleared." },
  ],
};

const CLEAR_STEPS = [{ title: "Nothing to act on", body: "Keep up the routine. Testing again in 6 months gives you a baseline to compare against." }];

export const v2NextSteps = (panel: Panel, detected: number) => (detected ? NEXT_STEPS[panel] : CLEAR_STEPS);

/** What the Plan needs to know about a pet's membership's month 6 kit. */
export interface V2MemberMonth6 {
  month6Panel: Panel;
  month6At: string;
  month6Sent: boolean;
  month6Changeable: boolean;
}

/**
 * Next steps for a member's pet. The last step of each panel (recheck or retest) would have them
 * buy a test the membership already includes, so it points to the month 6 kit instead: the kit
 * itself when it's that test, else how to switch it while they still can.
 */
export function v2MemberNextSteps(m: V2MemberMonth6, now = new Date()) {
  return (panel: Panel, detected: number): { title: string; body: string }[] => {
    const steps = v2NextSteps(panel, detected);
    if (!detected) return steps;
    const name = V2_PANEL_NAME[panel];
    const retest =
      m.month6Panel === panel
        ? {
            title: `Month 6 ${name.toLowerCase()} test`,
            body: m.month6Sent
              ? "On its way to you, included in the membership."
              : `${month6ShipsLabel(new Date(m.month6At), now)}, included in the membership. Nothing to buy.`,
          }
        : m.month6Changeable
          ? {
              title: `Make month 6 a ${name.toLowerCase()} test`,
              body: `Your included month 6 test is ${V2_PANEL_NAME[m.month6Panel].toLowerCase()}. Switch it to ${name.toLowerCase()} in Manage membership if your vet suggests a follow-up.`,
            }
          : steps.at(-1)!;
    return [...steps.slice(0, -1), retest];
  };
}

/** "What it means", in plain words. Always ends by pointing to the vet. */
export function v2WhatItMeans(panel: Panel, detected: number, petName: string): string {
  const lead = detected
    ? panel === "oral"
      ? `We found bacteria linked to gum disease in ${petName}'s sample. Finding them early, before there are signs, gives you and your vet more options.`
      : `We found ${detected} pathogen${detected === 1 ? "" : "s"} in ${petName}'s sample. Finding them early gives you and your vet more options.`
    : `None of the pathogens on this panel were found in ${petName}'s sample. A clear result is a good baseline to compare against next time.`;
  return `${lead} These results show what was detected, not a condition. Your vet can tell you what it means for your pet.`;
}

/** Past this many pets, the pet chips become one picker with search. */
export const V2_MAX_PET_CHIPS = 4;

/** "Dec 9, 2026" in the lab's time zone. */
export function v2Date(iso: string, withYear = true): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}), timeZone: "America/New_York" }).format(new Date(iso));
}

/** The first app version with the v2 screens (Plan, log, Refer a friend). */
export const APP_V2_MIN_VERSION = "1.0.2";

/**
 * Whether an app version ("1.0.2") has the v2 screens. A missing or odd version (builds before
 * 1.0.2 didn't send one) counts as no, so pushes that open v2 screens never reach an older app.
 */
export function appVersionHasV2(version: string | null | undefined): boolean {
  const parse = (v: string) => (/^\d+(\.\d+){0,2}$/.test(v) ? v.split(".").map(Number) : null);
  const have = version ? parse(version.trim()) : null;
  const need = parse(APP_V2_MIN_VERSION)!;
  if (!have) return false;
  for (let i = 0; i < 3; i++) {
    const a = have[i] ?? 0;
    const b = need[i] ?? 0;
    if (a !== b) return a > b;
  }
  return true;
}
