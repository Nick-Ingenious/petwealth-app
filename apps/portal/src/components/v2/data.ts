/**
 * SAMPLE DATA for the v2 customer app redesign mockups (web and mobile). Design review only:
 * nothing here is live, nothing is saved, no payment is taken.
 *
 * Decided by the owner (Dec 2026): membership is annual. Complete $349 per pet per year (Complete
 * Health Kit, then one follow-up single test at month 6); Essentials $199 per pet per year (two
 * single tests). Referral: $30 off for both sides. One-off prices from copy-and-claims.md (Nov 2026).
 *
 * The mobile app has an identical copy at apps/mobile/src/components/v2/data.ts: keep them in sync.
 */

import { PATHOGENS, labPanelCodeFor } from "@petwealth/domain";

export type Panel = "fecal" | "oral" | "respiratory";
export type Species = "dog" | "cat";

export const PANEL_NAME: Record<Panel, string> = { fecal: "Fecal", oral: "Oral", respiratory: "Respiratory" };

/** Status colors (traffic-light palette: interface states only). */
export const STATUS = { detected: "#F26B1D", clear: "#2FA866", pending: "#C9C2B8" } as const;

// ── Pets ────────────────────────────────────────────────────────────────

export interface Pet {
  id: string;
  name: string;
  species: Species;
  breed: string;
  age: string;
  weight: string;
  /** Possessive pronoun used in copy ("share results with her vet"). */
  pron: "her" | "his";
  member: boolean;
  /** Sample photo (web: /public path; mobile maps it to a require()). */
  photo: "hero-dog" | null;
  sex: "female" | "male";
  /** ISO date, for the edit form. */
  birthday: string;
  spayedNeutered: boolean;
  /** Breeder accounts: the group the pet belongs to, e.g. a litter. */
  group?: string;
}

export const PETS: Pet[] = [
  { id: "kaia", name: "Mochi", species: "dog", breed: "Japanese Chin", age: "5 yrs 3 mos", weight: "11 lbs", pron: "her", member: true, photo: "hero-dog", sex: "female", birthday: "2021-09-04", spayedNeutered: true },
  { id: "miso", name: "Miso", species: "cat", breed: "Domestic Shorthair", age: "4 yrs 2 mos", weight: "10 lbs", pron: "his", member: false, photo: null, sex: "male", birthday: "2022-10-11", spayedNeutered: true },
];

export const petById = (id: string | null | undefined) => PETS.find((p) => p.id === id) ?? BREEDER_PETS.find((p) => p.id === id) ?? PETS[0]!;

// ── Results ─────────────────────────────────────────────────────────────

export interface Finding {
  /** Lab code for @petwealth/domain pathogenInfo(). */
  labCode: string;
  name: string;
  detected: boolean;
  /** Lab Ct value for a detection (lower means more was found). */
  ct?: number;
}

export interface Result {
  id: string;
  petId: string;
  panel: Panel;
  date: string;
  /** "From the Complete Health Kit" etc. */
  kit: string;
  status: "ready" | "processing";
  /** Pathogens tested on this panel for this species (copy-and-claims.md counts). */
  tested: number;
  /** Itemised findings (oral lists all 4; other panels list only what was detected). */
  findings: Finding[];
}

export const RESULTS: Result[] = [
  {
    id: "kaia-oral",
    petId: "kaia",
    panel: "oral",
    date: "Dec 9, 2026",
    kit: "Complete Health Kit",
    status: "ready",
    tested: 4,
    findings: [
      { labCode: "Porphyromonas gingivalis_VDP", name: "Porphyromonas gingivalis", detected: true, ct: 27.2 },
      { labCode: "Tannerella forsythia_VDP", name: "Tannerella forsythia", detected: true, ct: 31.5 },
      { labCode: "Prevotella intermedia_VDP", name: "Prevotella intermedia", detected: false },
      { labCode: "Treponema denticola_VDP", name: "Treponema denticola", detected: false },
    ],
  },
  { id: "kaia-fecal", petId: "kaia", panel: "fecal", date: "Dec 9, 2026", kit: "Complete Health Kit", status: "ready", tested: 28, findings: [] },
  { id: "kaia-respiratory", petId: "kaia", panel: "respiratory", date: "Dec 9, 2026", kit: "Complete Health Kit", status: "ready", tested: 11, findings: [] },
  { id: "miso-oral", petId: "miso", panel: "oral", date: "Dec 11, 2026", kit: "Oral Health Kit", status: "processing", tested: 4, findings: [] },
  {
    id: "miso-fecal",
    petId: "miso",
    panel: "fecal",
    date: "Aug 14, 2026",
    kit: "Fecal Health Kit",
    status: "ready",
    tested: 27,
    // Fecal panels itemise only what was detected.
    findings: [{ labCode: "Giardia spp._FGI", name: "Giardia", detected: true, ct: 23.6 }],
  },
];

/** Household and breeder results together, for lookups by id or pet. Lists use the account's own. */
export const ALL_RESULTS = (): Result[] => [...RESULTS, ...BREEDER_RESULTS];

