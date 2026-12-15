/**
 * Petwealth membership: one yearly Shopify subscription per pet, the same price for dogs and cats.
 *
 * - Complete ($349 a year): the Complete Health Kit to start, a follow-up kit at month 6 (fecal
 *   unless the customer picks another).
 * - Essentials ($219 a year): one kit the customer picks to start (fecal, oral or respiratory), and
 *   the same test again at month 6 (unless the customer picks another).
 *
 * Shopify charges yearly and creates the first kit's order. The app creates the month 6 kit as a
 * $0 order. Everything is matched by SKU, never by option names, ids or titles.
 *
 * Pure: no data access.
 */
import type { Panel, Species, TestType } from "./catalog";

export const MEMBERSHIP_PLANS = ["complete", "essentials"] as const;
export type MembershipPlan = (typeof MEMBERSHIP_PLANS)[number];

export const MEMBERSHIP_STATUSES = ["active", "cancelled"] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

/** Regular one-off prices in cents (petwealth.com, Nov 2026). */
export const KIT_PRICE_CENTS: Record<TestType, number> = { fecal: 13900, oral: 12900, respiratory: 12900, complete: 29900 };

/** The Complete Health Kit against its three kits bought one at a time ($397 value). */
export const COMPLETE_KIT_SAVE_CENTS = KIT_PRICE_CENTS.fecal + KIT_PRICE_CENTS.oral + KIT_PRICE_CENTS.respiratory - KIT_PRICE_CENTS.complete;

export interface MembershipPlanInfo {
  id: MembershipPlan;
  name: string;
  priceCents: number;
  /** The Shopify Subscriptions plan (selling plan group) name, as set up in the store. */
  sellingPlanGroup: string;
  /** "save $X" against the same kits bought one at a time (the lowest case). */
  saveCents: number;
  /** What the same year costs one test at a time (the lowest case). */
  oneOffCents: number;
}

export const MEMBERSHIP_PLAN_INFO: Record<MembershipPlan, MembershipPlanInfo> = {
  complete: {
    id: "complete",
    name: "Complete",
    priceCents: 34900,
    sellingPlanGroup: "Complete yearly",
    // Complete Health Kit plus the cheapest single kit: $299 + $129 = $428.
    oneOffCents: KIT_PRICE_CENTS.complete + KIT_PRICE_CENTS.oral,
    saveCents: KIT_PRICE_CENTS.complete + KIT_PRICE_CENTS.oral - 34900,
  },
  essentials: {
    id: "essentials",
    name: "Essentials",
    priceCents: 21900,
    sellingPlanGroup: "Essentials yearly",
    // Two of the cheapest single kit: 2 x $129 = $258.
    oneOffCents: KIT_PRICE_CENTS.oral * 2,
    saveCents: KIT_PRICE_CENTS.oral * 2 - 21900,
  },
};

export const isMembershipPlan = (v: unknown): v is MembershipPlan => (MEMBERSHIP_PLANS as readonly unknown[]).includes(v);

const SPECIES_SKU: Record<Species, string> = { dog: "DOG", cat: "CAT" };
const PANEL_SKU: Record<Panel, string> = { fecal: "FECAL", oral: "ORAL", respiratory: "RESPIRATORY" };

/** PW-MEMBER-COMPLETE-DOG, PW-MEMBER-ESSENTIALS-CAT-ORAL. Essentials needs the first kit. */
export function membershipSku(plan: MembershipPlan, species: Species, firstPanel?: Panel | null): string {
  if (plan === "complete") return `PW-MEMBER-COMPLETE-${SPECIES_SKU[species]}`;
  if (!firstPanel) throw new Error("Essentials needs a first kit");
  return `PW-MEMBER-ESSENTIALS-${SPECIES_SKU[species]}-${PANEL_SKU[firstPanel]}`;
}

