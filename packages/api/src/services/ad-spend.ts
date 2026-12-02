/**
 * Ad spend sync (Google Ads, Meta) and the acquisition report: blended CAC,
 * paid CAC per channel, MER and the platforms' own claims beside our numbers.
 *
 * A "new customer" is a customer whose first order (any source but
 * wholesale, not cancelled or refunded) is a Shopify order placed in the
 * period. That is the person ad spend is meant to buy.
 */
import {
  ACQUISITION_CHANNEL_LABEL,
  AD_PLATFORMS,
  AD_PLATFORM_LABEL,
  PLATFORM_CHANNEL,
  costPer,
  type AcquisitionChannel,
  type AdPlatform,
} from "@petwealth/domain";
import { and, eq, getDb, gte, lte, schema as s, sql } from "@petwealth/db";
import type { AdSpendRow, AdSpendSource } from "@petwealth/integrations/ads";
import { z } from "zod";
import { requirePermission, type StaffContext } from "../context";
import { easternMidnight, easternWallClock, pctChange, recentMonths, resolvePeriod } from "./report-periods";

const DAY = 86_400_000;

/** The Eastern calendar date of an instant, as YYYY-MM-DD. */
export const easternDate = (d: Date) => easternWallClock(d).toISOString().slice(0, 10);

/** YYYY-MM-DD `n` days before `date`. */
export const daysBefore = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) - n * DAY).toISOString().slice(0, 10);

/** Dates from `from` to `to` inclusive. */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

// ── Sync ───────────────────────────────────────────────────────────────

export interface AdSyncResult {
  from: string;
  to: string;
  platforms: { platform: AdPlatform; rows: number; spendCents: number; nonUsdRows: number; error?: string }[];
}

/**
 * Pull the last `days` days (ending today, Eastern) from each source and
 * replace that platform's rows for those days. Replacing rather than
 * upserting drops campaigns a platform has since revised to nothing.
 * One platform failing never blocks the other.
 */
