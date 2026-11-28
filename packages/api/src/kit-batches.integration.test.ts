/**
 * Kit ID generation against a real database.
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Sequences only go up, so each test reads where the sequence is before asserting.
 */
import { randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, formatKitSerial } from "@petwealth/domain";
import { eq, getDb, schema as s, sql } from "@petwealth/db";
import { TestCarrier } from "@petwealth/integrations/carrier";
import { TestEmailSender } from "@petwealth/integrations/email";
import type { StaffContext } from "./context";
import { AppError } from "./errors";
import { generateKitBatch, getKitBatch, getKitBatchExport, listKitBatchCodes } from "./services/kit-batches";
import { registerKitsAsStaff } from "./services/returns";

const run = process.env.RUN_DB_TESTS === "1";
// Batches record who created them (FK to staff_users), so the test staff must exist.
const staff: StaffContext = {
  kind: "staff",
  staffId: "",
  email: `kitgen.staff.${randomInt(1e9)}@petwealth.com`,
  name: "Test",
  role: "super_admin",
  permissions: new Set(ALL_PERMISSIONS),
  via: "admin_ui",
};

/** Next serial the sequence will hand out (without consuming it). */
async function peekNext(sequence: string): Promise<number> {
  const rows = (await getDb().execute(
    sql`select last_value, is_called from ${sql.identifier(sequence)}`,
  )) as unknown as { last_value: string; is_called: boolean }[];
  const { last_value, is_called } = rows[0]!;
  return Number(last_value) + (is_called ? 1 : 0);
}

/** `CFEC-500-012` → 500012 */
const serialOf = (code: string) => Number(code.slice(5).replace("-", ""));

describe.skipIf(!run)("kit ID generation (db)", () => {
  beforeAll(async () => {
    const [row] = await getDb().insert(s.staffUsers).values({ email: staff.email, name: "Test", role: "super_admin", status: "active" }).returning();
    staff.staffId = row!.id;
  });
  afterAll(async () => {
    await getDb().$client.end();
  });

  it("hands out contiguous codes from 500-000 up, one sequence per species and test", async () => {
    const next = await peekNext("kit_serial_cfec");
    expect(next).toBeGreaterThanOrEqual(500_000);

    const a = await generateKitBatch(staff, { species: "dog", panel: "fecal", quantity: "3", lotNumber: "LOT-T1", mfgDate: "2026-11-01" });
    const b = await generateKitBatch(staff, { species: "dog", panel: "fecal", quantity: 2 });
    expect(a).toMatchObject({ quantity: 3, firstCode: formatKitSerial("dog", "fecal", next), lotNumber: "LOT-T1", mfgDate: "2026-11-01" });
    expect(serialOf(a.lastCode)).toBe(next + 2);
    expect(serialOf(b.firstCode)).toBe(next + 3);
    expect(b.number).toBeGreaterThan(a.number!);

    const page = await listKitBatchCodes(staff, a.id, {});
    expect(page.items.map((r) => r.code)).toEqual([0, 1, 2].map((i) => formatKitSerial("dog", "fecal", next + i)));
    expect(page.items.every((r) => r.kit === null && r.voidedAt === null)).toBe(true);

    // Another species+test has its own counter.
    const cat = await generateKitBatch(staff, { species: "cat", panel: "oral", quantity: 1 });
    expect(cat.firstCode).toMatch(/^FORA-\d{3}-\d{3}$/);
    expect(serialOf(cat.firstCode)).toBeGreaterThanOrEqual(500_000);

    const event = await getDb().query.events.findFirst({ where: eq(s.events.entityId, a.id) });
    expect(event).toMatchObject({ entityType: "kit_batch", type: "kit_batch.created", actorLabel: staff.email });
  });

  it("skips a code that already exists as a kit instead of reusing it", async () => {
    const next = await peekNext("kit_serial_cres");
    const typo = formatKitSerial("dog", "respiratory", next + 1);
    await getDb().insert(s.kits).values({ code: typo, species: "dog", panel: "respiratory", status: "ordered" });

    const batch = await generateKitBatch(staff, { species: "dog", panel: "respiratory", quantity: 3 });
    const codes = (await listKitBatchCodes(staff, batch.id, {})).items.map((r) => r.code);
    expect(codes).not.toContain(typo);
    expect(codes).toEqual([next, next + 2, next + 3].map((n) => formatKitSerial("dog", "respiratory", n)));

    const event = await getDb().query.events.findFirst({ where: eq(s.events.entityId, batch.id) });
    expect(event?.payload).toMatchObject({ skipped: [typo] });
  });

  it("needs the kits.generate permission and valid input", async () => {
    const noGen: StaffContext = { ...staff, role: "ops", permissions: new Set(["kits.view"]) };
    await expect(generateKitBatch(noGen, { species: "dog", panel: "fecal", quantity: 1 })).rejects.toMatchObject({ status: 403 });
    await expect(generateKitBatch(staff, { species: "dog", panel: "fecal", quantity: 0 })).rejects.toThrow();
    await expect(getKitBatch(staff, "not-a-uuid")).rejects.toBeInstanceOf(AppError);
  });

  it("exports QR URLs, and a generated code registers like any printed tube", async () => {
    const batch = await generateKitBatch(staff, { species: "cat", panel: "fecal", quantity: 2 });
    const { codes } = await getKitBatchExport(staff, batch.id);
    expect(codes[0]).toEqual({ code: batch.firstCode, qrUrl: expect.stringMatching(new RegExp(`/activate\\?kit_id=${batch.firstCode}$`)) });

    const db = getDb();
    const n = randomInt(1e9);
    const [c] = await db.insert(s.customers).values({ email: `kitgen.${n}@example.com`, firstName: "Gen", lastName: `Test${n}`, phone: "+14155550199" }).returning();
    await db.insert(s.addresses).values({ customerId: c!.id, line1: "1 Test St", city: "Austin", region: "TX", postalCode: "78701", isDefault: true });
    const [pet] = await db.insert(s.pets).values({ customerId: c!.id, name: "Mochi", species: "cat" }).returning();

    await registerKitsAsStaff(staff, c!.id, { kits: [{ kitCode: batch.firstCode, petId: pet!.id }] }, { carrier: new TestCarrier(), email: new TestEmailSender() });

    const after = await getKitBatch(staff, batch.id);
    expect(after.registered).toBe(1);
    const page = await listKitBatchCodes(staff, batch.id, {});
    expect(page.items[0]).toMatchObject({ code: batch.firstCode, kit: { status: "assigned" } });
    expect(page.items[1]!.kit).toBeNull();
  });
});
