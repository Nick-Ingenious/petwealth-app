/**
 * Kits the old app activated without choosing a pet (kept as "activated" by the import).
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 */
import { randomInt } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { eq, getDb, schema as s } from "@petwealth/db";
import { TestCarrier } from "@petwealth/integrations/carrier";
import { TestEmailSender } from "@petwealth/integrations/email";
import type { CustomerContext } from "./context";
import { freshKitCode } from "./test-kit-codes";
import { checkKitCode, registerMyKits } from "./services/portal";

const run = process.env.RUN_DB_TESTS === "1";
const opts = () => ({ carrier: new TestCarrier(), email: new TestEmailSender() });

async function customerWithCat() {
  const db = getDb();
  const n = randomInt(1e9);
  const [c] = await db.insert(s.customers).values({ email: `activated-kit.${n}@example.com`, firstName: "Act", lastName: `Test${n}`, onboardedAt: new Date() }).returning();
  await db.insert(s.addresses).values({ customerId: c!.id, line1: "1 Test St", city: "Austin", region: "TX", postalCode: "78701", isDefault: true });
  const [cat] = await db.insert(s.pets).values({ customerId: c!.id, name: "Luther", species: "cat" }).returning();
  const ctx: CustomerContext = { kind: "customer", customerId: c!.id, email: c!.email, needsOnboarding: false };
  return { ctx, cat: cat! };
}

async function importedActivatedKit(customerId: string) {
  const code = await freshKitCode("cat", "oral");
  await getDb().insert(s.kits).values({ code, customerId, species: "cat", panel: "oral", status: "activated", activatedAt: new Date(), legacyId: `kit:${code}` });
  return code;
}

describe.skipIf(!run)("register a kit the old app activated without a pet (db)", () => {
  afterAll(async () => {
    await getDb().$client.end();
  });

  it("lets its owner choose the pet and get a return mailer", async () => {
    const { ctx, cat } = await customerWithCat();
    const code = await importedActivatedKit(ctx.customerId);

    expect(await checkKitCode(ctx, code)).toMatchObject({ ok: true, code });
    const reg = await registerMyKits(ctx, { kits: [{ kitCode: code, petId: cat.id }] }, opts());
    expect(reg.kits).toEqual([{ code, petName: "Luther" }]);
    expect(reg.label.status).toBe("label_created");
    const kit = await getDb().query.kits.findFirst({ where: eq(s.kits.code, code) });
    expect(kit).toMatchObject({ status: "assigned", petId: cat.id });
  });

  it("still refuses it for anyone else", async () => {
    const owner = await customerWithCat();
    const other = await customerWithCat();
    const code = await importedActivatedKit(owner.ctx.customerId);

    expect(await checkKitCode(other.ctx, code)).toMatchObject({ ok: false });
    await expect(registerMyKits(other.ctx, { kits: [{ kitCode: code, petId: other.cat.id }] }, opts())).rejects.toMatchObject({ status: 409 });
  });
});
