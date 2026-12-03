import type { AdPlatform } from "@petwealth/domain";

/** One campaign's numbers for one day, in the ad account's currency and time zone. */
export interface AdSpendRow {
  platform: AdPlatform;
  accountId: string;
  campaignId: string;
  campaignName: string;
  /** YYYY-MM-DD, the ad account's day. */
  date: string;
  spendCents: number;
  impressions: number;
  clicks: number;
  /** Purchases the platform attributes to itself. */
  conversions: number;
  conversionValueCents: number;
  currency: string;
}

export interface AdSpendSource {
  platform: AdPlatform;
  /** Daily campaign rows for every configured account, `from` and `to` inclusive (YYYY-MM-DD). */
  fetchDaily(from: string, to: string): Promise<AdSpendRow[]>;
}

export class AdsApiError extends Error {
  override name = "AdsApiError";
  constructor(
    readonly platform: AdPlatform,
    readonly status: number,
    message: string,
  ) {
    super(`${platform === "google" ? "Google Ads" : "Meta"} API ${status}: ${message}`);
  }
}

type ErrBody = {
  error?:
    | string
    | {
        message?: string;
        details?: { errors?: { message?: string }[] }[];
        // Meta Graph API extras.
        type?: string;
        code?: number;
        error_subcode?: number;
        error_user_title?: string;
        error_user_msg?: string;
        fbtrace_id?: string;
      };
  error_description?: string;
};

/** A short, credential-free error message from a provider's JSON error body. */
export async function errorMessage(res: Response): Promise<string> {
  const body = await res.text().catch(() => "");
  try {
    const parsed = JSON.parse(body) as ErrBody | ErrBody[];
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    const err = first?.error;
    // OAuth errors: keep the code (invalid_client, unauthorized_client, invalid_grant), since the
    // description alone is often just "Unauthorized".
    if (typeof err === "string") return (first?.error_description ? `${err}: ${first.error_description}` : err).slice(0, 300);
    const detail = err?.details?.[0]?.errors?.[0]?.message;
    const base = detail ?? err?.message ?? res.statusText;
    // Meta's message alone ("API access blocked.") can mean several things; the code, subcode and
    // user message say which, and the trace id lets Meta support find the request.
    if (err && (err.fbtrace_id || err.error_subcode != null || err.type)) {
      const meta = [
        err.code != null ? `code ${err.code}` : null,
        err.error_subcode != null ? `subcode ${err.error_subcode}` : null,
        err.type ?? null,
        err.fbtrace_id ? `trace ${err.fbtrace_id}` : null,
      ].filter(Boolean);
      const user = [err.error_user_title, err.error_user_msg].filter(Boolean).join(": ");
      return `${base}${user ? ` ${user}` : ""}${meta.length ? ` (${meta.join(", ")})` : ""}`.slice(0, 500);
    }
    return base.slice(0, 300);
  } catch {
    return (body || res.statusText).slice(0, 300);
  }
}

export const toCents = (amount: string | number | null | undefined) => {
  const n = Number(amount ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
export const toInt = (v: string | number | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? Math.round(n) : 0;
};
