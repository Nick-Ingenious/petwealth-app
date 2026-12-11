/**
 * MOCKUP DATA for the refer-a-friend and membership screens. Design review only: nothing here is
 * live, nothing is saved, and no payment is taken.
 *
 * Referral offer (from the owner, Dec 5 2026): 20% off the friend's first order, and 20% off the
 * referrer's next order. Membership prices are placeholders ("$XX") until they're approved; the
 * only other real numbers are the regular kit prices (copy-and-claims.md, Nov 2026).
 *
 * The mobile app has an identical copy at apps/mobile/src/components/revenue/data.ts: keep the two in sync.
 */

/** Placeholder for any amount that isn't decided yet. Screens render it highlighted. */
export const TBD = "$XX";

export type TestPanel = "fecal" | "oral" | "respiratory";
export type PetSpecies = "dog" | "cat";

/** Regular one-off prices on petwealth.com (same for dog and cat). */
export const REGULAR_PRICE = { fecal: 139, oral: 129, respiratory: 129, complete: 299 } as const;

export const PANEL_NAME: Record<TestPanel, string> = { fecal: "Fecal", oral: "Oral", respiratory: "Respiratory" };

// ── Refer a friend ──────────────────────────────────────────────────────

export const REFERRAL = {
  percent: "20%",
  friendGets: "20% off their first order",
  youGet: "20% off your next order",
  trigger: "once their first order ships",
  linkBase: "petwealth.com/r/",
  shareSubject: "20% off at-home health testing for your pet",
  shareBody: (link: string) =>
    `I've been using Petwealth to check in on my pet's health at home. Here's 20% off your first order: https://${link}`,
} as const;

/** A personal code from the customer's first name (mock: the real one would come from the server). */
export function referralCode(firstName: string | null | undefined): string {
  const base = (firstName ?? "").trim().split(/\s+/)[0]?.replace(/[^a-z]/gi, "").toUpperCase().slice(0, 8);
  return `${base || "FRIEND"}20`;
}

export type InviteStatus = "invited" | "joined" | "pending" | "earned" | "expired";

export const INVITE_STATUS: Record<InviteStatus, { label: string; tone: "neutral" | "lilac" | "amber" | "green" | "muted"; detail: string }> = {
  invited: { label: "Invite sent", tone: "neutral", detail: "Waiting for them to open your link" },
  joined: { label: "Signed up", tone: "lilac", detail: "They have an account, no order yet" },
  pending: { label: "Reward pending", tone: "amber", detail: "They ordered. Your 20% unlocks once it ships" },
  earned: { label: "Reward earned", tone: "green", detail: "20% off your next order is ready" },
  expired: { label: "Expired", tone: "muted", detail: "The invite ran out before they ordered" },
};

export interface Invite {
  id: string;
  name: string;
  via: "Text" | "Email" | "Link";
  sent: string;
  status: InviteStatus;
}

export const INVITES: Invite[] = [
  { id: "i1", name: "Priya S.", via: "Text", sent: "Nov 28", status: "earned" },
  { id: "i2", name: "jordan.k@…", via: "Email", sent: "Nov 24", status: "pending" },
  { id: "i3", name: "Sam T.", via: "Link", sent: "Nov 19", status: "joined" },
  { id: "i4", name: "Alex R.", via: "Text", sent: "Dec 2", status: "invited" },
  { id: "i5", name: "Chris M.", via: "Email", sent: "Sep 30", status: "expired" },
];

// ── Membership ──────────────────────────────────────────────────────────
//
// Framed as a health membership, not a kit subscription: the member pays monthly for an ongoing
// relationship (scheduled checks, a timeline of results, next steps, vet support), and kits are
// how the checks arrive. Monthly billing is a proposal for review, like every $XX here.

export type BenefitIcon = "schedule" | "timeline" | "plan" | "vet" | "price";

export interface Benefit {
  icon: BenefitIcon;
  title: string;
  body: string;
}

export const MEMBERSHIP = {
  name: "Petwealth Membership",
  headline: "Stay ahead of your pet's health.",
  intro:
    "Pets often hide how they feel. Membership keeps a regular check on what's happening inside, shows how it changes over time, and turns every result into next steps for happier, healthier years together.",
  /** Shared by every tier. Vet support and member pricing are proposals to confirm before launch. */
  benefits: [
    { icon: "schedule", title: "Health checks on a schedule", body: "At-home tests arrive when it's time, so prevention becomes routine." },
    { icon: "timeline", title: "Your pet's health timeline", body: "Every result in one place, compared with the last, so you can see what's changing." },
    { icon: "plan", title: "A personal care plan", body: "Clear next steps after every result. Answers you can act on." },
    { icon: "vet", title: "Vet support", body: "Talk through any result with a licensed vet." },
    { icon: "price", title: "Member pricing", body: "Save on any extra test between checks." },
  ] as Benefit[],
  billing: "a month",
  cancelAnytime: "Change or cancel anytime in the app.",
} as const;