/** One target the lab checked for, with a plain-language label when the lab copy has one. */
export interface Target {
  labCode: string;
  name: string;
  /** e.g. "Raccoon roundworm". Null when the lab copy has only a nickname or nothing extra. */
  plain: string | null;
}

/**
 * Everything this result's panel tested for that wasn't found, from the lab's own target list in
 * @petwealth/domain. A clear result lists the whole panel, so people can see what was checked.
 */
export function notDetected(r: Result): Target[] {
  const species = petById(r.petId).species;
  const code = labPanelCodeFor(species, r.panel);
  const found = new Set(r.findings.filter((f) => f.detected).map((f) => f.labCode.toLowerCase()));
  return PATHOGENS.filter((p) => p.panelCode === code && !found.has(p.labCode.toLowerCase())).map((p) => {
    const plain = p.tagName && !/["\u201C]/.test(p.tagName) ? p.tagName : p.commonName && p.commonName !== p.name ? p.commonName : null;
    return { labCode: p.labCode, name: p.name, plain: plain === p.name ? null : plain };
  });
}

export const resultById = (id: string) => ALL_RESULTS().find((r) => r.id === id);

export function detectedCount(r: Result) {
  return r.findings.filter((f) => f.detected).length;
}

/**
 * Findings bar, sized to the test: one green segment for everything that came back clear, sized
 * by its share of the pathogens tested, then one pill per finding. A finding's pill never drops
 * below about an eighth of the bar so it stays visible on a 28-pathogen panel.
 */
export function barSegments(r: Result): { color: string; flex: number }[] {
  if (r.status === "processing") return [{ color: STATUS.pending, flex: 1 }];
  const found = detectedCount(r);
  const clear = r.tested - found;
  const pill = Math.max(1, r.tested * 0.12);
  return [
    ...(clear > 0 ? [{ color: STATUS.clear, flex: clear }] : []),
    ...Array.from({ length: found }, () => ({ color: STATUS.detected, flex: pill })),
  ];
}

/** "2 findings to review" / "All clear" / "Results on the way". */
export function headline(r: Result) {
  if (r.status === "processing") return "Results on the way";
  const n = detectedCount(r);
  return n === 0 ? "All clear" : `${n} finding${n === 1 ? "" : "s"} to review`;
}

/** Calm, non-diagnostic copy for each detected finding, keyed by lab code. */
export const WHAT_IT_MEANS: Record<string, string> = {
  "Porphyromonas gingivalis_VDP":
    "One of the bacteria most closely linked to gum disease. It lives below the gumline, where brushing doesn't reach, often before there are any signs.",
  "Tannerella forsythia_VDP":
    "Often found alongside P. gingivalis. Together they are worth a closer look at the gumline at Mochi's next dental check.",
  "Giardia spp._FGI":
    "A microscopic parasite that's common in cats, especially in multi-cat homes. It can come and go, so a cat can carry it without obvious signs.",
};

// ── Kit registration ────────────────────────────────────────────────────

/** Sample kit IDs the register mockup recognizes. Any other ID shows the "can't find it" state. */
export interface SampleKit {
  code: string;
  species: Species;
  panel: Panel;
}
export const SAMPLE_KITS: SampleKit[] = [
  { code: "FRES-001-937", species: "dog", panel: "fecal" },
  { code: "FREO-014-262", species: "cat", panel: "oral" },
];
export const kitByCode = (code: string | null | undefined) =>
  SAMPLE_KITS.find((k) => k.code === (code ?? "").trim().toUpperCase().replace(/\s+/g, ""));

/** Same as the live app: kits registered together ship in one mailer. */
export const MAX_KITS_PER_MAILER = 10;
export const DROP_OFF_WITHIN_DAYS = 6;

/** What the kit card says under its name. Never quote the oral count as a stat. */
export function kitStat(k: SampleKit) {
  if (k.panel === "oral") return "Bacteria below the gumline";
  const n = { dog: { fecal: 28, respiratory: 11 }, cat: { fecal: 27, respiratory: 6 } }[k.species][k.panel];
  return `Screens for ${n} targets`;
}

/**
 * Collection steps from the printed booklet (IFU v3), as the live kit page shows them. The
 * booklet is the source of truth. image: file name in the ifu folder, without extension.
 */
export interface CollectStep {
  image: string;
  text: string;
}
const GLOVES: CollectStep = { image: "prep-gloves", text: "Put on both gloves before handling the collection materials." };
const SEAL: CollectStep = { image: "seal-specimen-bag", text: "Check the cap is tight, then seal the tube inside the specimen bag." };
export const COLLECT: Record<"fecal" | "oral", { intro: string; steps: CollectStep[] }> = {
  fecal: {
    intro: "Use a fresh sample, collected within a few hours.",
    steps: [
      GLOVES,
      { image: "fec-write-date", text: "Write today's date on the tube label." },
      { image: "fec-open-tube", text: "Twist off the cap with the scoop attached. Keep the tube upright." },
      { image: "fec-scoop-sample", text: "Scoop about half a scoop of stool, about the size of a pea." },
      { image: "fec-avoid-overfill", text: "Don't overfill, and keep out soil, grass, litter and urine." },
      { image: "fec-secure-scoop-cap", text: "Put the scoop cap back and twist until it's tight." },
      SEAL,
    ],
  },
  oral: {
    intro: "Collect before your pet eats or drinks, if you can.",
    steps: [
      GLOVES,
      { image: "ora-write-date", text: "Write today's date on the tube label." },
      { image: "ora-open-swab-pouch", text: "Open the swab pouch from the handle end. Never touch the tip." },
      { image: "ora-lift-lip", text: "Lift the lip to show the outer gum line, where teeth meet gums." },
      { image: "ora-swab-gumline", text: "Swab the gum line for 10 seconds, rotating in small circles." },
      { image: "ora-insert-break-swab", text: "Put the tip in the tube, break the shaft at the breakpoint, and cap it." },
      SEAL,
    ],
  },
};
export const collectFor = (panel: Panel) => (panel === "respiratory" ? null : COLLECT[panel]);

/** Packing, as the live kit page shows it (booklet p.16 to 18). */
export const PACK_STEPS: CollectStep[] = [
  { image: "pack-1-tube-clear-bag", text: "Check the cap is tight, then seal the clear specimen bag." },
  { image: "pack-2-clear-bag-white-mailer", text: "Put the sealed bag in the white bubble mailer and seal it." },
];

/** Sample FedEx return for the ship step. */
export const SAMPLE_RMA = "7731 4208 5519";

/**
 * A stand-in QR code for the mockup: a 25 by 25 grid with the three corner finder squares and a
 * fixed pseudo-random fill. Not scannable. The live app shows the real FedEx code.
 */
export function mockQr(size = 25): boolean[][] {
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const finder = (r: number, c: number) => {
    for (const [fr, fc] of [[0, 0], [0, size - 7], [size - 7, 0]] as const) {
      const y = r - fr, x = c - fc;
      if (y >= 0 && y < 7 && x >= 0 && x < 7) return y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4) ? 1 : 0;
      if (y >= -1 && y <= 7 && x >= -1 && x <= 7) return 0;
    }
    return -1;
  };
  return Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => {
      const f = finder(r, c);
      return f === -1 ? rnd() > 0.52 : f === 1;
    }),
  );
}

