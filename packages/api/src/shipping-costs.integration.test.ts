/**
 * Shipment pricing and unit costs against a real database.
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Creates its own customers, shipments and staff, so it can re-run without reseeding.
 */
import { randomInt } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { ALL_PERMISSIONS } from "@petwealth/domain";
import { eq, getDb, schema as s } from "@petwealth/db";
import { TestCarrier } from "@petwealth/integrations/carrier";
import type { StaffContext } from "./context";
import { priceShipments, shipmentsToPrice } from "./services/shipping-costs";
import { addUnitCost, deleteUnitCost, updateUnitCost, loadCostBook } from "./services/unit-costs";

const run = process.env.RUN_DB_TESTS === "1";

async function makeShipments() {
  const db = getDb();
  const n = randomInt(1e9);
  const [c] = await db.insert(s.customers).values({ email: `ship.${n}@example.com`, firstName: "Ship", lastName: `Cost${n}` }).returning();
  await db.insert(s.addresses).values({ customerId: c!.id, line1: "1 Test St", city: "Chicago", region: "IL", postalCode: "60601-1234", isDefault: true });
  return db
    .insert(s.shipments)
    .values([
      { direction: "return", carrier: "test", customerId: c!.id, trackingNumber: `TESTRET${n}`, status: "delivered" },
      { direction: "outbound", carrier: "test", customerId: c!.id, trackingNumber: `TESTOUT${n}`, status: "in_transit" },
      { direction: "return", carrier: "test", customerId: c!.id, trackingNumber: `TESTNEW${n}`, status: "label_created" },
    ])
    .returning();
}

describe.skipIf(!run)("shipping costs and unit costs (db)", () => {
  afterAll(async () => {
    await getDb().$client.end();
  });

  it("prices shipped packages once, at our rates, and skips what can't be priced for a day", async () => {
    const [ret, out, notShipped] = await makeShipments();
    const ours = (await shipmentsToPrice("test")).filter((x) => [ret!.id, out!.id, notShipped!.id].includes(x.id));
    expect(ours.map((x) => x.id).sort()).toEqual([ret!.id, out!.id].sort());
    expect(ours.find((x) => x.id === ret!.id)!.customerPostalCode).toBe("60601");

    // No warehouse ZIP: the outbound package can't be priced.
    const r = await priceShipments(ours, { carrier: new TestCarrier(), env: {} });
    expect(r).toMatchObject({ checked: 2, priced: 1, failed: 1 });
    const [retRow] = await getDb().select().from(s.shipments).where(eq(s.shipments.id, ret!.id));
    // Test carrier: $10 + $2 a pound (1 lb assumed), not residential.
    expect(retRow).toMatchObject({ costCents: 1200, costSource: "fedex_quote", costError: null });
    expect(retRow!.costDetail).toMatchObject({ fromPostalCode: "60601", serviceType: "FEDEX_2_DAY", guessed: ["service", "weight", "from", "to"] });
    const [outRow] = await getDb().select().from(s.shipments).where(eq(s.shipments.id, out!.id));
    expect(outRow).toMatchObject({ costCents: null, costError: "No origin ZIP code to price this shipment with." });

    // Neither comes up again today: one is priced, the other waits a day.
    const again = (await shipmentsToPrice("test")).filter((x) => [ret!.id, out!.id].includes(x.id));
    expect(again).toEqual([]);
    const tomorrow = new Date(Date.now() + 25 * 60 * 60 * 1000);
    const retry = (await shipmentsToPrice("test", { now: tomorrow })).filter((x) => [ret!.id, out!.id].includes(x.id));
    expect(retry.map((x) => x.id)).toEqual([out!.id]);

    // With the warehouse ZIP it prices, as a home delivery.
    const r2 = await priceShipments(retry, { carrier: new TestCarrier(), env: { WAREHOUSE_POSTAL_CODE: "11803" } });
    expect(r2.shipments[0]).toMatchObject({ cents: 1500, error: null });
  });

  it("adds dated unit costs, refuses a duplicate date, and deletes them", async () => {
    const [row] = await getDb().insert(s.staffUsers).values({ email: `costs.${randomInt(1e9)}@petwealth.com`, role: "super_admin", status: "active" }).returning();
    const staff: StaffContext = { kind: "staff", staffId: row!.id, email: row!.email, name: null, role: "super_admin", permissions: new Set(ALL_PERMISSIONS), via: "admin_ui" };
    const year = 2100 + randomInt(800);
    const cost = await addUnitCost(staff, { item: "oral", component: "unit", effectiveFrom: `${year}-03-01`, amount: "8.10" });
    expect(cost.cents).toBe(810);
    await expect(addUnitCost(staff, { item: "oral", component: "unit", effectiveFrom: `${year}-03-01`, amount: "9" })).rejects.toThrow(/already a cost/);
    const kitLab = await addUnitCost(staff, { item: "complete", component: "lab_processing", effectiveFrom: `${year}-03-01`, amount: "9" });
    expect(kitLab).toMatchObject({ item: "complete", component: "lab_processing", cents: 900 });
    await expect(addUnitCost(staff, { item: "hat", component: "unit", effectiveFrom: `${year}-03-01`, amount: "9" })).rejects.toThrow();

    const book = await loadCostBook();
    expect(book.cents("oral", "unit", new Date(`${year}-03-02T12:00:00Z`))).toBe(810);

    // Edit corrects the amount and date in place, but won't land on another cost's date.
    const edited = await updateUnitCost(staff, cost.id, { amount: "8.25", effectiveFrom: `${year}-02-15` });
    expect(edited).toMatchObject({ cents: 825, effectiveFrom: `${year}-02-15` });
    expect((await loadCostBook()).cents("oral", "unit", new Date(`${year}-02-20T12:00:00Z`))).toBe(825);
    const later = await addUnitCost(staff, { item: "oral", component: "unit", effectiveFrom: `${year}-04-01`, amount: "9" });
    await expect(updateUnitCost(staff, cost.id, { amount: "8.25", effectiveFrom: `${year}-04-01` })).rejects.toThrow(/already a cost/);
    await expect(updateUnitCost(staff, cost.id, { amount: "-1", effectiveFrom: `${year}-02-15` })).rejects.toThrow();
    await deleteUnitCost(staff, later.id);

    await deleteUnitCost(staff, cost.id);
    await deleteUnitCost(staff, kitLab.id);
    expect((await loadCostBook()).cents("oral", "unit", new Date(`${year}-03-02T12:00:00Z`))).not.toBe(810);
    const events = await getDb().select().from(s.events).where(eq(s.events.entityId, cost.id));
    expect(events.map((e) => e.type).sort()).toEqual(["unit_cost.added", "unit_cost.deleted", "unit_cost.updated"]);
    expect(events.find((e) => e.type === "unit_cost.updated")?.payload).toMatchObject({ from: { cents: 810 }, to: { cents: 825 } });
  });
});
