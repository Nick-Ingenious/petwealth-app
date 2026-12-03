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
import type { AdAccountOption } from "@petwealth/domain";
import { AdsApiError, errorMessage, toCents, toInt, type AdSpendRow, type AdSpendSource } from "./types";

/** Google ships major versions quarterly and sunsets each a year later. */
export const GOOGLE_ADS_API_VERSION = "v26";

export interface GoogleAdsConfig {
  /** Legacy and ignored by Google since Sept 2026; sent only when set. */
  developerToken?: string | null;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  /**
   * Ad account ids, with or without dashes. An entry can carry its own
   * manager id, which wins over `loginCustomerId` (accounts picked in the
   * admin can sit under different managers).
   */
  customerIds: (string | { id: string; loginCustomerId?: string | null })[];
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

const TOKEN_URL = "https://oauth2.googleapis.com/token";

/** A short-lived access token from a refresh token. */
export async function googleAccessToken(
  cfg: { clientId: string; clientSecret: string; refreshToken: string },
  f: typeof fetch = fetch,
): Promise<string> {
  const res = await f(TOKEN_URL, {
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

export function googleAdsSource(cfg: GoogleAdsConfig): AdSpendSource {
  const f = cfg.fetchImpl ?? fetch;
  const version = cfg.apiVersion ?? GOOGLE_ADS_API_VERSION;

  return {
    platform: "google",
    async fetchDaily(from, to) {
      const token = await googleAccessToken(cfg, f);
      const query = googleCampaignQuery(from, to);
      const rows: AdSpendRow[] = [];
      for (const entry of cfg.customerIds) {
        const id = digits(typeof entry === "string" ? entry : entry.id);
        const login = (typeof entry === "string" ? null : entry.loginCustomerId) ?? cfg.loginCustomerId;
        const headers = adsHeaders(token, cfg.developerToken, login);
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

function adsHeaders(token: string, developerToken?: string | null, loginCustomerId?: string | null) {
  const headers: Record<string, string> = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  if (developerToken) headers["developer-token"] = developerToken;
  if (loginCustomerId) headers["login-customer-id"] = digits(loginCustomerId);
  return headers;
}

// ── "Connect Google Ads": OAuth sign-in from the admin ─────────────────

export const GOOGLE_ADS_SCOPES = ["https://www.googleapis.com/auth/adwords", "openid", "email"];

/** Google's consent screen. `prompt=consent` makes Google return a refresh token every time. */
export function googleAuthUrl(opts: { clientId: string; redirectUri: string; state: string }): string {
  const q = new URLSearchParams({
    client_id: opts.clientId,
    redirect_uri: opts.redirectUri,
    response_type: "code",
    scope: GOOGLE_ADS_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state: opts.state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

/** The email claim from an id_token. The token comes straight from Google over TLS, so it is not re-verified. */
export function emailFromIdToken(idToken: string | undefined): string | null {
  const payload = idToken?.split(".")[1];
  if (!payload) return null;
  try {
    const json = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { email?: string };
    return json.email ?? null;
  } catch {
    return null;
  }
}

/** Trade the code from the consent screen for a refresh token. */
export async function exchangeGoogleCode(
  opts: { clientId: string; clientSecret: string; redirectUri: string; code: string },
  f: typeof fetch = fetch,
): Promise<{ refreshToken: string; accessToken: string; email: string | null }> {
  const res = await f(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: opts.clientId,
      client_secret: opts.clientSecret,
      redirect_uri: opts.redirectUri,
      code: opts.code,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new AdsApiError("google", res.status, `Sign-in failed: ${await errorMessage(res)}`);
  const j = (await res.json()) as { refresh_token?: string; access_token?: string; id_token?: string; scope?: string };
  if (!j.access_token) throw new AdsApiError("google", 500, "Sign-in returned no access token");
  if (!j.refresh_token) throw new AdsApiError("google", 400, "Google returned no refresh token. Try connecting again.");
  if (j.scope && !j.scope.includes("auth/adwords")) {
    throw new AdsApiError("google", 403, "Google Ads access was not granted. Tick the Google Ads box on the consent screen.");
  }
  return { refreshToken: j.refresh_token, accessToken: j.access_token, email: emailFromIdToken(j.id_token) };
}

/** Revoke a refresh token when disconnecting. Best effort: a token Google already dropped is fine. */
export async function revokeGoogleToken(token: string, f: typeof fetch = fetch): Promise<void> {
  await f("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
  }).catch(() => undefined);
}

interface CustomerClientRow {
  customerClient?: { id?: string; descriptiveName?: string; manager?: boolean; level?: string | number; status?: string };
}

/**
 * Every ad account a sign-in can read: the accounts it was invited to, plus
 * the accounts under any manager (MCC) account it can see. Manager accounts
 * themselves are left out because they have no spend of their own.
 */
export async function listGoogleAdsAccounts(
  opts: { accessToken: string; developerToken?: string | null; apiVersion?: string },
  f: typeof fetch = fetch,
): Promise<AdAccountOption[]> {
  const version = opts.apiVersion ?? GOOGLE_ADS_API_VERSION;
  const base = `https://googleads.googleapis.com/${version}`;
  const res = await f(`${base}/customers:listAccessibleCustomers`, { headers: adsHeaders(opts.accessToken, opts.developerToken) });
  if (!res.ok) throw new AdsApiError("google", res.status, `listing accounts: ${await errorMessage(res)}`);
  const { resourceNames = [] } = (await res.json()) as { resourceNames?: string[] };

  const out = new Map<string, AdAccountOption>();
  const query =
    "SELECT customer_client.id, customer_client.descriptive_name, customer_client.manager, customer_client.level, customer_client.status FROM customer_client WHERE customer_client.level <= 1";
  for (const rn of resourceNames) {
    const rootId = digits(rn);
    const r = await f(`${base}/customers/${rootId}/googleAds:searchStream`, {
      method: "POST",
      headers: adsHeaders(opts.accessToken, opts.developerToken, rootId),
      body: JSON.stringify({ query }),
    });
    // Cancelled or suspended accounts still show up in listAccessibleCustomers but refuse queries.
    if (!r.ok) continue;
    const batches = (await r.json()) as { results?: CustomerClientRow[] }[];
    for (const row of batches.flatMap((b) => b.results ?? [])) {
      const c = row.customerClient;
      const id = c?.id ? digits(String(c.id)) : "";
      if (!id || c?.manager || (c?.status && c.status !== "ENABLED")) continue;
      const viaManager = id !== rootId;
      // Prefer direct access over going through a manager.
      if (out.has(id) && !viaManager) out.delete(id);
      if (!out.has(id)) out.set(id, { id, name: c?.descriptiveName || formatCustomerId(id), loginCustomerId: viaManager ? rootId : null });
    }
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** 1338959194 → 133-895-9194, the way Google Ads shows ids. */
export const formatCustomerId = (id: string) => {
  const d = digits(id);
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : d;
};