/** After drop-off: the mailer's trip, from FedEx tracking. */
export const SAMPLE_TRACKING = [
  { title: "Dropped off at FedEx", when: "Dec 13, 10:42 am", done: true },
  { title: "On its way to the lab", when: "Dec 13, 6:15 pm", done: true },
  { title: "At the lab", when: "Expected Dec 15", done: false },
  { title: "Results ready", when: "Usually 24 to 48 hours*", done: false },
];

/** After registering: the four steps the live kit page tracks, then results. */
export const KIT_PATH = [
  { id: "activate", title: "Register kit" },
  { id: "collect", title: "Collect the sample" },
  { id: "pack", title: "Pack the mailer" },
  { id: "ship", title: "Ship to the lab" },
  { id: "results", title: "Get results" },
] as const;

// ── Amount found (Ct) ───────────────────────────────────────────────────

/**
 * Lab Ct scale: lower means more genetic material was found. 15 is a high load, 34 is our
 * detection cutoff, 40 is nothing found. The band edges here are mockup values only: the live
 * app already has its own load bands, and the real screens use those.
 */
export const CT_MIN = 15;
export const CT_MAX = 40;

export const LOAD_BANDS = [
  { id: "high", label: "High", upTo: 25, color: "#DF5F4E", from: "#E8894A", to: "#DF5F4E" },
  { id: "moderate", label: "Moderate", upTo: 30, color: "#E9A24B", from: "#F2D06B", to: "#E9A24B" },
  { id: "low", label: "Low", upTo: 34, color: "#A3C964", from: "#8CC46A", to: "#BFD970" },
  { id: "none", label: "None", upTo: CT_MAX, color: "#4F9F66", from: "#3E8E5E", to: "#5BAE6E" },
] as const;

export type LoadBand = (typeof LOAD_BANDS)[number];

export function loadBand(ct: number): LoadBand {
  return LOAD_BANDS.find((b) => ct < b.upTo) ?? LOAD_BANDS[LOAD_BANDS.length - 1]!;
}

/** Where a Ct sits along the bar, 0 (left, none) to 1 (right, high load). */
export function ctPosition(ct: number) {
  return Math.min(1, Math.max(0, (CT_MAX - ct) / (CT_MAX - CT_MIN)));
}

/** Each band's share of the bar, left to right: None, Low, Moderate, High. */
export function bandWidths() {
  let prev = CT_MIN;
  return LOAD_BANDS.map((b) => {
    const w = (b.upTo - prev) / (CT_MAX - CT_MIN);
    prev = b.upTo;
    return { band: b, width: w };
  }).reverse();
}

/** "her" stays "her"; "his" becomes "him", for "cleaning up after him". */
export const objectPronoun = (pron: "her" | "his") => (pron === "her" ? "her" : "him");

