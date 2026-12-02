/**
 * Meta Marketing API: daily spend per campaign from the ad account insights
 * edge. Needs a system user token (Business Manager) with ads_read on each
 * ad account. The token is sent in a header, never in the URL.
 */
import { AdsApiError, errorMessage, toCents, toInt, type AdSpendRow, type AdSpendSource } from "./types";

/** Bump when Meta retires this version. */
export const META_API_VERSION = "v26.0";

export interface MetaAdsConfig {
  accessToken: string;
  /** Ad account ids, with or without the act_ prefix. */
  adAccountIds: string[];
  apiVersion?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Purchase action types, most inclusive first. Meta reports the same purchase
 * under several of these, so only the first one present is counted.
 */
const PURCHASE_ACTIONS = ["omni_purchase", "purchase", "offsite_conversion.fb_pixel_purchase"];

interface MetaAction {
  action_type: string;
  value: string;
}
interface MetaInsight {
  campaign_id?: string;
  campaign_name?: string;
  date_start?: string;
  spend?: string;
  impressions?: string;
  clicks?: string;
  account_currency?: string;
  actions?: MetaAction[];
  action_values?: MetaAction[];
}

const firstPurchase = (list: MetaAction[] | undefined) => {
  for (const t of PURCHASE_ACTIONS) {
    const hit = list?.find((a) => a.action_type === t);
    if (hit) return Number(hit.value) || 0;
  }
  return 0;
};

/** Insight rows to spend rows. Exported for tests. */
export function parseMetaInsights(accountId: string, data: MetaInsight[]): AdSpendRow[] {
  return data.map((r) => ({
    platform: "meta" as const,
    accountId,
    campaignId: r.campaign_id ?? "unknown",
    campaignName: r.campaign_name ?? "Unnamed campaign",
    date: r.date_start ?? "",
    spendCents: toCents(r.spend),
    impressions: toInt(r.impressions),
    clicks: toInt(r.clicks),
    conversions: firstPurchase(r.actions),
    conversionValueCents: toCents(firstPurchase(r.action_values)),
    currency: r.account_currency ?? "USD",
  }));
}

export function metaAdsSource(cfg: MetaAdsConfig): AdSpendSource {
  const f = cfg.fetchImpl ?? fetch;
  const version = cfg.apiVersion ?? META_API_VERSION;
  return {
    platform: "meta",
    async fetchDaily(from, to) {
      const rows: AdSpendRow[] = [];
      for (const raw of cfg.adAccountIds) {
        const id = raw.replace(/^act_/, "").trim();
        const params = new URLSearchParams({
          level: "campaign",
          time_increment: "1",
          time_range: JSON.stringify({ since: from, until: to }),
          fields: "campaign_id,campaign_name,spend,impressions,clicks,actions,action_values,account_currency",
          limit: "500",
        });
        let url: string | null = `https://graph.facebook.com/${version}/act_${id}/insights?${params}`;
        let pages = 0;
        while (url && pages++ < 50) {
          const res: Response = await f(url, { headers: { authorization: `Bearer ${cfg.accessToken}` } });
          if (!res.ok) throw new AdsApiError("meta", res.status, `account ${id}: ${await errorMessage(res)}`);
          const j = (await res.json()) as { data?: MetaInsight[]; paging?: { next?: string } };
          rows.push(...parseMetaInsights(id, j.data ?? []));
          url = j.paging?.next ?? null;
        }
      }
      return rows;
    },
  };
}
