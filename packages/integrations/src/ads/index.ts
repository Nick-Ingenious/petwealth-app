export * from "./types";
export * from "./google";
export * from "./meta";

import type { AdPlatform } from "@petwealth/domain";
import { googleAdsSource } from "./google";
import { metaAdsSource } from "./meta";
import type { AdSpendSource } from "./types";

const list = (v: string | undefined) =>
  (v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

export const GOOGLE_ADS_ENV = ["GOOGLE_ADS_DEVELOPER_TOKEN", "GOOGLE_ADS_CLIENT_ID", "GOOGLE_ADS_CLIENT_SECRET", "GOOGLE_ADS_REFRESH_TOKEN", "GOOGLE_ADS_CUSTOMER_IDS"] as const;
export const META_ADS_ENV = ["META_ADS_ACCESS_TOKEN", "META_ADS_ACCOUNT_IDS"] as const;

/**
 * The ad platforms that have credentials set. A platform with nothing set is
 * left out; one with only some of its variables set is reported in
 * `incomplete`, so a half-done setup is visible rather than silently skipped.
 */
export function adSourcesFromEnv(env: Record<string, string | undefined> = process.env): {
  sources: AdSpendSource[];
  incomplete: { platform: AdPlatform; missing: string[] }[];
} {
  const sources: AdSpendSource[] = [];
  const incomplete: { platform: AdPlatform; missing: string[] }[] = [];

  const gMissing = GOOGLE_ADS_ENV.filter((k) => !env[k]?.trim());
  if (gMissing.length === 0) {
    sources.push(
      googleAdsSource({
        developerToken: env.GOOGLE_ADS_DEVELOPER_TOKEN!,
        clientId: env.GOOGLE_ADS_CLIENT_ID!,
        clientSecret: env.GOOGLE_ADS_CLIENT_SECRET!,
        refreshToken: env.GOOGLE_ADS_REFRESH_TOKEN!,
        customerIds: list(env.GOOGLE_ADS_CUSTOMER_IDS),
        loginCustomerId: env.GOOGLE_ADS_LOGIN_CUSTOMER_ID || null,
        apiVersion: env.GOOGLE_ADS_API_VERSION || undefined,
      }),
    );
  } else if (gMissing.length < GOOGLE_ADS_ENV.length) incomplete.push({ platform: "google", missing: gMissing });

  const mMissing = META_ADS_ENV.filter((k) => !env[k]?.trim());
  if (mMissing.length === 0) {
    sources.push(
      metaAdsSource({
        accessToken: env.META_ADS_ACCESS_TOKEN!,
        adAccountIds: list(env.META_ADS_ACCOUNT_IDS),
        apiVersion: env.META_ADS_API_VERSION || undefined,
      }),
    );
  } else if (mMissing.length < META_ADS_ENV.length) incomplete.push({ platform: "meta", missing: mMissing });

  return { sources, incomplete };
}
