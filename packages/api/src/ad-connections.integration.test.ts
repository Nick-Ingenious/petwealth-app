/**
 * The Google Ads connection saved by "Connect Google Ads", against a real
 * database. Run with: RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq, getDb, schema as s } from "@petwealth/db";
import { ALL_PERMISSIONS } from "@petwealth/domain";
import type { StaffContext } from "./context";
import { backfillAdSpend, disconnectGoogle, getAdConnections, loadAdSources, saveGoogleConnection, selectGoogleAccounts } from "./services/ad-connections";

const run = process.env.RUN_DB_TESTS === "1";
const env = {
  GOOGLE_ADS_CLIENT_ID: "cid",
  GOOGLE_ADS_CLIENT_SECRET: "secret",
  AD_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  META_ADS_ACCESS_TOKEN: "m",
  META_ADS_ACCOUNT_IDS: "act_1",
};
const accounts = [
  { id: "2222222222", name: "Petwealth", loginCustomerId: null },
  { id: "3333333333", name: "Petwealth CA", loginCustomerId: "1111111111" },
];

describe.skipIf(!run)("ad connections (db)", () => {
  let admin: StaffContext;
  let support: StaffContext;
  let saved: typeof s.adConnections.$inferSelect | undefined;
  const realFetch = globalThis.fetch;
  const savedKey = process.env.AD_TOKEN_ENCRYPTION_KEY;

  beforeAll(async () => {
    const db = getDb();
    [saved] = await db.select().from(s.adConnections).where(eq(s.adConnections.platform, "google"));
    await db.delete(s.adConnections).where(eq(s.adConnections.platform, "google"));
    const [staff] = await db.select({ id: s.staffUsers.id }).from(s.staffUsers).limit(1);
    admin = { kind: "staff", staffId: staff!.id, email: "admin@petwealth.com", name: null, role: "super_admin", permissions: new Set(ALL_PERMISSIONS), via: "admin_ui" };
    support = { ...admin, role: "customer_support", permissions: new Set(["acquisition.view"]) };
    process.env.AD_TOKEN_ENCRYPTION_KEY = env.AD_TOKEN_ENCRYPTION_KEY;
    globalThis.fetch = vi.fn(async () => new Response("{}")) as typeof fetch; // revoke calls
  });

  afterAll(async () => {
    globalThis.fetch = realFetch;
    process.env.AD_TOKEN_ENCRYPTION_KEY = savedKey;
    const db = getDb();
    await db.delete(s.adConnections).where(eq(s.adConnections.platform, "google"));
    if (saved) await db.insert(s.adConnections).values(saved);
    await db.$client.end();
  });

  it("needs acquisition.manage to connect", async () => {
    await expect(saveGoogleConnection(support, { refreshToken: "rt", email: null, accounts })).rejects.toThrow();
  });

  it("stores the token encrypted and leaves it out of what the page reads", async () => {
    const { selected } = await saveGoogleConnection(admin, { refreshToken: "1//secret-refresh", email: "ads@petwealth.com", accounts });
    expect(selected).toEqual([]); // two accounts: the user picks
    const [row] = await getDb().select().from(s.adConnections).where(eq(s.adConnections.platform, "google"));
    expect(row!.refreshTokenEnc).not.toContain("secret-refresh");
    const view = await getAdConnections(support, env);
    expect(JSON.stringify(view)).not.toContain("secret-refresh");
    expect(view.google.missing).toEqual([]);
    expect(view.google.connection?.accountEmail).toBe("ads@petwealth.com");
  });

  it("doesn't sync Google until an account is picked", async () => {
    const out = await loadAdSources(env);
    expect(out.sources.map((x) => x.platform)).toEqual(["meta"]);
    expect(out.incomplete).toEqual([{ platform: "google", missing: ["an ad account picked on the Acquisition page"] }]);
  });

  it("only accepts accounts the sign-in can reach, then syncs them", async () => {
    await expect(selectGoogleAccounts(admin, { accountIds: ["5555555555"] })).rejects.toThrow(/Not reachable/);
    await selectGoogleAccounts(admin, { accountIds: ["3333333333"] });
    const out = await loadAdSources(env);
    expect(out.sources.map((x) => x.platform)).toEqual(["google", "meta"]);
    expect(out.incomplete).toEqual([]);
  });

  it("keeps the picked accounts on reconnect", async () => {
    const { selected } = await saveGoogleConnection(admin, { refreshToken: "1//new", email: "ads@petwealth.com", accounts });
    expect(selected.map((a) => a.id)).toEqual(["3333333333"]);
  });

  it("backfill needs acquisition.manage and a connected platform", async () => {
    await expect(backfillAdSpend(support, { env })).rejects.toThrow();
    await expect(backfillAdSpend(admin, { env: {} })).rejects.toThrow(/No ad platform is connected/);
  });

  it("treats client id and secret alone as ready to connect, not half set up", async () => {
    await disconnectGoogle(admin);
    const out = await loadAdSources(env);
    expect(out.sources.map((x) => x.platform)).toEqual(["meta"]);
    expect(out.incomplete).toEqual([]);
  });
});