export interface ParsedMembershipSku {
  plan: MembershipPlan;
  species: Species;
  /** Essentials only: the kit the member chose to start with. */
  firstPanel: Panel | null;
}

/** The reverse of membershipSku, case-insensitive; null for anything else. */
export function parseMembershipSku(sku: string | null | undefined): ParsedMembershipSku | null {
  const m = /^PW-MEMBER-(COMPLETE|ESSENTIALS)-(DOG|CAT)(?:-(FECAL|ORAL|RESPIRATORY))?$/.exec((sku ?? "").trim().toUpperCase());
  if (!m) return null;
  const plan: MembershipPlan = m[1] === "COMPLETE" ? "complete" : "essentials";
  const species: Species = m[2] === "DOG" ? "dog" : "cat";
  const firstPanel = m[3] ? (m[3].toLowerCase() as Panel) : null;
  if (plan === "complete" && firstPanel) return null;
  if (plan === "essentials" && !firstPanel) return null;
  return { plan, species, firstPanel };
}

export const ALL_MEMBERSHIP_SKUS: string[] = (["dog", "cat"] as const).flatMap((sp) => [
  membershipSku("complete", sp),
  ...(["fecal", "oral", "respiratory"] as const).map((p) => membershipSku("essentials", sp, p)),
]);

/** What a membership order ships first: the Complete Health Kit, or the Essentials pick. */
export function membershipFirstKit(m: Pick<ParsedMembershipSku, "plan" | "firstPanel">): TestType {
  return m.plan === "complete" ? "complete" : m.firstPanel!;
}

/** A released result for one panel: how many targets came back detected, and when. */
export interface PanelFindings {
  panel: Panel;
  detected: number;
  releasedAt: Date;
}

/** Ties go fecal, oral, respiratory. */
const FOLLOW_UP_ORDER: readonly Panel[] = ["fecal", "oral", "respiratory"];

/**
 * Complete's default month 6 test: the panel whose latest result before month 6 found the most.
 * Fecal when nothing was found (or there are no results yet).
 */
export function followUpPanel(results: readonly PanelFindings[], before: Date): Panel {
  const latest = new Map<Panel, PanelFindings>();
  for (const r of results) {
    if (r.releasedAt >= before) continue;
    const seen = latest.get(r.panel);
    if (!seen || r.releasedAt > seen.releasedAt) latest.set(r.panel, r);
  }
  let best: Panel = "fecal";
  let most = 0;
  for (const p of FOLLOW_UP_ORDER) {
    const found = latest.get(p)?.detected ?? 0;
    if (found > most) [best, most] = [p, found];
  }
  return best;
}

/**
 * The month 6 kit: the test the customer picked, if any. Otherwise Essentials repeats the first
 * kit's test, and Complete follows up on what the pet's results found before month 6
 * (followUpPanel), or fecal without them.
 */
export function month6Panel(m: {
  plan: MembershipPlan;
  firstPanel: Panel | null;
  month6PanelChoice?: Panel | null;
  /** The pet's released results, and when month 6 is: only results before it count. */
  findings?: { results: readonly PanelFindings[]; month6At: Date } | null;
}): Panel {
  if (m.month6PanelChoice) return m.month6PanelChoice;
  if (m.plan === "essentials") return m.firstPanel ?? "fecal";
  return m.findings ? followUpPanel(m.findings.results, m.findings.month6At) : "fecal";
}

/**
 * When the month 6 kit ships, as the customer reads it: "Ships this week" in the last 7 days (or
 * once it's due), then "Ships in 2 weeks", "Ships in about a month", then the month and year.
 */
export function month6ShipsLabel(month6At: Date, now = new Date()): string {
  const days = Math.ceil((month6At.getTime() - now.getTime()) / 86_400_000);
  if (days <= 7) return "Ships this week";
  if (days <= 21) return `Ships in ${Math.ceil(days / 7)} weeks`;
  if (days <= 45) return "Ships in about a month";
  return `Ships in ${new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "America/New_York" }).format(month6At)}`;
}