export type PlanId = "quarterly" | "complete" | "multi-pet";

export interface Plan {
  id: PlanId;
  /** Tier name, shown as "{name} membership". */
  name: string;
  /** One line under the name: the health outcome first. */
  summary: string;
  /** How often a health check (kit) arrives. */
  cadence: string;
  every: string;
  months: number;
  kit: "single" | "complete";
  multiPet: boolean;
  tag?: string;
  /** Testing included per pet per year at regular one-off prices, for the value line. */
  testingValue: number;
  blurb: string;
  /** The testing this tier includes (the shared benefits list the rest). */
  includes: string[];
}

export const PLANS: Plan[] = [
  {
    id: "quarterly",
    name: "Essential",
    summary: "Keep a close eye on one area of health",
    cadence: "A health check every 3 months",
    every: "every 3 months",
    months: 3,
    kit: "single",
    multiPet: false,
    testingValue: REGULAR_PRICE.fecal * 4,
    blurb: "For a pet with one area to watch. Check it every season and see the trend, even when there are no obvious symptoms.",
    includes: [
      "Your choice of the fecal, oral or respiratory test",
      "A health check every 3 months, 4 a year",
      "Switch tests between checks",
      "Free shipping and a prepaid return label",
      "Results in 24 to 48 hours* in the app",
    ],
  },
  {
    id: "complete",
    name: "Complete",
    summary: "Your pet's full health picture, twice a year",
    cadence: "A full health check every 6 months",
    every: "every 6 months",
    months: 6,
    kit: "complete",
    multiPet: false,
    tag: "Full picture",
    testingValue: REGULAR_PRICE.complete * 2,
    blurb: "Fecal, oral and respiratory testing together, twice a year. The fullest view of your pet's wellbeing, and how it changes over time.",
    includes: [
      "Fecal, oral and respiratory testing",
      "A full health check every 6 months",
      "Free shipping and a prepaid return label",
      "Results in 24 to 48 hours* in the app",
    ],
  },
  {
    id: "multi-pet",
    name: "Household",
    summary: "Complete membership for every pet at home",
    cadence: "A full health check every 6 months",
    every: "every 6 months",
    months: 6,
    kit: "complete",
    multiPet: true,
    testingValue: REGULAR_PRICE.complete * 2,
    blurb: "One membership for the whole household. Every dog and cat gets a full health check twice a year, with each pet's own timeline and care plan.",
    includes: [
      "Complete membership for each pet (2 to 4 pets)",
      "Dogs and cats on one membership, checks shipped together",
      "A timeline and care plan for each pet",
      "Free shipping and a prepaid return label for each kit",
      "Results in 24 to 48 hours* in the app",
    ],
  },
];

export const RESULTS_FOOTNOTE = "*Once your sample reaches our lab.";

export function planById(id: string | null | undefined): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}

export interface MockPet {
  id: string;
  name: string;
  species: PetSpecies;
}

/** Sample household for the mockups (the real screens would list the customer's own pets). */
export const MOCK_PETS: MockPet[] = [
  { id: "luna", name: "Luna", species: "cat" },
  { id: "bear", name: "Bear", species: "dog" },
  { id: "miso", name: "Miso", species: "cat" },
];

export function kitLabel(plan: Plan, species: PetSpecies, panel: TestPanel = "fecal"): string {
  const s = species === "dog" ? "Dog" : "Cat";
  return plan.kit === "complete" ? `${s} Complete Health Kit` : `${s} ${PANEL_NAME[panel]} Health Kit`;
}

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

export function addMonths(d: Date, months: number): Date {
  const n = new Date(d);
  n.setMonth(n.getMonth() + months);
  return n;
}

export const fmtDate = (d: Date) => dateFmt.format(d);

/** The sample membership shown on "My membership". */
export function mockSubscription(now = new Date()) {
  const plan = planById("complete")!;
  const started = addMonths(now, -5);
  const next = addMonths(started, plan.months);
  return {
    plan,
    pets: [MOCK_PETS[0]!],
    status: "active" as const,
    started,
    next,
    following: addMonths(next, plan.months),
    card: "Card on file, managed by Stripe",
    shipTo: "Address on file",
    history: [{ date: started, label: "Cat Complete Health Kit for Luna", status: "Results ready" }],
  };
}
