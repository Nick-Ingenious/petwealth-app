/**
 * Changing the pet on a registered kit, against a real database.
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 */
import { randomInt } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { ALL_PERMISSIONS } from "@petwealth/domain";
import { and, eq, getDb, schema as s } from "@petwealth/db";
import { TestCarrier } from "@petwealth/integrations/carrier";
import type { CustomerContext, StaffContext } from "./context";
import { approvedAiSummary } from "./services/ai-reports";
import { changeKitPet, changeMyKitPet } from "./services/kit-pets";
import { getMyKit } from "./services/portal";
import { registerKitsAsStaff } from "./services/returns";
import { freshKitCode } from "./test-kit-codes";

const run = process.env.RUN_DB_TESTS === "1";
const staff: StaffContext = {
  kind: "staff",
  staffId: "00000000-0000-0000-0000-000000000000",
  email: "test@petwealth.com",
  name: "Test",
  role: "super_admin",
  permissions: new Set(ALL_PERMISSIONS),
  via: "admin_ui",
};

async function setup() {
  const db = getDb();
  const n = randomInt(1e9);
  const [c] = await db.insert(s.customers).values({ email: `change-pet.${n}@example.com`, firstName: "Pet", lastName: `Test${n}` }).returning();
  await db.insert(s.addresses).values({ customerId: c!.id, line1: "1 Test St", city: "Austin", region: "TX", postalCode: "78701", isDefault: true });
  const pets = await db
    .insert(s.pets)
    .values([
      { customerId: c!.id, name: "Asha", species: "cat" as const },
      { customerId: c!.id, name: "Bram", species: "cat" as const },
      { customerId: c!.id, name: "Rex", species: "dog" as const },
    ])
    .returning();
  const pet = (name: string) => pets.find((p) => p.name === name)!.id;
  const code = await freshKitCode("cat", "respiratory");
  await registerKitsAsStaff(staff, c!.id, { kits: [{ kitCode: code, petId: pet("Asha") }] }, { carrier: new TestCarrier() });
  const ctx: CustomerContext = { kind: "customer", customerId: c!.id, email: c!.email, needsOnboarding: false };
  const kit = async () => (await db.select().from(s.kits).where(eq(s.kits.code, code)))[0]!;
  return { ctx, code, pet, kit };
}

describe.skipIf(!run)("changing a kit's pet", () => {
  afterAll(async () => {
    await getDb().$client.end();
  });

  it("lets the customer move their kit before the lab has it, and logs it", async () => {
    const { ctx, code, pet, kit } = await setup();
    expect((await getMyKit(ctx, code)).petChoices?.map((p) => p.name)).toEqual(["Asha", "Bram"]);
    await changeMyKitPet(ctx, code, pet("Bram"));
    const k = await kit();
    expect(k.petId).toBe(pet("Bram"));
    expect(k.status).toBe("assigned");
    const events = await getDb().select().from(s.events).where(and(eq(s.events.entityId, k.id), eq(s.events.type, "kit.pet_changed")));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ actorType: "customer", payload: { from: "Asha", to: "Bram" } });
    // Saving the same pet again changes and logs nothing.
    expect((await changeMyKitPet(ctx, code, pet("Bram"))).changed).toBe(false);
  });

  it("refuses another species, someone else's pet and someone else's kit", async () => {
    const a = await setup();
    const b = await setup();
    await expect(changeMyKitPet(a.ctx, a.code, a.pet("Rex"))).rejects.toThrow(/dog/);
    await expect(changeMyKitPet(a.ctx, a.code, b.pet("Bram"))).rejects.toThrow(/Choose one/);
    await expect(changeMyKitPet(b.ctx, a.code, b.pet("Bram"))).rejects.toMatchObject({ status: 404 });
    await expect(changeKitPet(staff, { kitCode: a.code, petId: b.pet("Bram") })).rejects.toThrow(/Choose one/);
    expect((await a.kit()).petId).toBe(a.pet("Asha"));
  });

  it("stops the customer once the lab has the kit or a result, but not staff", async () => {
    const { ctx, code, pet, kit } = await setup();
    const db = getDb();
    // The lab can upload a result before the kit is scanned in.
    const [result] = await db.insert(s.labResults).values({ kitId: (await kit()).id, status: "released", targets: [], raw: {}, reportedAt: new Date() }).returning();
    await expect(changeMyKitPet(ctx, code, pet("Bram"))).rejects.toThrow(/Contact support/);
    expect((await getMyKit(ctx, code)).petChoices).toBeNull();
    await db.delete(s.labResults).where(eq(s.labResults.id, result!.id));
    await db.update(s.kits).set({ status: "received_at_lab" }).where(eq(s.kits.code, code));
    await expect(changeMyKitPet(ctx, code, pet("Bram"))).rejects.toThrow(/Contact support/);
    await changeKitPet(staff, { kitCode: code, petId: pet("Bram"), note: "Customer mixed up the tubes" });
    expect((await kit()).petId).toBe(pet("Bram"));
  });

  it("hides an approved summary written about the other pet until staff review it again", async () => {
    const { code, pet, kit } = await setup();
    const db = getDb();
    const [result] = await db.insert(s.labResults).values({ kitId: (await kit()).id, status: "released", targets: [], raw: {}, reportedAt: new Date() }).returning();
    await db.insert(s.aiReports).values({ labResultId: result!.id, model: "test", content: { summary: "Asha is well." }, reviewedAt: new Date() });
    expect(await approvedAiSummary(result!.id)).not.toBeNull();
    expect((await changeKitPet(staff, { kitCode: code, petId: pet("Bram") })).summariesToReview).toBe(1);
    expect(await approvedAiSummary(result!.id)).toBeNull();
  });

  it("needs the kits.manage permission", async () => {
    const { code, pet } = await setup();
    await expect(changeKitPet({ ...staff, role: "lab_tech", permissions: new Set(["kits.view"]) }, { kitCode: code, petId: pet("Bram") })).rejects.toMatchObject({ status: 403 });
  });
});
