/**
 * Returning customers signing in to the portal, and Support's "Reset app login".
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 */
import { randomInt } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { ALL_PERMISSIONS } from "@petwealth/domain";
import { and, eq, getDb, schema as s } from "@petwealth/db";
import type { StaffContext } from "./context";
import { resetPortalLogin } from "./services/customers";
import { relinkPreviewLogin, resolveCustomerContext } from "./services/portal";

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

async function importedCustomer() {
  const n = randomInt(1e9);
  const [c] = await getDb()
    .insert(s.customers)
    .values({ email: `login-reset.${n}@example.com`, firstName: "Old", lastName: `App${n}`, onboardedAt: new Date() })
    .returning();
  return c!;
}
const clerkId = () => `user_test_${randomInt(1e9)}`;
const byId = (id: string) => getDb().query.customers.findFirst({ where: eq(s.customers.id, id) });

describe.skipIf(!run)("portal login (db)", () => {
  afterAll(async () => {
    await getDb().$client.end();
  });

  it("attaches a first login to the imported customer with the same email, in any letter case", async () => {
    const c = await importedCustomer();
    const user = clerkId();
    const ctx = await resolveCustomerContext({ clerkUserId: user, email: c.email.toUpperCase() });
    expect(ctx).toMatchObject({ customerId: c.id, needsOnboarding: false });
    expect((await byId(c.id))?.clerkUserId).toBe(user);
  });

  it("refuses a second login for the same email until Support resets it, then attaches the new one", async () => {
    const c = await importedCustomer();
    const first = clerkId();
    await resolveCustomerContext({ clerkUserId: first, email: c.email });
    const second = clerkId();
    expect(await resolveCustomerContext({ clerkUserId: second, email: c.email })).toBeNull();

    expect(await resetPortalLogin(staff, c.id)).toEqual({ reset: true });
    expect(await resolveCustomerContext({ clerkUserId: second, email: c.email })).toMatchObject({ customerId: c.id });
    expect((await byId(c.id))?.clerkUserId).toBe(second);
    const events = await getDb().select().from(s.events).where(and(eq(s.events.entityId, c.id), eq(s.events.type, "customer.login_reset")));
    expect(events).toHaveLength(1);
  });

  it("does nothing for a customer with no login, and needs Edit customers", async () => {
    const c = await importedCustomer();
    expect(await resetPortalLogin(staff, c.id)).toEqual({ reset: false });
    const viewer: StaffContext = { ...staff, role: "customer_support", permissions: new Set(["customers.view"]) };
    await expect(resetPortalLogin(viewer, c.id)).rejects.toMatchObject({ status: 403 });
  });

  it("moves a production customer's row onto the preview's Clerk user, on previews only", async () => {
    const c = await importedCustomer();
    const production = clerkId();
    await resolveCustomerContext({ clerkUserId: production, email: c.email });
    const preview = clerkId();
    expect(await resolveCustomerContext({ clerkUserId: preview, email: c.email })).toBeNull();

    expect(await relinkPreviewLogin({ clerkUserId: preview, email: c.email }, { VERCEL_ENV: "production" })).toBeNull();
    expect((await byId(c.id))?.clerkUserId).toBe(production);

    expect(await relinkPreviewLogin({ clerkUserId: preview, email: c.email.toUpperCase() }, { VERCEL_ENV: "preview" })).toMatchObject({ customerId: c.id });
    expect((await byId(c.id))?.clerkUserId).toBe(preview);
    const events = await getDb().select().from(s.events).where(and(eq(s.events.entityId, c.id), eq(s.events.type, "customer.login_relinked_preview")));
    expect(events).toHaveLength(1);
  });

  it("leaves rows alone when the preview's Clerk user already has another customer", async () => {
    const a = await importedCustomer();
    const b = await importedCustomer();
    const user = clerkId();
    await resolveCustomerContext({ clerkUserId: clerkId(), email: a.email });
    await resolveCustomerContext({ clerkUserId: user, email: b.email });
    expect(await relinkPreviewLogin({ clerkUserId: user, email: a.email }, { VERCEL_ENV: "preview" })).toBeNull();
    expect((await byId(b.id))?.clerkUserId).toBe(user);
  });
});
