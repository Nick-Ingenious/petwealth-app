/**
 * Google Ads API (REST): daily spend per campaign via GAQL searchStream.
 *
 * Needs an OAuth client and a refresh token for a user who can see the
 * accounts, and the account ids. API access belongs to the Google Cloud
 * project that owns the OAuth client: it needs Explorer access or higher to
 * read live accounts (Test access only reads test accounts). When the accounts
 * sit under a manager (MCC) account, its id goes in `loginCustomerId`.
 *
 * Google stopped issuing developer tokens on 9 Sept 2026 and now ignores the
 * header, so `developerToken` is optional and only sent when set.
 */
import { AdsApiError, errorMessage, toCents, toInt, type AdSpendRow, type AdSpendSource } from "./types";

/** Google ships major versions quarterly and sunsets each a year later. */
export const GOOGLE_ADS_API_VERSION = "v26";

export interface GoogleAdsConfig {
  /** Legacy and ignored by Google since Sept 2026; sent only when set. */
  developerToken?: string | null;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  /** Ad account ids, with or without dashes. */
  customerIds: string[];
  loginCustomerId?: string | null;
  apiVersion?: string;
  fetchImpl?: typeof fetch;
}

const digits = (id: string) => id.replace(/\D/g, "");
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

export const googleCampaignQuery = (from: string, to: string) => {
  if (!isDate(from) || !isDate(to)) throw new Error(`Dates must be YYYY-MM-DD, got ${from} and ${to}`);
  return [
    "SELECT segments.date, campaign.id, campaign.name, customer.currency_code,",
    "metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value",
    "FROM campaign",
    `WHERE segments.date BETWEEN '${from}' AND '${to}' AND metrics.impressions > 0`,
  ].join(" ");
};

interface GoogleRow {
  segments?: { date?: string };
  campaign?: { id?: string; name?: string };
  customer?: { currencyCode?: string };
  metrics?: { costMicros?: string; impressions?: string; clicks?: string; conversions?: number; conversionsValue?: number };
}

/** searchStream batches to rows. Exported for tests. */
export function parseGoogleStream(accountId: string, batches: { results?: GoogleRow[] }[]): AdSpendRow[] {
  return batches.flatMap((b) =>
    (b.results ?? []).map((r) => ({
      platform: "google" as const,
      accountId,
      campaignId: String(r.campaign?.id ?? "unknown"),
      campaignName: r.campaign?.name ?? "Unnamed campaign",
      date: r.segments?.date ?? "",
      // Micros are millionths of the currency unit; cents are hundredths.
      spendCents: Math.round(Number(r.metrics?.costMicros ?? 0) / 10_000),
      impressions: toInt(r.metrics?.impressions),
      clicks: toInt(r.metrics?.clicks),
      conversions: Number(r.metrics?.conversions ?? 0),
      conversionValueCents: toCents(r.metrics?.conversionsValue),
      currency: r.customer?.currencyCode ?? "USD",
    })),
  );
}

export function googleAdsSource(cfg: GoogleAdsConfig): AdSpendSource {
  const f = cfg.fetchImpl ?? fetch;
  const version = cfg.apiVersion ?? GOOGLE_ADS_API_VERSION;

  async function accessToken(): Promise<string> {
    const res = await f("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        refresh_token: cfg.refreshToken,
        grant_type: "refresh_token",
      }),
    });
    if (!res.ok) throw new AdsApiError("google", res.status, `OAuth refresh failed: ${await errorMessage(res)}`);
    const j = (await res.json()) as { access_token?: string };
    if (!j.access_token) throw new AdsApiError("google", 500, "OAuth refresh returned no access token");
    return j.access_token;
  }

  return {
    platform: "google",
    async fetchDaily(from, to) {
      const token = await accessToken();
      const query = googleCampaignQuery(from, to);
      const rows: AdSpendRow[] = [];
      for (const raw of cfg.customerIds) {
        const id = digits(raw);
        const headers: Record<string, string> = {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        };
        if (cfg.developerToken) headers["developer-token"] = cfg.developerToken;
        if (cfg.loginCustomerId) headers["login-customer-id"] = digits(cfg.loginCustomerId);
        const res = await f(`https://googleads.googleapis.com/${version}/customers/${id}/googleAds:searchStream`, {
          method: "POST",
          headers,
          body: JSON.stringify({ query }),
        });
        if (!res.ok) throw new AdsApiError("google", res.status, `account ${id}: ${await errorMessage(res)}`);
        rows.push(...parseGoogleStream(id, (await res.json()) as { results?: GoogleRow[] }[]));
      }
      return rows;
    },
  };
}