/** Pawp tele-vet partner link, the same one the live app uses. */
export const PAWP_URL = "https://app.pawp.com/partner/petwealth/otp/";

// ── Health log: an irregular poop ───────────────────────────────────────

/** What it looked like. "vet" marks signs worth a vet's eye sooner. */
export const POOP_LOOK = [
  { id: "loose", label: "Loose or watery" },
  { id: "hard", label: "Very hard or dry" },
  { id: "mucus", label: "Mucus" },
  { id: "blood", label: "Blood", vet: true },
  { id: "color", label: "Unusual color" },
  { id: "worms", label: "Worms or specks", vet: true },
  { id: "straining", label: "Straining", vet: true },
] as const;

export const POOP_DAY = ["Today", "Yesterday", "2 days ago"] as const;
export const POOP_TIME = ["Morning", "Afternoon", "Evening", "Overnight"] as const;

/** What they ate in the day before. */
export const POOP_ATE = [
  { id: "usual", label: "Usual food" },
  { id: "new-food", label: "New food" },
  { id: "treats", label: "Treats or chews" },
  { id: "scraps", label: "Table scraps" },
  { id: "got-into", label: "Got into something" },
] as const;

export type PoopLook = (typeof POOP_LOOK)[number]["id"];

/** True when any picked sign is one to talk to a vet about soon. */
export const poopNeedsVet = (look: readonly string[]) => POOP_LOOK.some((l) => "vet" in l && look.includes(l.id));

/** "Today" for the sample data, so dates like "Dec 11" line up. */
export const SAMPLE_TODAY = "2026-12-12";

/**
 * What can be logged from Home. Each kind ties to the test that looks into it, so an entry shows on
 * that test's result and the confirmation can suggest the test. Brushing only feeds the streak.
 */
export const LOG_KINDS = [
  { id: "brush", label: "Brushed teeth", title: "Log a brush", panel: "oral" },
  { id: "poop", label: "Irregular poop", title: "Log an irregular poop", panel: "fecal" },
  {
    id: "vomit",
    label: "Vomiting",
    title: "Log vomiting",
    panel: "fecal",
    hint: "Once, about an hour after dinner",
    vet: "If it happens more than once in a day, there's blood, or they won't eat, talk with a vet.",
  },
  {
    id: "gums",
    label: "Bleeding gums",
    title: "Log bleeding gums",
    panel: "oral",
    hint: "A little blood on the chew toy",
    vet: "Bleeding gums can be an early sign of gum disease. Worth a vet's eye if it keeps happening.",
  },
  {
    id: "tooth",
    label: "Lost or broken tooth",
    title: "Log a lost or broken tooth",
    panel: "oral",
    hint: "Found a small tooth near the bed",
    vet: "A lost or broken adult tooth can hurt. Worth having a vet take a look.",
  },
  { id: "breath", label: "Bad breath", title: "Log bad breath", panel: "oral", hint: "Stronger than usual for a few days" },
  { id: "cough", label: "Coughing or sneezing", title: "Log coughing or sneezing", panel: "respiratory", hint: "Sneezing fits after waking up" },
  { id: "other", label: "Something else", title: "Log something else", panel: null, hint: "Scratching the ears more than usual" },
] as const;

export type LogKind = (typeof LOG_KINDS)[number]["id"];
export const logKind = (id: string) => LOG_KINDS.find((k) => k.id === id);

/** One saved health log entry. Sample data: new logs from the forms aren't saved. */
export interface LogEntry {
  id: string;
  petId: string;
  kind: Exclude<LogKind, "brush">;
  /** ISO date. */
  date: string;
  time: (typeof POOP_TIME)[number];
  /** Irregular poop only. */
  look?: PoopLook[];
  ate?: (typeof POOP_ATE)[number]["id"][];
  note?: string;
  photo?: boolean;
}

export const HEALTH_LOG: LogEntry[] = [
  { id: "log-kaia-4", petId: "kaia", kind: "poop", date: "2026-12-11", time: "Morning", look: ["hard"], ate: ["usual"] },
  { id: "log-kaia-3", petId: "kaia", kind: "poop", date: "2026-12-05", time: "Evening", look: ["loose", "mucus"], ate: ["new-food", "treats"], note: "Switched to a new kibble on Dec 3." },
  { id: "log-kaia-2", petId: "kaia", kind: "gums", date: "2026-12-01", time: "Evening", note: "A little blood on her rope toy.", photo: true },
  { id: "log-kaia-1", petId: "kaia", kind: "poop", date: "2026-11-27", time: "Afternoon", look: ["loose"], ate: ["scraps"], note: "Had turkey at Thanksgiving." },
  { id: "log-miso-2", petId: "miso", kind: "cough", date: "2026-12-10", time: "Morning", note: "Sneezing fits after waking up." },
  { id: "log-miso-1", petId: "miso", kind: "poop", date: "2026-12-02", time: "Overnight", look: ["loose"], ate: ["got-into"], note: "Got into the dog's food." },
];

const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** A pet's log, newest first. */
export const logsFor = (petId?: string) => HEALTH_LOG.filter((e) => !petId || e.petId === petId).sort((a, b) => b.date.localeCompare(a.date));