/** How far into the membership year: month 1 to 12, and the share of the year gone (0 to 1). */
export function membershipYearProgress(
  periodStart: Date,
  renewsAt: Date,
  now = new Date(),
): { month: number; fraction: number } {
  const span = renewsAt.getTime() - periodStart.getTime();
  const fraction =
    span > 0 ? Math.min(1, Math.max(0, (now.getTime() - periodStart.getTime()) / span)) : 0;
  let month = 1;
  while (month < 12 && addMonths(periodStart, month).getTime() <= now.getTime()) month++;
  return { month, fraction };
}

// ── Store SKUs for single kits and the Complete Health Kit ──────────────

const KIT_SKU_TEST: Record<TestType, string> = { fecal: "FECAL", oral: "ORAL", respiratory: "RESP", complete: "COMBO" };
const KIT_SKU_SPECIES: Record<Species, string> = { dog: "CAN", cat: "FEL" };

/** The store's kit SKUs: PW-FECAL-CAN-IND, PW-COMBO-FEL-3PK. */
export function kitSku(species: Species, testType: TestType): string {
  return `PW-${KIT_SKU_TEST[testType]}-${KIT_SKU_SPECIES[species]}-${testType === "complete" ? "3PK" : "IND"}`;
}

export const ALL_KIT_SKUS: string[] = (["dog", "cat"] as const).flatMap((sp) =>
  (["fecal", "oral", "respiratory", "complete"] as const).map((t) => kitSku(sp, t)),
);

/**
 * Store product handles, only for reading the public product JSON when the Admin API isn't
 * available. Variants are still matched by SKU inside them.
 */
export const STORE_PRODUCT_HANDLES: string[] = [
  "complete-membership",
  "essentials-membership",
  ...(["dog", "cat"] as const).flatMap((sp) => (["fecal", "oral", "respiratory", "complete"] as const).map((t) => `${sp}-${t}-health-kit`)),
];

// ── Dates ──────────────────────────────────────────────────────────────

/** Calendar months later, clamped to the month's last day (Aug 31 + 6 months = Feb 28). */
export function addMonths(d: Date, months: number): Date {
  const out = new Date(d);
  const day = out.getUTCDate();
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + months);
  const last = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(day, last));
  return out;
}

/** Days after a missed renewal before we stop treating the membership as current. */
export const MEMBERSHIP_GRACE_DAYS = 14;

export type MembershipState = "active" | "ended" | "cancelled";

/** Active until cancelled, or until the renewal date plus a grace period passes with no renewal. */
export function membershipState(m: { status: MembershipStatus; renewsAt: Date }, now = new Date()): MembershipState {
  if (m.status === "cancelled") return "cancelled";
  return now.getTime() > m.renewsAt.getTime() + MEMBERSHIP_GRACE_DAYS * 86_400_000 ? "ended" : "active";
}

/** "$349", "$79": whole dollars when there are no cents. */
export function dollars(cents: number): string {
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
}

/**
 * Delete account: what happens to the pets' memberships. Null when no membership renews. The app
 * can't cancel the Shopify subscription itself, so the team does, and the customer can first.
 */
export function deleteAccountMembershipNotice(petNames: readonly string[]): { title: string; body: string } | null {
  if (!petNames.length) return null;
  const names =
    petNames.length === 1 ? petNames[0]! : `${petNames.slice(0, -1).join(", ")} and ${petNames[petNames.length - 1]}`;
  const one = petNames.length === 1;
  return {
    title: one ? `${names}'s membership ends` : `${names}'s memberships end`,
    body: `Deleting your account ends ${one ? "the membership" : "these memberships"}, and our team cancels the yearly renewal so you aren't charged again. You can also cancel ${one ? "it" : "them"} yourself first in your account on petwealth.com.`,
  };
}
