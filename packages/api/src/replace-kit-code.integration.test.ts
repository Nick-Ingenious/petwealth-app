/**
 * Staff "Replace kit ID" against a real database.
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Creates its own customers, pets and random kit codes, so it can re-run without reseeding.
 */
import { randomInt } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { ALL_PERMISSIONS } from "@petwealth/domain";
import { eq, getDb, schema as s } from "@petwealth/db";
import { TestCarrier } from "@petwealth/integrations/carrier";
import { TestEmailSender } from "@petwealth/integrations/email";
import type { StaffContext } from "./context";
import { freshKitCode } from "./test-kit-codes";
import { replaceKitCode } from "./services/kits";
import { registerKitsAsStaff } from "./services/returns";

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
const opts = () => ({ carrier: new TestCarrier(), email: new TestEmailSender() });

async function makeCustomer() {
  const db = getDb();
  const n = randomInt(1e9);
  const [c] = await db.insert(s.customers).values({ email: `replace-kit.${n}@example.com`, firstName: "Del", lastName: `Test${n}` }).returning();
  await db.insert(s.addresses).values({ customerId: c!.id, line1: "1 Test St", city: "Austin", region: "TX", postalCode: "78701", isDefault: true });
  const [cat] = await db.insert(s.pets).values({ customerId: c!.id, name: "Nibbles", species: "cat" }).returning();
  return { customer: c!, cat: cat! };
}

const kitByCode = (code: string) => getDb().query.kits.findFirst({ where: eq(s.kits.code, code) });

async function registered() {
  const { customer, cat } = await makeCustomer();
  const code = await freshKitCode("cat", "respiratory");
  const reg = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: code, petId: cat.id }] }, opts());
  return { customer, cat, code, reg, kit: (await kitByCode(code))! };
}

describe.skipIf(!run)("replace kit ID (db)", () => {
  afterAll(async () => {
    await getDb().$client.end();
  });

  it("changes only the ID, logs it, emails nobody and frees the wrong ID for its real owner", async () => {
    const { customer, code, reg, kit } = await registered();
    const db = getDb();
    const mailers = () => db.query.shipments.findMany({ where: eq(s.shipments.customerId, customer.id), with: { kits: true } });
    const messages = () => db.$count(s.notifications, eq(s.notifications.customerId, customer.id));
    const [mailersBefore, messagesBefore] = [await mailers(), await messages()];
    const next = await freshKitCode("cat", "respiratory");

    expect(await replaceKitCode(staff, { kitCode: code, newKitCode: ` ${next.toLowerCase()} `, note: "Typed the fecal number" })).toEqual({ code: next });

    const { updatedAt: _a, ...after } = (await kitByCode(next))!;
    const { updatedAt: _b, ...before } = kit;
    expect(after).toEqual({ ...before, code: next });
    expect(await mailers()).toEqual(mailersBefore);
    expect(mailersBefore).toMatchObject([{ rmaNumber: reg.rmaNumber, kits: [{ kitId: kit.id }] }]);
    expect(await messages()).toBe(messagesBefore);
    const events = (await db.select().from(s.events).where(eq(s.events.entityId, kit.id))).filter((e) => e.type === "kit.code_corrected");
    expect(events).toMatchObject([{ actorType: "staff", payload: { from: code, to: next, status: "assigned", note: "Typed the fecal number" } }]);

    const owner = await makeCustomer();
    const theirs = await registerKitsAsStaff(staff, owner.customer.id, { kits: [{ kitCode: code, petId: owner.cat.id }] }, opts());
    expect(theirs.kits).toEqual([{ code, petName: "Nibbles" }]);
  });

  it("refuses an ID for another test or species, the same ID and one that isn't valid", async () => {
    const { code } = await registered();
    await expect(replaceKitCode(staff, { kitCode: code, newKitCode: await freshKitCode("cat", "fecal") })).rejects.toThrow(/cat fecal kit, but this is a cat respiratory kit/);
    await expect(replaceKitCode(staff, { kitCode: code, newKitCode: await freshKitCode("dog", "respiratory") })).rejects.toThrow(/dog respiratory kit/);
    await expect(replaceKitCode(staff, { kitCode: code, newKitCode: code })).rejects.toThrow(/already/);
    await expect(replaceKitCode(staff, { kitCode: code, newKitCode: "FRES-12" })).rejects.toThrow(/Not a valid kit ID/);
    expect(await kitByCode(code)).toBeDefined();
  });

  it("refuses an ID that is already on a kit", async () => {
    const a = await registered();
    const b = await registered();
    await expect(replaceKitCode(staff, { kitCode: a.code, newKitCode: b.code })).rejects.toThrow(/another account/);
    const waiting = await freshKitCode("cat", "respiratory");
    await getDb().insert(s.kits).values({ code: waiting, customerId: a.customer.id, species: "cat", panel: "respiratory", status: "shipped" });
    await expect(replaceKitCode(staff, { kitCode: a.code, newKitCode: waiting })).rejects.toThrow(/waiting to be registered/);
  });

  it("lets only one of two kits take the same new ID at once", async () => {
    const a = await registered();
    const b = await registered();
    const next = await freshKitCode("cat", "respiratory");
    const done = await Promise.allSettled([a, b].map((k) => replaceKitCode(staff, { kitCode: k.code, newKitCode: next })));
    expect(done.map((d) => d.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(done.find((d) => d.status === "rejected")).toMatchObject({ reason: { status: 409 } });
  });

  it("refuses once the lab has reported, and on a finished kit", async () => {
    const { code, kit } = await registered();
    const db = getDb();
    const next = await freshKitCode("cat", "respiratory");
    const [result] = await db.insert(s.labResults).values({ kitId: kit.id, status: "pending", targets: [], raw: {}, reportedAt: new Date() }).returning();
    await expect(replaceKitCode(staff, { kitCode: code, newKitCode: next })).rejects.toThrow(/has lab results/);
    await db.delete(s.labResults).where(eq(s.labResults.id, result!.id));
    await db.update(s.kits).set({ status: "closed" }).where(eq(s.kits.id, kit.id));
    await expect(replaceKitCode(staff, { kitCode: code, newKitCode: next })).rejects.toMatchObject({ status: 409 });
  });

  it("needs the kits.manage permission", async () => {
    const viewer: StaffContext = { ...staff, role: "lab_tech", permissions: new Set(["kits.view"]) };
    await expect(replaceKitCode(viewer, { kitCode: "FRES-001-550", newKitCode: "FRES-001-551" })).rejects.toMatchObject({ status: 403 });
  });
});