/** Plain text for one entry: its title, "Dec 5, evening", and detail lines (what it looked like, what they ate). */
export function logText(e: LogEntry) {
  const detail: string[] = [];
  if (e.look?.length) detail.push(POOP_LOOK.filter((l) => e.look!.includes(l.id)).map((l) => l.label).join(", "));
  if (e.ate) detail.push("Ate: " + (POOP_ATE.filter((a) => e.ate!.includes(a.id)).map((a) => a.label.toLowerCase()).join(", ") || "not sure"));
  return { title: logKind(e.kind)!.label, when: `${shortDate(e.date)}, ${e.time.toLowerCase()}`, detail };
}

/** A result's date as a timestamp. r.date is "Dec 9, 2026", parsed by hand: Hermes on mobile doesn't reliably parse that format. */
function resultTime(r: Result) {
  const [mon, day, year] = r.date.replace(",", "").split(" ");
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].indexOf(mon!);
  return new Date(Number(year), month, Number(day)).getTime();
}

/** The pet's test for this panel from the last 90 days, if any. A log then points to it instead of selling the test again. */
export function recentResult(petId: string, panel: Panel): Result | undefined {
  const [y, m, d] = SAMPLE_TODAY.split("-").map(Number);
  const since = new Date(y!, m! - 1, d!).getTime() - 90 * 24 * 3600 * 1000;
  return ALL_RESULTS().filter((r) => r.petId === petId && r.panel === panel && resultTime(r) >= since).sort((a, b) => resultTime(b) - resultTime(a))[0];
}

/** Logs tied to a result's test in the 30 days up to its date: what was happening at home before the test. */
export function logsBeforeResult(r: Result): LogEntry[] {
  const end = resultTime(r) + 24 * 3600 * 1000 - 1;
  const start = end - 30 * 24 * 3600 * 1000;
  return logsFor(r.petId).filter((e) => {
    if (logKind(e.kind)!.panel !== r.panel) return false;
    const [y, m, dd] = e.date.split("-").map(Number);
    const t = new Date(y!, m! - 1, dd!, 12).getTime();
    return t >= start && t <= end;
  });
}

/** Sample vet on file, for the share-with-your-vet sheet. */
export const SAMPLE_VET_EMAIL = "frontdesk@riversidevet.example";

/** File name of the full results PDF emailed to the vet: "Mochi-oral-results-Dec-9-2026.pdf". */
export function pdfName(petName: string, r: Result) {
  return `${petName}-${PANEL_NAME[r.panel].toLowerCase()}-results-${r.date.replace(/,/g, "").replace(/ /g, "-")}.pdf`;
}

/** Next steps when something was detected, by panel. */
export const NEXT_STEPS: Record<Panel, { title: string; body: string }[]> = {
  oral: [
    { title: "Share these results with her vet", body: "Ask about a dental exam. Your vet can confirm what's happening below the gumline." },
    { title: "Start a brushing routine", body: "A few minutes a day with a pet toothpaste. We'll keep your streak." },
    { title: "Recheck in 6 months", body: "Your follow-up oral test is included in Mochi's membership." },
  ],
  fecal: [
    { title: "Share these results with her vet", body: "Your vet can confirm the finding and talk you through treatment." },
    { title: "Keep things clean at home", body: "Clean up stool or the litter box promptly and wash your hands after. Some fecal pathogens can pass to people." },
    { title: "Retest after treatment", body: "A follow-up fecal test shows whether it has cleared." },
  ],
  respiratory: [
    { title: "Share these results with her vet", body: "Your vet can confirm the finding and recommend care." },
    { title: "Keep an eye on symptoms", body: "Watch for coughing, sneezing or nasal discharge, and call your vet if they get worse." },
    { title: "Retest after treatment", body: "A follow-up respiratory test shows whether it has cleared." },
  ],
};

/** Next steps when nothing was detected. */
export const CLEAR_STEPS = [{ title: "Nothing to act on", body: "Keep up the routine. We'll remind you when the next check is due." }];

export const nextSteps = (r: Result) => (detectedCount(r) ? NEXT_STEPS[r.panel] : CLEAR_STEPS);

// ── Membership ──────────────────────────────────────────────────────────

/** One-off prices on petwealth.com (copy-and-claims.md). */
export const PRICE = { fecal: 139, oral: 129, respiratory: 129, complete: 299 } as const;

export type PlanId = "complete" | "essentials";

export interface Plan {
  id: PlanId;
  name: string;
  price: number;
  summary: string;
  /** Saving against buying the same tests one at a time, at the lowest one-off prices. */
  save: number;
  year: { when: string; title: string; body: string }[];
}