export async function syncAdSpend(opts: { sources: AdSpendSource[]; days?: number; now?: Date }): Promise<AdSyncResult> {
  const now = opts.now ?? new Date();
  const days = Math.min(Math.max(Math.round(opts.days ?? 2), 1), 90);
  const to = easternDate(now);
  const from = daysBefore(to, days - 1);
  const db = getDb();
  const result: AdSyncResult = { from, to, platforms: [] };

  for (const source of opts.sources) {
    const { platform } = source;
    await db
      .insert(s.adSyncState)
      .values({ platform, lastAttemptAt: now })
      .onConflictDoUpdate({ target: s.adSyncState.platform, set: { lastAttemptAt: now } });
    try {
      const rows = (await source.fetchDaily(from, to)).filter((r) => r.platform === platform && r.date >= from && r.date <= to);
      await replaceDays(platform, from, to, rows);
      await db
        .update(s.adSyncState)
        .set({ lastSuccessAt: new Date(), lastError: null, rows: rows.length })
        .where(eq(s.adSyncState.platform, platform));
      result.platforms.push({
        platform,
        rows: rows.length,
        spendCents: rows.reduce((a, r) => a + r.spendCents, 0),
        nonUsdRows: rows.filter((r) => r.currency !== "USD").length,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await db.update(s.adSyncState).set({ lastError: message.slice(0, 500) }).where(eq(s.adSyncState.platform, platform));
      result.platforms.push({ platform, rows: 0, spendCents: 0, nonUsdRows: 0, error: message });
    }
  }
  return result;
}

async function replaceDays(platform: AdPlatform, from: string, to: string, rows: AdSpendRow[]) {
  // The same campaign and day can come back twice (e.g. one account listed twice); keep the last.
  const unique = new Map(rows.map((r) => [`${r.accountId}|${r.campaignId}|${r.date}`, r]));
  const values = [...unique.values()].map((r) => ({
    platform,
    accountId: r.accountId,
    campaignId: r.campaignId,
    campaignName: r.campaignName.slice(0, 300),
    date: r.date,
    spendCents: r.spendCents,
    impressions: r.impressions,
    clicks: r.clicks,
    platformConversions: r.conversions,
    platformConversionValueCents: r.conversionValueCents,
    currency: r.currency,
  }));
  await getDb().transaction(async (tx) => {
    await tx.delete(s.adSpendDaily).where(and(eq(s.adSpendDaily.platform, platform), gte(s.adSpendDaily.date, from), lte(s.adSpendDaily.date, to)));
    for (let i = 0; i < values.length; i += 500) await tx.insert(s.adSpendDaily).values(values.slice(i, i + 500));
  });
}

// ── Report ─────────────────────────────────────────────────────────────

export const acquisitionReportSchema = z.object({
  month: z.string().optional().catch(undefined),
});

/** First orders (new customers) placed in [a, b). */
const firstOrdersCte = (a: Date, b: Date) => sql`
  with firsts as (
    select distinct on (o.customer_id) o.customer_id, o.placed_at, o.source, o.total_cents, o.acquisition_channel
    from ${s.orders} o
    where o.source <> 'wholesale' and o.status not in ('cancelled', 'refunded')
    order by o.customer_id, o.placed_at, o.number
  ),
  new_customers as (
    select * from firsts
    where source = 'shopify' and placed_at >= ${a.toISOString()}::timestamptz and placed_at < ${b.toISOString()}::timestamptz
  )`;

export async function getAcquisitionReport(ctx: StaffContext, input: unknown, now = new Date()) {
  requirePermission(ctx, "acquisition.view");
  const { month } = acquisitionReportSchema.parse(input ?? {});
  const p = resolvePeriod(month, now);
  const db = getDb();

  const fromDate = easternDate(p.from);
  const toDate = easternDate(new Date(p.to.getTime() - 1));
  const prevFromDate = easternDate(p.prevFrom);
  const prevToDate = easternDate(new Date(Math.max(p.prevFrom.getTime(), p.prevTo.getTime() - 1)));
  const today = easternDate(now);
  const w = easternWallClock(now);
  const todayStart = easternMidnight(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate());

  const spendByPlatform = (a: string, b: string) =>
    db
      .select({
        platform: s.adSpendDaily.platform,
        spend: sql<number>`coalesce(sum(${s.adSpendDaily.spendCents}), 0)::int`,
        clicks: sql<number>`coalesce(sum(${s.adSpendDaily.clicks}), 0)::int`,
        impressions: sql<number>`coalesce(sum(${s.adSpendDaily.impressions}), 0)::float8`,
        conversions: sql<number>`coalesce(sum(${s.adSpendDaily.platformConversions}), 0)::float8`,
        conversionValue: sql<number>`coalesce(sum(${s.adSpendDaily.platformConversionValueCents}), 0)::float8`,
      })
      .from(s.adSpendDaily)
      .where(and(gte(s.adSpendDaily.date, a), lte(s.adSpendDaily.date, b)))
      .groupBy(s.adSpendDaily.platform);

  const newCustomerTotals = (a: Date, b: Date) =>
    db.execute<{ n: number; revenue: number }>(sql`${firstOrdersCte(a, b)}
      select count(*)::int as n, coalesce(sum(total_cents), 0)::float8 as revenue from new_customers`);

  const [spendNow, spendPrev, ncNow, ncPrev, ncToday, mixRows, dailyNc, dailySpend, campaigns, revenueRows, syncRows, spendToday] = await Promise.all([
    spendByPlatform(fromDate, toDate),
    spendByPlatform(prevFromDate, prevToDate),
    newCustomerTotals(p.from, p.to),
    newCustomerTotals(p.prevFrom, p.prevTo),
    newCustomerTotals(todayStart, now),
    db.execute<{ channel: AcquisitionChannel | null; n: number }>(sql`${firstOrdersCte(p.from, p.to)}
      select acquisition_channel as channel, count(*)::int as n from new_customers group by 1`),
    db.execute<{ d: string; n: number }>(sql`${firstOrdersCte(p.from, p.to)}
      select to_char(placed_at at time zone 'America/New_York', 'YYYY-MM-DD') as d, count(*)::int as n from new_customers group by 1`),
    db
      .select({ d: s.adSpendDaily.date, spend: sql<number>`sum(${s.adSpendDaily.spendCents})::int` })
      .from(s.adSpendDaily)
      .where(and(gte(s.adSpendDaily.date, fromDate), lte(s.adSpendDaily.date, toDate)))
      .groupBy(s.adSpendDaily.date),
    db
      .select({
        platform: s.adSpendDaily.platform,
        campaignId: s.adSpendDaily.campaignId,
        name: sql<string>`max(${s.adSpendDaily.campaignName})`,
        spend: sql<number>`sum(${s.adSpendDaily.spendCents})::int`,
        clicks: sql<number>`sum(${s.adSpendDaily.clicks})::int`,
        conversions: sql<number>`sum(${s.adSpendDaily.platformConversions})::float8`,
        conversionValue: sql<number>`sum(${s.adSpendDaily.platformConversionValueCents})::float8`,
      })
      .from(s.adSpendDaily)
      .where(and(gte(s.adSpendDaily.date, fromDate), lte(s.adSpendDaily.date, toDate)))
      .groupBy(s.adSpendDaily.platform, s.adSpendDaily.campaignId)
      .orderBy(sql`sum(${s.adSpendDaily.spendCents}) desc`)
      .limit(15),
    db.execute<{ revenue: number }>(sql`
      select coalesce(sum(total_cents), 0)::float8 as revenue from ${s.orders}
      where source = 'shopify' and status not in ('cancelled', 'refunded')
        and placed_at >= ${p.from.toISOString()}::timestamptz and placed_at < ${p.to.toISOString()}::timestamptz`),
    db.select().from(s.adSyncState),
    db
      .select({ spend: sql<number>`coalesce(sum(${s.adSpendDaily.spendCents}), 0)::int` })
      .from(s.adSpendDaily)
      .where(eq(s.adSpendDaily.date, today)),
  ]);

  const totalSpend = spendNow.reduce((a, r) => a + Number(r.spend), 0);
  const prevSpend = spendPrev.reduce((a, r) => a + Number(r.spend), 0);
  const newCustomers = Number(ncNow[0]?.n ?? 0);
  const prevNewCustomers = Number(ncPrev[0]?.n ?? 0);
  const firstOrderRevenue = Number(ncNow[0]?.revenue ?? 0);
  const revenue = Number(revenueRows[0]?.revenue ?? 0);
  const blended = costPer(totalSpend, newCustomers);
  const prevBlended = costPer(prevSpend, prevNewCustomers);
  const mix = new Map<AcquisitionChannel, number>();
  for (const r of mixRows) mix.set(r.channel ?? "unknown", (mix.get(r.channel ?? "unknown") ?? 0) + Number(r.n));
  const recorded = newCustomers - (mix.get("unknown") ?? 0);
  const todaySpend = Number(spendToday[0]?.spend ?? 0);
  const todayNew = Number(ncToday[0]?.n ?? 0);

  const channels = AD_PLATFORMS.map((platform) => {
    const row = spendNow.find((r) => r.platform === platform);
    const spend = Number(row?.spend ?? 0);
    const attributed = mix.get(PLATFORM_CHANNEL[platform]) ?? 0;
    const conversions = Number(row?.conversions ?? 0);
    return {
      platform,
      label: AD_PLATFORM_LABEL[platform],
      spendCents: spend,
      clicks: Number(row?.clicks ?? 0),
      impressions: Number(row?.impressions ?? 0),
      attributedCustomers: attributed,
      cacCents: costPer(spend, attributed),
      platformConversions: Math.round(conversions * 10) / 10,
      platformCpaCents: conversions > 0 ? Math.round(spend / conversions) : null,
      platformValueCents: Math.round(Number(row?.conversionValue ?? 0)),
    };
  });

  const spendByDay = new Map(dailySpend.map((r) => [r.d, Number(r.spend)]));
  const ncByDay = new Map(dailyNc.map((r) => [r.d, Number(r.n)]));
  const days = datesBetween(fromDate, toDate).map((d) => ({
    date: d,
    day: Number(d.slice(8)),
    spendCents: spendByDay.get(d) ?? 0,
    newCustomers: ncByDay.get(d) ?? 0,
    isToday: d === today,
  }));

  const sync = AD_PLATFORMS.map((platform) => {
    const st = syncRows.find((r) => r.platform === platform);
    return {
      platform,
      label: AD_PLATFORM_LABEL[platform],
      lastSuccessAt: st?.lastSuccessAt?.toISOString() ?? null,
      lastAttemptAt: st?.lastAttemptAt?.toISOString() ?? null,
      lastError: st?.lastError ?? null,
    };
  });

  return {
    period: p,
    months: recentMonths(now),
    kpis: {
      spendCents: { value: totalSpend, changePct: pctChange(totalSpend, prevSpend) },
      newCustomers: { value: newCustomers, changePct: pctChange(newCustomers, prevNewCustomers) },
      blendedCacCents: {
        value: blended,
        prev: prevBlended,
        changePct: blended != null && prevBlended != null ? pctChange(blended, prevBlended) : null,
      },
      /** Shopify revenue per ad dollar. */
      mer: totalSpend > 0 ? Math.round((revenue / totalSpend) * 100) / 100 : null,
      revenueCents: Math.round(revenue),
      firstOrderAovCents: newCustomers ? Math.round(firstOrderRevenue / newCustomers) : null,
    },
    /** Only meaningful while the current month is showing. */
    today: { spendCents: todaySpend, newCustomers: todayNew, cacCents: costPer(todaySpend, todayNew) },
    channels,
    mix: [...mix.entries()]
      .map(([channel, n]) => ({ channel, label: ACQUISITION_CHANNEL_LABEL[channel], n, sharePct: newCustomers ? Math.round((n / newCustomers) * 100) : 0 }))
      .sort((a, b) => (a.channel === "unknown" ? 1 : b.channel === "unknown" ? -1 : b.n - a.n)),
    attribution: { recorded, coveragePct: newCustomers ? Math.round((recorded / newCustomers) * 100) : null },
    days,
    campaigns: campaigns.map((c) => ({
      platform: c.platform,
      platformLabel: AD_PLATFORM_LABEL[c.platform],
      campaignId: c.campaignId,
      name: c.name,
      spendCents: Number(c.spend),
      clicks: Number(c.clicks),
      platformConversions: Math.round(Number(c.conversions) * 10) / 10,
      platformCpaCents: Number(c.conversions) > 0 ? Math.round(Number(c.spend) / Number(c.conversions)) : null,
      platformValueCents: Math.round(Number(c.conversionValue)),
    })),
    sync,
    connected: syncRows.some((r) => r.lastSuccessAt),
    generatedAt: now.toISOString(),
  };
}

export type AcquisitionReport = Awaited<ReturnType<typeof getAcquisitionReport>>;
