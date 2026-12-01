/**
 * Staff "Delete kit" against a real database.
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Creates its own customers, pets and random kit codes, so it can re-run without reseeding.
 */
import { randomInt } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { ALL_PERMISSIONS } from "@petwealth/domain";
import { and, eq, getDb, schema as s } from "@petwealth/db";
import { TestCarrier } from "@petwealth/integrations/carrier";
import { TestEmailSender } from "@petwealth/integrations/email";
import type { StaffContext } from "./context";
import { freshKitCode } from "./test-kit-codes";
import { deleteKit } from "./services/kits";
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
  const [c] = await db.insert(s.customers).values({ email: `delete-kit.${n}@example.com`, firstName: "Del", lastName: `Test${n}` }).returning();
  await db.insert(s.addresses).values({ customerId: c!.id, line1: "1 Test St", city: "Austin", region: "TX", postalCode: "78701", isDefault: true });
  const [cat] = await db.insert(s.pets).values({ customerId: c!.id, name: "Nibbles", species: "cat" }).returning();
  return { customer: c!, cat: cat! };
}

const kitByCode = (code: string) => getDb().query.kits.findFirst({ where: eq(s.kits.code, code) });
const mailer = (rma: string) => getDb().query.shipments.findFirst({ where: eq(s.shipments.rmaNumber, rma) });

describe.skipIf(!run)("delete kit (db)", () => {
  afterAll(async () => {
    await getDb().$client.end();
  });

  it("deletes a kit registered without an order, its mailer and label, so the ID can be registered again", async () => {
    const { customer, cat } = await makeCustomer();
    const code = await freshKitCode("cat", "oral");
    const reg = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: code, petId: cat.id }] }, opts());
    expect(reg.label.status).toBe("label_created");
    const kit = await kitByCode(code);

    const res = await deleteKit(staff, code);
    expect(res).toEqual({ code, outcome: "deleted", mailersDeleted: [reg.rmaNumber] });
    expect(await kitByCode(code)).toBeUndefined();
    expect(await mailer(reg.rmaNumber)).toBeUndefined();
    const queued = await getDb().select().from(s.notifications).where(and(eq(s.notifications.customerId, customer.id), eq(s.notifications.status, "queued")));
    expect(queued.filter((q) => q.kitId === kit!.id)).toHaveLength(0);
    const [event] = await getDb().select().from(s.events).where(and(eq(s.events.entityId, kit!.id), eq(s.events.type, "kit.deleted")));
    expect(event?.payload).toMatchObject({ code, mailersDeleted: [reg.rmaNumber] });

    const again = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: code, petId: cat.id }] }, opts());
    expect(again.kits).toEqual([{ code, petName: "Nibbles" }]);
  });

  it("puts an order's kit back to waiting for a tube instead of deleting it", async () => {
    const { customer, cat } = await makeCustomer();
    const db = getDb();
    const [order] = await db.insert(s.orders).values({ customerId: customer.id, source: "manual", subtotalCents: 9900, totalCents: 9900, placedAt: new Date() }).returning();
    const shippedAt = new Date(Date.now() - 86_400_000);
    const [waiting] = await db
      .insert(s.kits)
      .values({ customerId: customer.id, orderId: order!.id, species: "cat", panel: "oral", status: "delivered", shippedAt })
      .returning();
    const code = await freshKitCode("cat", "oral");
    const reg = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: code, petId: cat.id }] }, opts());
    expect((await kitByCode(code))?.id).toBe(waiting!.id); // matched the order's kit

    const res = await deleteKit(staff, code);
    expect(res.outcome).toBe("reset");
    const after = await db.query.kits.findFirst({ where: eq(s.kits.id, waiting!.id) });
    expect(after).toMatchObject({ code: null, petId: null, status: "delivered", orderId: order!.id, customerId: customer.id, activatedAt: null });
    expect(await mailer(reg.rmaNumber)).toBeUndefined();

    // Registering the same ID again fills the same order kit.
    await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: code, petId: cat.id }] }, opts());
    expect((await kitByCode(code))?.id).toBe(waiting!.id);
  });

  it("only takes the kit off a mailer it shares with other kits", async () => {
    const { customer, cat } = await makeCustomer();
    const [a, b] = [await freshKitCode("cat", "fecal"), await freshKitCode("cat", "oral")];
    const reg = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: a, petId: cat.id }, { kitCode: b, petId: cat.id }] }, opts());

    const res = await deleteKit(staff, a);
    expect(res.mailersDeleted).toEqual([]);
    const m = await mailer(reg.rmaNumber);
    expect(m).toBeDefined();
    const left = await getDb().select().from(s.shipmentKits).where(eq(s.shipmentKits.shipmentId, m!.id));
    expect(left).toHaveLength(1);
  });

  it("refuses once the lab has reported on the kit", async () => {
    const { customer, cat } = await makeCustomer();
    const code = await freshKitCode("cat", "respiratory");
    await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: code, petId: cat.id }] }, opts());
    const kit = await kitByCode(code);
    await getDb().insert(s.labResults).values({ kitId: kit!.id, raw: {}, reportedAt: new Date() });

    await expect(deleteKit(staff, code)).rejects.toMatchObject({ status: 409 });
    expect(await kitByCode(code)).toBeDefined();
  });

  it("needs permission to change kits", async () => {
    const viewer: StaffContext = { ...staff, role: "customer_support", permissions: new Set(["kits.view"]) };
    await expect(deleteKit(viewer, "FORA-001-550")).rejects.toMatchObject({ status: 403 });
  });
});