export const PLANS: Plan[] = [
  {
    id: "complete",
    name: "Complete",
    price: 349,
    summary: "All 3 kits (fecal, oral and respiratory), then a follow-up test at month 6",
    // Lowest case: the Complete Health Kit plus an oral or respiratory follow-up ($428).
    save: PRICE.complete + PRICE.oral - 349,
    year: [
      { when: "Month 1", title: "Complete Health Kit", body: "All 3 kits: fecal, oral and respiratory. Her full baseline." },
      { when: "Month 6", title: "Follow-up test", body: "A fecal, oral or respiratory test, compared against her baseline." },
      { when: "All year", title: "Ongoing care", body: "An action plan, reminders and answers between tests." },
    ],
  },
  {
    id: "essentials",
    name: "Essentials",
    price: 199,
    summary: "Two single kits a year: fecal, oral or respiratory, your pick each time",
    // Lowest case: two oral or respiratory tests ($258).
    save: PRICE.oral * 2 - 199,
    year: [
      { when: "Month 1", title: "One kit you choose", body: "Fecal, oral or respiratory. What's tested depends on the kit." },
      { when: "Month 6", title: "A second kit", body: "The same test again, or switch to another one." },
      { when: "All year", title: "Ongoing care", body: "An action plan, reminders and answers between tests." },
    ],
  },
];

export const planById = (id: string | null | undefined) => PLANS.find((p) => p.id === id) ?? PLANS[0]!;

export interface JourneyStep {
  /** "locked" is a step a membership would add, shown to a pet without one. */
  state: "done" | "now" | "next" | "locked";
  when: string;
  title: string;
  body: string;
}

/** Mochi's membership year (Complete plan). */
export const JOURNEY = {
  yearLabel: "Year 1 · Month 1 of 12",
  stats: [
    { value: "3", label: "tests done" },
    { value: "2", label: "to review", accent: true },
    { value: "1 of 4", label: "plan steps" },
  ],
  steps: [
    { state: "done", when: "Dec 6, 2026", title: "Complete Health Kit", body: "Oral: 2 findings. Fecal and respiratory: all clear." },
    { state: "now", when: "Now", title: "Action plan", body: "Share results with her vet" },
    { state: "next", when: "Jun 2027", title: "Follow-up oral test", body: "Month 6 · included" },
    { state: "next", when: "Dec 2027", title: "Renews with a new Complete Health Kit", body: "See what's changed" },
  ] as JourneyStep[],
  plan: [
    { done: true, title: "Read Mochi's results" },
    { done: false, title: "Share results with her vet" },
    { done: false, title: "Brush 30 days in a row" },
    { done: false, title: "Follow-up oral test in June" },
  ],
};

/** What a membership adds, for the non-member previews on Home and Plan. */
export const membershipPerks = (pet: Pet) => [
  { title: "Complete Health Kit", body: `Fecal, oral and respiratory testing for ${pet.pron} full baseline. Ships when you join.` },
  { title: "Follow-up test at month 6", body: `Compared against ${pet.pron} baseline, so you can see what's changed.` },
  { title: "A plan all year", body: "Updates with every result, with reminders and answers between tests." },
  { title: "20% off extra tests", body: `Any one-off test for ${pet.name}, whenever you want answers.` },
];

/** A non-member's year on Plan: the test they've had, then what membership would add (locked). */
export const previewSteps = (pet: Pet): JourneyStep[] => {
  const last = RESULTS.find((r) => r.petId === pet.id);
  return [
    ...(last ? [{ state: "done" as const, when: last.date, title: `${PANEL_NAME[last.panel]} test`, body: last.status === "processing" ? "Results on the way" : "Results in" }] : []),
    { state: "locked", when: "When you join", title: "Complete Health Kit", body: `${pet.pron === "her" ? "Her" : "His"} full baseline` },
    { state: "locked", when: "Month 6", title: "Follow-up test", body: "Compared against the baseline" },
    { state: "locked", when: "Month 12", title: "Renews", body: "See what's changed" },
  ];
};

// ── Shop (one-off tests) ────────────────────────────────────────────────

export interface Product {
  id: "complete" | Panel;
  name: string;
  price: number;
  tag?: string;
  blurb: string;
  /** Pathogens tested, by species (copy-and-claims.md). */
  counts: Record<Species, number>;
  save?: number;
}

export const PRODUCTS: Product[] = [
  { id: "complete", name: "Complete Health Kit", price: PRICE.complete, tag: "All 3 tests", blurb: "Fecal, oral and respiratory testing in one box.", counts: { dog: 42, cat: 37 }, save: 98 },
  { id: "fecal", name: "Fecal Health Kit", price: PRICE.fecal, blurb: "Parasites, bacteria and viruses, from one small stool sample.", counts: { dog: 28, cat: 27 } },
  { id: "oral", name: "Oral Health Kit", price: PRICE.oral, blurb: "The bacteria living under the gumline, below where brushing reaches.", counts: { dog: 4, cat: 4 } },
  { id: "respiratory", name: "Respiratory Health Kit", price: PRICE.respiratory, blurb: "The most common causes of coughs and sneezes, from two quick swabs.", counts: { dog: 11, cat: 6 } },
];

export const productById = (id: string) => PRODUCTS.find((p) => p.id === id);

/**
 * What one kit tests for, for this species. Oral is a phrase, never a count: the oral pathogen count
 * is not used as a stat.
 */
