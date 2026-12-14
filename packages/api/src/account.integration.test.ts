/**
 * The v2 Account screen against a real database. Run with:
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Ids are random, so it can run repeatedly without reseeding.
 */
import { randomInt } from "node:crypto";
import { describe, expect, it } from "vitest";
import { getDb, schema as s } from "@petwealth/db";
import type { CustomerContext } from "./context";
import { getAppV2Account } from "./services/app-v2";

const run = process.env.RUN_DB_TESTS === "1";
const NOW = new Date("2026-12-14T19:00:00Z");

async function customer() {
  const email = `account.${randomInt(1e9)}@example.com`;
  const [c] = await getDb().insert(s.customers).values({ email, firstName: "Sam", lastName: "Rivera" }).returning();
  const ctx: CustomerContext = { kind: "customer", customerId: c!.id, email, needsOnboarding: false };
  return ctx;
}

async function pet(ctx: CustomerContext, name: string, species: "dog" | "cat" = "dog") {
  const [p] = await getDb().insert(s.pets).values({ customerId: ctx.customerId, name, species, breed: "Beagle" }).returning();
  return p!;
}

async function membership(ctx: CustomerContext, petId: string, o: { plan?: "complete" | "essentials"; status?: "active" | "cancelled"; renewsAt: Date }) {
  const start = new Date(o.renewsAt.getTime() - 365 * 86_400_000);
  const order = `acct-${randomInt(1e12)}`;
  await getDb()
    .insert(s.memberships)
    .values({
      customerId: ctx.customerId,
      petId,
      plan: o.plan ?? "complete",
      species: "dog",
      status: o.status ?? "active",
      startedAt: start,
      currentPeriodStart: start,
      renewsAt: o.renewsAt,
      shopifyOrderId: order,
      lastShopifyOrderId: order,
    });
}

describe.skipIf(!run)("v2 account", () => {
  it("shows the owner and each pet with its current membership", async () => {
    const ctx = await customer();
    const kaia = await pet(ctx, "Kaia");
    const miso = await pet(ctx, "Miso", "cat");
    const old = await pet(ctx, "Biscuit");
    await membership(ctx, kaia.id, { plan: "essentials", renewsAt: new Date("2027-06-01T00:00:00Z") });
    await membership(ctx, miso.id, { status: "cancelled", renewsAt: new Date("2027-03-01T00:00:00Z") });
    // Lapsed: the renewal was missed longer ago than the grace period, though not yet marked ended.
    await membership(ctx, old.id, { renewsAt: new Date("2026-10-01T00:00:00Z") });

    const account = await getAppV2Account(ctx, NOW);
    expect(account.owner).toEqual({ firstName: "Sam", lastName: "Rivera", email: ctx.email });
    expect(account.pets.map((p) => [p.name, p.membership?.plan ?? null])).toEqual([
      ["Kaia", "essentials"],
      ["Miso", null],
      ["Biscuit", null],
    ]);
    expect(account.pets[0]!.membership?.renewsAt).toBe("2027-06-01T00:00:00.000Z");
    expect(account.pets[0]!.details).toContain("Beagle");
  });

  it("never shows another customer's pets", async () => {
    const mine = await customer();
    const theirs = await customer();
    const p = await pet(theirs, "Rex");
    await membership(theirs, p.id, { renewsAt: new Date("2027-06-01T00:00:00Z") });
    expect((await getAppV2Account(mine, NOW)).pets).toEqual([]);
  });
});
