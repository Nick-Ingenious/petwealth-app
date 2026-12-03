/**
 * Where a customer came from, read from the landing page and referrer Shopify
 * records on the order. Pure, so it can be unit tested and reused by the
 * order intake and the acquisition report.
 */

export const AD_PLATFORMS = ["google", "meta"] as const;
export type AdPlatform = (typeof AD_PLATFORMS)[number];

export const AD_PLATFORM_LABEL: Record<AdPlatform, string> = { google: "Google Ads", meta: "Meta Ads" };

export const ACQUISITION_CHANNELS = [
  "google_ads",
  "meta_ads",
  "other_paid",
  "email",
  "organic_search",
  "organic_social",
  "referral",
  "direct",
  "unknown",
] as const;
export type AcquisitionChannel = (typeof ACQUISITION_CHANNELS)[number];

export const ACQUISITION_CHANNEL_LABEL: Record<AcquisitionChannel, string> = {
  google_ads: "Google Ads",
  meta_ads: "Meta Ads",
  other_paid: "Other paid",
  email: "Email and SMS",
  organic_search: "Organic search",
  organic_social: "Organic social",
  referral: "Referral",
  direct: "Direct",
  unknown: "Not recorded",
};

/** The paid channel each ad platform's spend is matched against. */
export const PLATFORM_CHANNEL: Record<AdPlatform, AcquisitionChannel> = { google: "google_ads", meta: "meta_ads" };

/**
 * An ad account a connected sign-in can reach. `loginCustomerId` is the
 * manager (MCC) account it is reached through, or null for direct access.
 */
export interface AdAccountOption {
  id: string;
  name: string;
  loginCustomerId: string | null;
}

export interface OrderAttribution {
  landingSite: string | null;
  referringSite: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  gclid: string | null;
  fbclid: string | null;
  channel: AcquisitionChannel;
}

const PAID_MEDIUMS = new Set(["cpc", "ppc", "paid", "paidsearch", "paid_search", "paid-search", "paidsocial", "paid_social", "paid-social", "display", "cpm", "ads"]);
const GOOGLE_SOURCES = new Set(["google", "adwords", "googleads", "google_ads", "youtube"]);
const META_SOURCES = new Set(["facebook", "fb", "instagram", "ig", "meta", "an", "messenger"]);
const EMAIL_SOURCES = new Set(["klaviyo", "email", "newsletter", "sms", "attentive", "postscript"]);
const SEARCH_HOSTS = ["google.", "bing.com", "duckduckgo.com", "yahoo.", "ecosia.org", "search.brave.com"];
const SOCIAL_HOSTS = ["facebook.com", "instagram.com", "fb.com", "t.co", "twitter.com", "x.com", "tiktok.com", "pinterest.", "reddit.com", "linkedin.com", "youtube.com", "threads.net"];

const decode = (v: string) => {
  try {
    return decodeURIComponent(v.replace(/\+/g, " "));
  } catch {
    return v;
  }
};

/**
 * Query params from a landing page, which Shopify stores as a path
 * ("/products/x?utm_source=...") or a full URL. Parsed by hand because this
 * package runs without DOM or Node globals. The first value of a key wins.
 */
function queryParams(landing: string | null): Map<string, string> {
  const out = new Map<string, string>();
  if (!landing) return out;
  const q = landing.indexOf("?");
  if (q < 0) return out;
  const hash = landing.indexOf("#", q);
  for (const pair of landing.slice(q + 1, hash < 0 ? undefined : hash).split("&")) {
    if (!pair) continue;
    const eq = pair.indexOf("=");
    const key = decode(eq < 0 ? pair : pair.slice(0, eq)).toLowerCase();
    if (!out.has(key)) out.set(key, decode(eq < 0 ? "" : pair.slice(eq + 1)));
  }
  return out;
}