export const kitCoverage = (id: Product["id"], species: Species) => {
  if (id === "oral") return "The bacteria behind gum disease";
  const n = productById(id)!.counts[species];
  return `${n} targets`;
};

/** One cell of the plan comparison: text, lines of text, or a tick for included. */
export type PlanCell = string | string[] | true;

/** Side-by-side facts for Complete vs Essentials, for this species. */
export const planCompare = (species: Species) => {
  const animal = species === "dog" ? "dogs" : "cats";
  return [
    { label: "Kits to start", complete: "All 3: fecal, oral and respiratory", essentials: "1 kit you choose: fecal, oral or respiratory" },
    {
      label: `What's tested (${animal})`,
      complete: kitCoverage("complete", species),
      essentials: ["Depends on the kit:", `Fecal: ${kitCoverage("fecal", species)}`, `Respiratory: ${kitCoverage("respiratory", species)}`, `Oral: ${kitCoverage("oral", species).toLowerCase()}`],
    },
    { label: "At month 6", complete: "A follow-up test, compared against the baseline", essentials: "A second test: the same kit again, or another one" },
    { label: "Kits a year", complete: "4", essentials: "2" },
    { label: "Action plan, reminders and vet answers", complete: true, essentials: true },
    { label: "20% off extra tests", complete: true, essentials: true },
  ] as { label: string; complete: PlanCell; essentials: PlanCell }[];
};

/** A membership takes 20% off any one-off test for that pet. */
export const MEMBER_DISCOUNT = 0.2;

/** What this pet pays for a one-off test. `was` is the regular price, set only when the member price applies. */
export const testPrice = (p: Product, pet: Pet): { price: number; was?: number } =>
  pet.member ? { price: Math.round(p.price * (1 - MEMBER_DISCOUNT) * 100) / 100, was: p.price } : { price: p.price };

// ── Referral ────────────────────────────────────────────────────────────

export const REFERRAL = {
  link: "petwealth.com/r/EDDIE30",
  code: "EDDIE30",
  friends: [
    { name: "Jess", status: "Reward earned" },
    { name: "Sam", status: "Joined" },
    { name: "Priya", status: "Invite sent" },
  ],
};

// ── Ask ─────────────────────────────────────────────────────────────────

export const ASK_SUGGESTIONS = [
  "What should I ask her vet about these results?",
  "How do I start brushing Mochi's teeth?",
  "When should I test again?",
];

// ── Push nudges (lock-screen copy for review) ───────────────────────────

export const NUDGES = [
  { when: "now", title: "Mochi's results are in", body: "2 oral findings to review, and a plan for what to do next." },
  { when: "1h ago", title: "Day 12 of Mochi's brushing streak", body: "Keep it going tonight. 18 days to the 30-day badge." },
  { when: "9:00 AM", title: "Fecal kit for Mochi is waiting", body: "Collect and send it within 72 days for the most accurate results." },
  { when: "Sun", title: "Anything new with Miso?", body: "Log poop, gums, coughing or brushing in a few taps." },
  { when: "Yesterday", title: "Jess joined with your link", body: "$30 off your next order is ready. Share again to save on more." },
];

// ── Notification settings ───────────────────────────────────────────────

export type LogReminder = "daily" | "weekly" | "monthly";
export const LOG_REMINDERS: { id: LogReminder; label: string; when: string }[] = [
  { id: "daily", label: "Daily", when: "Every evening at 7 PM" },
  { id: "weekly", label: "Weekly", when: "Sundays at 7 PM" },
  { id: "monthly", label: "Monthly", when: "The 1st of the month at 7 PM" },
];

/** Kits are made for a sample collected and sent back within this many days of delivery. */
export const KIT_WINDOW_DAYS = 90;

/** A kit that has arrived but isn't on its way to the lab yet: the sample account has one. */
export const PENDING_KIT = { code: "FRES-001-937", petId: "kaia", name: "Fecal Health Kit", delivered: "2026-11-24" } as const;

/** Days since the pending kit arrived and days left in its window, as of SAMPLE_TODAY. */
export function kitWindow(delivered: string = PENDING_KIT.delivered) {
  const day = Math.round((Date.parse(SAMPLE_TODAY) - Date.parse(delivered)) / 86_400_000);
  return { day, left: Math.max(0, KIT_WINDOW_DAYS - day) };
}

// ── Sample breeder account (?account=breeder, or any br- pet) ──────────

/** Past this many pets, the pet chips become one picker with search. */
export const MAX_PET_CHIPS = 4;

export const BREEDER = { name: "Willow Creek Goldens", groups: ["Spring litter", "Breeding dogs", "Retired"] } as const;

