/**
 * Ad spend sync and the acquisition report against a real database. Run with:
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Uses a far-future month and random campaign ids so it can run repeatedly.
 */
import { randomInt, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { and, eq, getDb, gte, schema as s } from "@petwealth/db";
import { ALL_PERMISSIONS } from "@petwealth/domain";
import type { AdSpendRow, AdSpendSource } from "@petwealth/integrations/ads";
import type { StaffContext } from "./context";
import { getAcquisitionReport, syncAdSpend } from "./services/ad-spend";

const run = process.env.RUN_DB_TESTS === "1";
const admin: StaffContext = { kind: "staff", staffId: randomUUID(), email: "admin@petwealth.com", name: null, role: "super_admin", permissions: new Set(ALL_PERMISSIONS), via: "admin_ui" };
const support: StaffContext = { ...admin, role: "customer_support", permissions: new Set(["dashboard.view"]) };

// Noon Eastern on 15 June 2031: far from any seeded data.
const NOW = new Date("2031-06-15T16:00:00Z");
const tag = `t${randomInt(1e9)}`;

const row = (platform: "google" | "meta", date: string, campaignId: string, spendCents: number, conversions = 0): AdSpendRow => ({
  platform,
  accountId: `acct-${tag}`,
  campaignId: `${campaignId}-${tag}`,
  campaignName: campaignId,
  date,
  spendCents,
  impressions: 100,
  clicks: 10,
  conversions,
  conversionValueCents: 0,
  currency: "USD",
});
const source = (platform: "google" | "meta", rows: AdSpendRow[] | Error): AdSpendSource => ({
  platform,
  fetchDaily: async () => {
    if (rows instanceof Error) throw rows;
    return rows;
  },
});

describe.skipIf(!run)("ad spend (db)", () => {
  afterAll(async () => {
    const db = getDb();
    await db.delete(s.adSpendDaily).where(gte(s.adSpendDaily.date, "2031-01-01"));
    await db.$client.end();
  });

  it("replaces re-pulled days, so a campaign revised away disappears", async () => {
    await syncAdSpend({ now: NOW, days: 2, sources: [source("google", [row("google", "2031-06-14", "a", 1000), row("google", "2031-06-15", "b", 500)])] });
    const r = await syncAdSpend({ now: NOW, days: 2, sources: [source("google", [row("google", "2031-06-15", "b", 700)])] });
    expect(r).toMatchObject({ from: "2031-06-14", to: "2031-06-15", platforms: [{ platform: "google", rows: 1, spendCents: 700 }] });
    const rows = await getDb()
      .select()
      .from(s.adSpendDaily)
      .where(and(eq(s.adSpendDaily.platform, "google"), gte(s.adSpendDaily.date, "2031-06-14")));
    expect(rows.map((x) => [x.date, x.spendCents])).toEqual([["2031-06-15", 700]]);
  });

  it("records a failing platform without blocking the other", async () => {
    const r = await syncAdSpend({
      now: NOW,
      days: 1,
      sources: [source("meta", new Error("Meta API 190: token expired")), source("google", [row("google", "2031-06-15", "b", 800)])],
    });
    expect(r.platforms.map((p) => [p.platform, p.error ?? "ok"])).toEqual([
      ["meta", "Meta API 190: token expired"],
      ["google", "ok"],
    ]);
    const state = await getDb().query.adSyncState.findFirst({ where: eq(s.adSyncState.platform, "meta") });
    expect(state?.lastError).toContain("token expired");
  });

  it("reports spend, blended CAC and platform claims for the month", async () => {
    await syncAdSpend({ now: NOW, days: 15, sources: [source("meta", [row("meta", "2031-06-03", "m", 30_000, 6)])] });
    const r = await getAcquisitionReport(admin, { month: "2031-06" }, NOW);
    expect(r.kpis.spendCents.value).toBe(30_800);
    const meta = r.channels.find((c) => c.platform === "meta")!;
    expect(meta).toMatchObject({ spendCents: 30_000, platformConversions: 6, platformCpaCents: 5000 });
    // No orders in 2031, so no customers and no CAC rather than a divide by zero.
    expect(r.kpis.newCustomers.value).toBe(0);
    expect(r.kpis.blendedCacCents.value).toBeNull();
    expect(r.days).toHaveLength(15);
    expect(r.days.at(-1)).toMatchObject({ date: "2031-06-15", isToday: true, spendCents: 800 });
  });

  it("needs the acquisition permission", async () => {
    await expect(getAcquisitionReport(support, {}, NOW)).rejects.toThrow();
  });
});