function hostOf(url: string | null): string | null {
  const m = url?.match(/^[a-z][a-z0-9+.-]*:\/\/(?:[^@/?#]*@)?([^/?#:]+)/i);
  return m ? m[1]!.toLowerCase().replace(/^www\./, "") : null;
}

const isSocialHost = (host: string) => SOCIAL_HOSTS.some((h) => (h.endsWith(".") ? host.includes(h) : host === h || host.endsWith(`.${h}`)));

const clean = (v: string | null | undefined) => {
  const t = v?.trim();
  return t ? t.slice(0, 500) : null;
};

/**
 * Classify an order's first visit. Click ids win over UTMs (they can't be
 * mistyped), UTMs win over the referrer, and an order with neither a landing
 * page nor a referrer is "unknown" rather than "direct": older orders and
 * synced orders often have nothing recorded.
 */
export function attributeOrder(input: {
  landingSite?: string | null;
  referringSite?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
}): OrderAttribution {
  const landingSite = clean(input.landingSite);
  const referringSite = clean(input.referringSite);
  const q = queryParams(landingSite);
  const utmSource = clean(input.utmSource ?? q.get("utm_source"));
  const utmMedium = clean(input.utmMedium ?? q.get("utm_medium"));
  const utmCampaign = clean(input.utmCampaign ?? q.get("utm_campaign"));
  const gclid = clean(q.get("gclid") ?? q.get("gbraid") ?? q.get("wbraid"));
  const fbclid = clean(q.get("fbclid"));
  const source = utmSource?.toLowerCase().replace(/\s+/g, "") ?? null;
  const medium = utmMedium?.toLowerCase().replace(/\s+/g, "") ?? null;
  const paid = medium != null && PAID_MEDIUMS.has(medium);
  const host = hostOf(referringSite);

  let channel: AcquisitionChannel;
  if (gclid) channel = "google_ads";
  else if (source && GOOGLE_SOURCES.has(source) && paid) channel = "google_ads";
  else if (source && META_SOURCES.has(source) && paid) channel = "meta_ads";
  // Meta adds fbclid to organic link clicks too, so on its own it only means "from Meta".
  else if (fbclid && paid) channel = "meta_ads";
  else if (paid) channel = "other_paid";
  else if ((source && EMAIL_SOURCES.has(source)) || medium === "email" || medium === "sms") channel = "email";
  else if (source && META_SOURCES.has(source)) channel = "organic_social";
  else if (fbclid) channel = "organic_social";
  else if (host && SEARCH_HOSTS.some((h) => host.includes(h))) channel = "organic_search";
  else if (host && isSocialHost(host)) channel = "organic_social";
  else if (source || host) channel = "referral";
  else if (landingSite) channel = "direct";
  else channel = "unknown";

  return { landingSite, referringSite, utmSource, utmMedium, utmCampaign, gclid, fbclid, channel };
}

const GOOGLE_HOST = /^(?:[a-z0-9-]+\.)*google\.(?:com|[a-z]{2,3}(?:\.[a-z]{2})?)$/;

/**
 * A visit from Google that wasn't attributed to Google Ads. Shopify's stored
 * customer journey drops the landing page's query string, so a Google Ads click
 * (auto-tagged with gclid only) looks the same as an organic search visit.
 * Backfills leave these orders unrecorded instead of calling them organic.
 * `shopifySource` is the journey's own label ("Google").
 */
export function isUnresolvedGoogleVisit(a: OrderAttribution, shopifySource?: string | null): boolean {
  if (a.channel === "google_ads") return false;
  const host = hostOf(a.referringSite);
  const source = a.utmSource?.toLowerCase().replace(/\s+/g, "") ?? null;
  return (
    (host != null && (GOOGLE_HOST.test(host) || host.includes("googlequicksearchbox"))) ||
    (source != null && GOOGLE_SOURCES.has(source)) ||
    shopifySource?.trim().toLowerCase() === "google"
  );
}

/** Cost per acquisition in cents, or null when nothing was acquired. */
export function costPer(spendCents: number, acquired: number): number | null {
  return acquired > 0 ? Math.round(spendCents / acquired) : null;
}
