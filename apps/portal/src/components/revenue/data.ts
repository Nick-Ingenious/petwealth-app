/**
 * MOCKUP DATA for the refer-a-friend and subscription screens. Design review only: nothing here is
 * live, nothing is saved, and no payment is taken.
 *
 * Referral offer (from the owner, Dec 5 2026): 20% off the friend's first order, and 20% off the
 * referrer's next order. Subscription prices are placeholders ("$XX") until they're approved; the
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

// ── Subscriptions ───────────────────────────────────────────────────────

export type PlanId = "quarterly" | "complete" | "multi-pet";

export interface Plan {
  id: PlanId;
  name: string;
  /** One line under the name. */
  summary: string;
  cadence: string;
  /** Short form for prices: "every 3 months". */
  every: string;
  months: number;
  kit: "single" | "complete";
  multiPet: boolean;
  tag?: string;
  /** Regular price per shipment per pet, for the "from" line. */
  regularFrom: number;
  blurb: string;
  includes: string[];
}

export const PLANS: Plan[] = [
  {
    id: "quarterly",
    name: "Quarterly Test",
    summary: "One test for one pet, every 3 months",
    cadence: "Every 3 months",
    every: "every 3 months",
    months: 3,
    kit: "single",
    multiPet: false,
    regularFrom: REGULAR_PRICE.oral,
    blurb: "Pick the fecal, oral or respiratory test and keep an eye on it all year. Test routinely, even when symptoms aren't obvious.",
    includes: [
      "Your choice of the fecal, oral or respiratory test",
      "A new kit every 3 months, 4 a year",
      "Free shipping and a prepaid return label",
      "Results in 24 to 48 hours* in the app",
      "Skip, change or cancel anytime",
    ],
  },
  {
    id: "complete",
    name: "Complete Health",
    summary: "The Complete Health Kit, twice a year",
    cadence: "Every 6 months",
    every: "every 6 months",
    months: 6,
    kit: "complete",
    multiPet: false,
    tag: "All 3 tests",
    regularFrom: REGULAR_PRICE.complete,
    blurb: "Fecal, oral and respiratory testing in one box, every 6 months. The fullest picture of your pet's health, on a schedule.",
    includes: [
      "Fecal, oral and respiratory tests in one box",
      "A new Complete Health Kit every 6 months",
      "Free shipping and a prepaid return label",
      "Results in 24 to 48 hours* in the app",
      "Skip, change or cancel anytime",
    ],
  },
  {
    id: "multi-pet",
    name: "Multi-Pet",
    summary: "A Complete Health Kit for each pet, twice a year",
    cadence: "Every 6 months",
    every: "every 6 months",
    months: 6,
    kit: "complete",
    multiPet: true,
    regularFrom: REGULAR_PRICE.complete,
    blurb: "One plan for the whole household: a Complete Health Kit for every dog and cat, all shipped together.",
    includes: [
      "A Complete Health Kit for each pet (2 to 4 pets)",
      "Dogs and cats on one plan, shipped together",
      "Free shipping and a prepaid return label for each kit",
      "Results in 24 to 48 hours* in the app",
      "Add or remove a pet anytime",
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

/** The sample subscription shown on "My subscription". */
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
