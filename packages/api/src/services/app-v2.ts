/**
 * The v2 customer app (Home, Results, Kits), behind the APP_V2 flag, its off switch.
 *
 * Same rule as the rest of the portal services: every read is scoped to `ctx.customerId`.
 * The web pages and the mobile app both read through here, so they always show the same thing.
 */
import { KIT_STATUS_META, kitDisplayName, membershipState, parseKitCode, v2PetStatus, type KitStatus, type MembershipPlan, type Panel, type Species, type V2PetStatus } from "@petwealth/domain";
import { and, desc, eq, getDb, inArray, schema as s, sql } from "@petwealth/db";
import type { CustomerContext } from "../context";
import { notFound } from "../errors";
import { isCustomPhotoUrl } from "./breed-avatars";
import { getMyKit } from "./portal";

// ── Flag ───────────────────────────────────────────────────────────────

export type AppV2Mode = "off" | "testers" | "all";

/** APP_V2: unset or "off" for nobody, "testers" for staff and APP_V2_TESTERS, "all" for everyone. */
export function appV2Mode(env: Record<string, string | undefined> = process.env): AppV2Mode {
  const v = (env.APP_V2 ?? "").trim().toLowerCase();
  return v === "all" || v === "testers" ? v : "off";
}

/** Emails in APP_V2_TESTERS (comma or space separated), lower-cased. */
export function appV2Testers(env: Record<string, string | undefined> = process.env): Set<string> {
  return new Set(
    (env.APP_V2_TESTERS ?? "")
      .split(/[\s,]+/)
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Whether this customer sees the v2 app. In "testers" mode: anyone on APP_V2_TESTERS, and anyone
 * whose login email belongs to an active staff member.
 */
export async function canSeeAppV2(ctx: CustomerContext, env: Record<string, string | undefined> = process.env): Promise<boolean> {
  const mode = appV2Mode(env);
  if (mode === "all") return true;
  if (mode === "off") return false;
  const email = ctx.email.trim().toLowerCase();
  if (appV2Testers(env).has(email)) return true;
  const [staff] = await getDb()
    .select({ id: s.staffUsers.id })
    .from(s.staffUsers)
    .where(and(sql`lower(${s.staffUsers.email}) = ${email}`, eq(s.staffUsers.status, "active")))
    .limit(1);
  return Boolean(staff);
}

// ── Shapes ─────────────────────────────────────────────────────────────

export interface AppV2Pet {
  id: string;
  name: string;
  species: Species;
  breed: string | null;
  sex: "male" | "female" | "unknown" | null;
  /** "Japanese Chin · 5 yrs 3 mos · 11 lbs", leaving out what we don't know. */
  details: string;
  /** Custom photo or breed picture, for avatars. */
  photoUrl: string | null;
  /** True only for a photo the customer uploaded: the Home hero uses it, a breed picture doesn't. */
  ownPhoto: boolean;
}

export interface AppV2Result {
  kitCode: string;
  petId: string | null;
  species: Species;
  panel: Panel;
  kitName: string;
  /** ready: released results; processing: on its way to the lab or being tested. */
  status: "ready" | "processing";
  /** Released (ready) or the last status change (processing), ISO. */
  date: string;
  /** Targets on the panel (ready only). */
  tested: number;
  detected: number;
}

export interface AppV2KitAtHome {
  code: string;
  petId: string | null;
  species: Species;
  panel: Panel;
  kitName: string;
  status: KitStatus;
  /** What to do next, for the Home card. */
  next: "register" | "collect" | "ship";
}

export type AppV2PetStatus = V2PetStatus;

const AT_HOME: KitStatus[] = ["activated", "assigned", "sample_collected"];
const AT_LAB: KitStatus[] = ["in_transit", "received_at_lab", "processing", "rerun"];

/** "5 yrs 3 mos", "7 mos", "3 yrs", from a yyyy-mm-dd birthday. */
export function formatPetAge(dob: string | null, now = new Date()): string | null {
  if (!dob) return null;
  const [y, m, d] = dob.split("-").map(Number) as [number, number, number];
  let months = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
  if (now.getDate() < d) months--;
  if (months < 0) return null;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const yr = years ? `${years} ${years === 1 ? "yr" : "yrs"}` : "";
  const mo = rest ? `${rest} ${rest === 1 ? "mo" : "mos"}` : "";
  return [yr, mo].filter(Boolean).join(" ") || "Under 1 mo";
}

export function petDetails(p: { breed: string | null; dateOfBirth: string | null; weightLbs: number | null }, now = new Date()): string {
  const weight = p.weightLbs == null ? null : `${Number.isInteger(p.weightLbs) ? p.weightLbs : p.weightLbs.toFixed(1)} lbs`;
  return [p.breed, formatPetAge(p.dateOfBirth, now), weight].filter(Boolean).join(" · ");
}

/** Where a pet stands and the result behind it (see v2PetStatus). */
export const petStatusFrom: (results: AppV2Result[], petId: string) => { status: AppV2PetStatus; result: AppV2Result | null } = v2PetStatus;

// ── Home ───────────────────────────────────────────────────────────────

/** Everything Home and Results need: pets, results (newest first) and kits waiting at home. */
export async function getAppV2Home(ctx: CustomerContext) {
  const db = getDb();
  const [customer, pets, kits] = await Promise.all([
    db.query.customers.findFirst({ where: eq(s.customers.id, ctx.customerId), columns: { firstName: true } }),
    db.query.pets.findMany({ where: eq(s.pets.customerId, ctx.customerId), orderBy: [s.pets.createdAt] }),
    db.query.kits.findMany({
      where: and(eq(s.kits.customerId, ctx.customerId), sql`${s.kits.code} is not null`, inArray(s.kits.status, [...AT_HOME, ...AT_LAB, "completed"])),
      orderBy: desc(s.kits.statusChangedAt),
      columns: { id: true, code: true, petId: true, species: true, panel: true, status: true, statusChangedAt: true },
    }),
  ]);

  // Newest released result per completed kit.
  const completedIds = kits.filter((k) => k.status === "completed").map((k) => k.id);
  const released = completedIds.length
    ? await db
        .select({ kitId: s.labResults.kitId, targets: s.labResults.targets, releasedAt: s.labResults.releasedAt })
        .from(s.labResults)
        .where(and(inArray(s.labResults.kitId, completedIds), eq(s.labResults.status, "released")))
        .orderBy(desc(s.labResults.releasedAt))
    : [];
  const latest = new Map<string, (typeof released)[number]>();
  for (const r of released) if (!latest.has(r.kitId)) latest.set(r.kitId, r);

  const results: AppV2Result[] = [];
  for (const k of kits) {
    const base = { kitCode: k.code!, petId: k.petId, species: k.species, panel: k.panel, kitName: kitDisplayName(k.species, k.panel) };
    if (AT_LAB.includes(k.status)) {
      results.push({ ...base, status: "processing", date: k.statusChangedAt.toISOString(), tested: 0, detected: 0 });
    } else if (k.status === "completed") {
      const r = latest.get(k.id);
      if (!r) continue; // completed with nothing released (older imports): the live report handles these
      results.push({
        ...base,
        status: "ready",
        date: (r.releasedAt ?? k.statusChangedAt).toISOString(),
        tested: r.targets.length,
        detected: r.targets.filter((t) => t.call === "detected").length,
      });
    }
  }
  results.sort((a, b) => b.date.localeCompare(a.date));

  const kitsAtHome: AppV2KitAtHome[] = kits
    .filter((k) => AT_HOME.includes(k.status))
    .map((k) => ({
      code: k.code!,
      petId: k.petId,
      species: k.species,
      panel: k.panel,
      kitName: kitDisplayName(k.species, k.panel),
      status: k.status,
      next: k.status === "sample_collected" ? ("ship" as const) : k.status === "activated" ? ("register" as const) : ("collect" as const),
    }));

  const now = new Date();
  return {
    firstName: customer?.firstName ?? null,
    pets: pets.map(
      (p): AppV2Pet & { status: AppV2PetStatus } => ({
        id: p.id,
        name: p.name,
        species: p.species,
        breed: p.breed,
        sex: p.sex,
        details: petDetails(p, now),
        photoUrl: p.photoUrl,
        ownPhoto: isCustomPhotoUrl(p.photoUrl),
        status: petStatusFrom(results, p.id).status,
      }),
    ),
    results,
    kitsAtHome,
  };
}

// ── Kit ────────────────────────────────────────────────────────────────

/** One kit for the v2 kit screen: the live kit plus when it reached each step after collecting. */
export async function getAppV2Kit(ctx: CustomerContext, rawCode: string) {
  const parsed = parseKitCode(rawCode);
  if (!parsed) throw notFound("Kit");
  const kit = await getMyKit(ctx, parsed.code);
  const history = await getDb()
    .select({ to: sql<string>`${s.events.payload}->>'to'`, at: sql<Date>`min(${s.events.occurredAt})`.mapWith((v) => new Date(v)) })
    .from(s.events)
    .where(and(eq(s.events.entityType, "kit"), eq(s.events.entityId, kit.id), eq(s.events.type, "kit.status_changed")))
    .groupBy(sql`${s.events.payload}->>'to'`);
  const at = (status: KitStatus) => history.find((h) => h.to === status)?.at.toISOString() ?? null;
  return {
    ...kit,
    statusLabel: KIT_STATUS_META[kit.status].label,
    tracking: {
      collectedAt: at("sample_collected"),
      inTransitAt: at("in_transit"),
      receivedAt: at("received_at_lab"),
      completedAt: at("completed"),
    },
  };
}

// ── Account ────────────────────────────────────────────────────────────

export interface AppV2AccountPet extends AppV2Pet {
  /** The pet's current membership, or null when it has none (or it ended). */
  membership: { plan: MembershipPlan; renewsAt: string } | null;
}

/**
 * The v2 Account screen: who is signed in, and each pet with its current membership (the member
 * badge and the Membership rows). Orders and referrals have no customer service yet, so they're
 * not here.
 */
export async function getAppV2Account(ctx: CustomerContext, now = new Date()) {
  const db = getDb();
  const [customer, pets, memberships] = await Promise.all([
    db.query.customers.findFirst({ where: eq(s.customers.id, ctx.customerId), columns: { firstName: true, lastName: true, email: true } }),
    db.query.pets.findMany({ where: eq(s.pets.customerId, ctx.customerId), orderBy: [s.pets.createdAt] }),
    db
      .select({ petId: s.memberships.petId, plan: s.memberships.plan, status: s.memberships.status, renewsAt: s.memberships.renewsAt })
      .from(s.memberships)
      .innerJoin(s.pets, eq(s.pets.id, s.memberships.petId))
      .where(and(eq(s.pets.customerId, ctx.customerId), eq(s.memberships.status, "active")))
      .orderBy(desc(s.memberships.currentPeriodStart)),
  ]);
  if (!customer) throw notFound("Account");

  const current = new Map<string, AppV2AccountPet["membership"]>();
  for (const m of memberships) {
    if (!m.petId || current.has(m.petId) || membershipState(m, now) !== "active") continue;
    current.set(m.petId, { plan: m.plan, renewsAt: m.renewsAt.toISOString() });
  }

  return {
    owner: { firstName: customer.firstName, lastName: customer.lastName, email: customer.email },
    pets: pets.map(
      (p): AppV2AccountPet => ({
        id: p.id,
        name: p.name,
        species: p.species,
        breed: p.breed,
        sex: p.sex,
        details: petDetails(p, now),
        photoUrl: p.photoUrl,
        ownPhoto: isCustomPhotoUrl(p.photoUrl),
        membership: current.get(p.id) ?? null,
      }),
    ),
  };
}