const BREEDER_ROSTER: [name: string, sex: "female" | "male", group: (typeof BREEDER.groups)[number], age: string, weight: string][] = [
  ["Acorn", "male", "Spring litter", "10 wks", "9 lbs"],
  ["Birdie", "female", "Spring litter", "10 wks", "8 lbs"],
  ["Clover", "female", "Spring litter", "10 wks", "8 lbs"],
  ["Dune", "male", "Spring litter", "10 wks", "10 lbs"],
  ["Ember", "female", "Spring litter", "10 wks", "9 lbs"],
  ["Fable", "female", "Spring litter", "10 wks", "8 lbs"],
  ["Gus", "male", "Spring litter", "10 wks", "10 lbs"],
  ["Hazel", "female", "Spring litter", "10 wks", "9 lbs"],
  ["Aspen", "female", "Breeding dogs", "4 yrs", "62 lbs"],
  ["Bear", "male", "Breeding dogs", "5 yrs", "75 lbs"],
  ["Biscuit", "female", "Breeding dogs", "3 yrs", "60 lbs"],
  ["Cooper", "male", "Breeding dogs", "6 yrs", "78 lbs"],
  ["Daisy", "female", "Breeding dogs", "4 yrs", "61 lbs"],
  ["Finn", "male", "Breeding dogs", "3 yrs", "72 lbs"],
  ["Goldie", "female", "Breeding dogs", "5 yrs", "63 lbs"],
  ["Honey", "female", "Breeding dogs", "2 yrs", "58 lbs"],
  ["Juniper", "female", "Breeding dogs", "3 yrs", "59 lbs"],
  ["Leo", "male", "Breeding dogs", "4 yrs", "74 lbs"],
  ["Maple", "female", "Breeding dogs", "6 yrs", "64 lbs"],
  ["Nova", "female", "Breeding dogs", "2 yrs", "57 lbs"],
  ["Ollie", "male", "Breeding dogs", "5 yrs", "76 lbs"],
  ["Penny", "female", "Breeding dogs", "4 yrs", "60 lbs"],
  ["Rosie", "female", "Breeding dogs", "3 yrs", "61 lbs"],
  ["Sunny", "male", "Breeding dogs", "2 yrs", "70 lbs"],
  ["Willow", "female", "Retired", "9 yrs", "66 lbs"],
  ["Duke", "male", "Retired", "10 yrs", "80 lbs"],
  ["Lady", "female", "Retired", "8 yrs", "62 lbs"],
  ["Moose", "male", "Retired", "9 yrs", "79 lbs"],
  ["Sadie", "female", "Retired", "10 yrs", "60 lbs"],
  ["Tucker", "male", "Retired", "8 yrs", "77 lbs"],
];

export const BREEDER_PETS: Pet[] = BREEDER_ROSTER.map(([name, sex, group, age, weight]) => ({
  id: `br-${name.toLowerCase()}`,
  name,
  species: "dog",
  breed: "Golden Retriever",
  age,
  weight,
  pron: sex === "female" ? "her" : "his",
  member: false,
  photo: null,
  sex,
  birthday: "2024-01-01",
  spayedNeutered: group === "Retired",
  group,
}));

/** One fecal result per breeder dog: 3 with findings, 5 at the lab, the rest clear. */
const BREEDER_FINDINGS: Record<string, Finding[]> = {
  "br-clover": [{ labCode: "Cystoisospora spp._CGI", name: "Cystoisospora (coccidia)", detected: true, ct: 26.1 }],
  "br-finn": [{ labCode: "Giardia spp._CGI", name: "Giardia", detected: true, ct: 24.8 }],
  "br-maple": [
    { labCode: "Giardia spp._CGI", name: "Giardia", detected: true, ct: 29.3 },
    { labCode: "Toxocara canis_CGI", name: "Toxocara canis", detected: true, ct: 31.0 },
  ],
};
const BREEDER_PENDING = new Set(["br-dune", "br-hazel", "br-honey", "br-ollie", "br-lady"]);

export const BREEDER_RESULTS: Result[] = BREEDER_PETS.map((p, i) => ({
  id: `${p.id}-fecal`,
  petId: p.id,
  panel: "fecal",
  date: BREEDER_PENDING.has(p.id) ? "Dec 11, 2026" : p.group === "Spring litter" ? "Dec 8, 2026" : `Nov ${10 + (i % 18)}, 2026`,
  kit: "Fecal Health Kit",
  status: BREEDER_PENDING.has(p.id) ? "processing" : "ready",
  tested: 28,
  findings: BREEDER_FINDINGS[p.id] ?? [],
}));

/** The pets on the account a page is showing: the breeder's when asked for or when the pet is one of theirs. */
export const accountPets = (petId?: string | null, account?: string | null): Pet[] =>
  account === "breeder" || petId?.startsWith("br-") ? BREEDER_PETS : PETS;

export type PetStatus = "attention" | "pending" | "clear" | "none";

/** Where a pet stands, from its latest result: something to look at, at the lab, all clear, or no tests yet. */
export function petStatus(petId: string): { status: PetStatus; label: string; result?: Result } {
  const result = ALL_RESULTS().filter((r) => r.petId === petId).sort((a, b) => resultTime(b) - resultTime(a))[0];
  if (!result) return { status: "none", label: "No tests yet" };
  if (result.status === "processing") return { status: "pending", label: "At the lab", result };
  const n = detectedCount(result);
  if (n) return { status: "attention", label: `${n} detected`, result };
  return { status: "clear", label: "All clear", result };
}
