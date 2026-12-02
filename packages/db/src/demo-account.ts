/**
 * Creates the App Store / Google Play review account: one customer with two
 * pets and four released lab results, so reviewers see a full app.
 *
 *   pnpm --filter @petwealth/db demo:account            # dry run, prints the plan
 *   pnpm --filter @petwealth/db demo:account --apply    # writes it
 *
 * Results copy the targets and controls of real released results with the
 * same species, panel and outcome (no customer data comes along). Kits use
 * lot 900, which is never printed, and have no order, so revenue is
 * untouched. All kits are completed, so no reminder emails go out.
 * Safe to run again: it stops if the customer already exists.
 *
 * Sign-in: the reviewer login is created by signing up in the app with
 * DEMO_EMAIL; the portal links it to this customer by email.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "./client";
import * as s from "./schema";

const DEMO_EMAIL = "appreview@petwealth.com";
const apply = process.argv.includes("--apply");
const db = getDb();
const daysAgo = (d: number, h = 0) => new Date(Date.now() - d * 86_400_000 - h * 3_600_000);

type Health = "clean" | "needs_attention";
const PLAN = [
  { pet: "Maple", species: "dog" as const, panel: "fecal" as const, code: "CFEC-900-001", health: "needs_attention" as Health, completedDaysAgo: 41 },
  { pet: "Maple", species: "dog" as const, panel: "oral" as const, code: "CORA-900-001", health: "clean" as Health, completedDaysAgo: 12 },
  { pet: "Juniper", species: "cat" as const, panel: "fecal" as const, code: "FFEC-900-001", health: "clean" as Health, completedDaysAgo: 33 },
  { pet: "Juniper", species: "cat" as const, panel: "respiratory" as const, code: "FRES-900-001", health: "needs_attention" as Health, completedDaysAgo: 6 },
];

/** Newest real released result with this shape; for "needs attention", one with only 1 or 2 detections so it reads calmly. */
async function template(species: "dog" | "cat", panel: "fecal" | "oral" | "respiratory", health: Health) {
  const detected = sql<number>`(select count(*) from jsonb_array_elements(${s.labResults.targets}) t where t->>'call' = 'detected')`;
  const rows = await db
    .select({ targets: s.labResults.targets, controls: s.labResults.controls, panelCode: s.labResults.panelCode })
    .from(s.labResults)
    .innerJoin(s.kits, eq(s.kits.id, s.labResults.kitId))
    .where(
      and(
        eq(s.labResults.status, "released"),
        eq(s.labResults.healthStatus, health),
        eq(s.kits.species, species),
        eq(s.kits.panel, panel),
        sql`jsonb_array_length(${s.labResults.targets}) > 0`,
        health === "clean" ? sql`${detected} = 0` : sql`${detected} between 1 and 2`,
      ),
    )
    .orderBy(desc(s.labResults.releasedAt))
    .limit(1);
  if (!rows[0]) throw new Error(`No released ${species} ${panel} ${health} result to copy.`);
  return rows[0];
}

async function main() {
  const [existing] = await db.select({ id: s.customers.id }).from(s.customers).where(sql`lower(${s.customers.email}) = ${DEMO_EMAIL}`);
  if (existing) return console.log(`Demo customer already exists (${existing.id}). Nothing to do.`);
  const taken = await db.select({ code: s.kits.code }).from(s.kits).where(sql`${s.kits.code} like '%-900-%'`);
  if (taken.length) throw new Error(`Lot 900 kit codes already in use: ${taken.map((k) => k.code).join(", ")}`);

  const templates = await Promise.all(PLAN.map((p) => template(p.species, p.panel, p.health)));
  for (const [i, p] of PLAN.entries()) {
    const det = templates[i]!.targets.filter((t) => t.call === "detected").map((t) => t.name);
    console.log(`${p.code}  ${p.pet} ${p.species} ${p.panel}: ${p.health}, ${templates[i]!.targets.length} targets${det.length ? `, detected: ${det.join(", ")}` : ""}`);
  }
  if (!apply) return console.log(`\nDry run. Re-run with --apply to create ${DEMO_EMAIL} with these results.`);

  await db.transaction(async (tx) => {
    const [customer] = await tx
      .insert(s.customers)
      .values({ email: DEMO_EMAIL, firstName: "Jamie", lastName: "Demo", customerType: "pet_parent", onboardedAt: daysAgo(60), createdAt: daysAgo(60) })
      .returning();
    const pets = await tx
      .insert(s.pets)
      .values([
        { customerId: customer!.id, name: "Maple", species: "dog", breed: "Golden Retriever", dateOfBirth: "2021-04-18", sex: "female", spayedNeutered: true, weightLbs: 62 },
        { customerId: customer!.id, name: "Juniper", species: "cat", breed: "Domestic Shorthair", dateOfBirth: "2022-09-03", sex: "male", spayedNeutered: true, weightLbs: 11 },
      ])
      .returning();
    const petId = (name: string) => pets.find((x) => x.name === name)!.id;

    for (const [i, p] of PLAN.entries()) {
      const t = templates[i]!;
      const d = p.completedDaysAgo;
      const steps = [
        { to: "activated", at: daysAgo(d + 7) },
        { to: "assigned", at: daysAgo(d + 7) },
        { to: "sample_collected", at: daysAgo(d + 6) },
        { to: "in_transit", at: daysAgo(d + 5) },
        { to: "received_at_lab", at: daysAgo(d + 2) },
        { to: "processing", at: daysAgo(d + 1) },
        { to: "completed", at: daysAgo(d) },
      ];
      const [kit] = await tx
        .insert(s.kits)
        .values({
          code: p.code, customerId: customer!.id, petId: petId(p.pet), species: p.species, panel: p.panel, status: "completed",
          activatedAt: steps[0]!.at, receivedAt: steps[4]!.at, completedAt: steps[6]!.at, statusChangedAt: steps[6]!.at, createdAt: steps[0]!.at,
        })
        .returning();
      await tx.insert(s.events).values([
        { entityType: "kit", entityId: kit!.id, type: "kit.created", actorType: "system", actorLabel: "demo account", payload: { source: "demo" }, occurredAt: steps[0]!.at },
        ...steps.map((st, j) => ({
          entityType: "kit", entityId: kit!.id, type: "kit.status_changed", actorType: "system" as const, actorLabel: "demo account",
          payload: { from: j === 0 ? "ordered" : steps[j - 1]!.to, to: st.to }, occurredAt: st.at,
        })),
      ]);
      await tx.insert(s.labResults).values({
        kitId: kit!.id, status: "released", healthStatus: p.health, sample: p.code, panelCode: t.panelCode,
        targets: t.targets, controls: t.controls, raw: { source: "demo" }, reportedAt: steps[6]!.at, releasedAt: steps[6]!.at,
      });
    }
    console.log(`\nCreated ${DEMO_EMAIL} (customer ${customer!.id}) with 2 pets and ${PLAN.length} released results.`);
  });
}

await main();
await db.$client.end();
