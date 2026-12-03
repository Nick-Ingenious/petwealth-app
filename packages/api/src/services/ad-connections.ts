/**
 * Ad platforms connected from the admin. Google Ads is connected with a
 * "Connect Google Ads" button (OAuth), so nobody copies refresh tokens or
 * account ids into env vars. Only the OAuth client (GOOGLE_ADS_CLIENT_ID and
 * GOOGLE_ADS_CLIENT_SECRET) and AD_TOKEN_ENCRYPTION_KEY stay in env.
 * Meta still uses its system user token from env.
 */
import type { AdAccountOption } from "@petwealth/domain";
import { eq, getDb, schema as s } from "@petwealth/db";
import {
  adSourcesFromEnv,
  googleAccessToken,
  googleAdsSource,
  listGoogleAdsAccounts,
  revokeGoogleToken,
  META_ADS_ENV,
  type AdSpendSource,
} from "@petwealth/integrations/ads";
import { z } from "zod";
import { requirePermission, type StaffContext } from "../context";
import { invalid, notFound } from "../errors";
import { openSecret, sealSecret, secretKey } from "../secret-box";
import { syncAdSpend } from "./ad-spend";

type Env = Record<string, string | undefined>;
const clean = (v: string | undefined) => (v ?? "").trim().replace(/^(["'])(.*)\1$/s, "$2").trim();

/** The OAuth client the Connect button signs in with, or null when env is missing it. */
export function googleOAuthClient(env: Env = process.env) {
  const clientId = clean(env.GOOGLE_ADS_CLIENT_ID);
  const clientSecret = clean(env.GOOGLE_ADS_CLIENT_SECRET);
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

const developerToken = (env: Env) => clean(env.GOOGLE_ADS_DEVELOPER_TOKEN) || null;
const apiVersion = (env: Env) => clean(env.GOOGLE_ADS_API_VERSION) || undefined;

async function googleRow() {
  const [row] = await getDb().select().from(s.adConnections).where(eq(s.adConnections.platform, "google"));
  return row ?? null;
}

/** What the Acquisition page shows about each platform's connection. Never includes tokens. */
export async function getAdConnections(ctx: StaffContext, env: Env = process.env) {
  requirePermission(ctx, "acquisition.view");
  const row = await googleRow();
  const connectedBy = row?.connectedByStaffId
    ? (await getDb().select({ email: s.staffUsers.email }).from(s.staffUsers).where(eq(s.staffUsers.id, row.connectedByStaffId)))[0]?.email ?? null
    : null;
  const missing = [
    ...(googleOAuthClient(env) ? [] : ["GOOGLE_ADS_CLIENT_ID", "GOOGLE_ADS_CLIENT_SECRET"]),
    ...(secretKey(env) ? [] : ["AD_TOKEN_ENCRYPTION_KEY"]),
  ];
  return {
    google: {
      /** Env vars the Connect button needs that aren't set. */
      missing,
      connection: row
        ? {
            accountEmail: row.accountEmail,
            connectedAt: row.connectedAt,
            connectedBy,
            available: row.availableAccounts,
            selected: row.selectedAccounts,
          }
        : null,
    },
    meta: { configured: META_ADS_ENV.every((k) => clean(env[k])) },
  };
}
export type AdConnections = Awaited<ReturnType<typeof getAdConnections>>;

/**
 * Save a Google sign-in from the OAuth callback. Keeps the accounts already
 * picked when they are still reachable, and picks the only account when
 * there is just one.
 */
export async function saveGoogleConnection(
  ctx: StaffContext,
  input: { refreshToken: string; email: string | null; accounts: AdAccountOption[] },
): Promise<{ selected: AdAccountOption[] }> {
  requirePermission(ctx, "acquisition.manage");
  const previous = await googleRow();
  const reachable = new Map(input.accounts.map((a) => [a.id, a]));
  let selected = (previous?.selectedAccounts ?? []).flatMap((a) => (reachable.has(a.id) ? [reachable.get(a.id)!] : []));
  if (selected.length === 0 && input.accounts.length === 1) selected = input.accounts;
  const now = new Date();
  const values = {
    refreshTokenEnc: sealSecret(input.refreshToken),
    accountEmail: input.email,
    availableAccounts: input.accounts,
    selectedAccounts: selected,
    connectedByStaffId: ctx.staffId,
    connectedAt: now,
    updatedAt: now,
  };
  await getDb()
    .insert(s.adConnections)
    .values({ platform: "google", ...values })
    .onConflictDoUpdate({ target: s.adConnections.platform, set: values });
  // A token Google replaced is dead weight; revoke it so it can't be used.
  if (previous) {
    try {
      const old = openSecret(previous.refreshTokenEnc);
      if (old !== input.refreshToken) await revokeGoogleToken(old);
    } catch {
      // Sealed with an older key: nothing to revoke from here.
    }
  }
  return { selected };
}

export const selectGoogleAccountsSchema = z.object({ accountIds: z.array(z.string().regex(/^\d{10}$/)).max(50) });

export async function selectGoogleAccounts(ctx: StaffContext, input: unknown) {
  requirePermission(ctx, "acquisition.manage");
  const { accountIds } = selectGoogleAccountsSchema.parse(input);
  const row = await googleRow();
  if (!row) throw notFound("Google Ads connection");
  const byId = new Map(row.availableAccounts.map((a) => [a.id, a]));
  const unknown = accountIds.filter((id) => !byId.has(id));
  if (unknown.length) throw invalid(`Not reachable from this sign-in: ${unknown.join(", ")}`);
  const selected = accountIds.map((id) => byId.get(id)!);
  await getDb()
    .update(s.adConnections)
    .set({ selectedAccounts: selected, updatedAt: new Date() })
    .where(eq(s.adConnections.platform, "google"));
  return { selected };
}

/** Re-read the accounts the saved sign-in can reach (after being invited to a new one, say). */
export async function refreshGoogleAccounts(ctx: StaffContext, env: Env = process.env) {
  requirePermission(ctx, "acquisition.manage");
  const row = await googleRow();
  if (!row) throw notFound("Google Ads connection");
  const client = googleOAuthClient(env);
  if (!client) throw invalid("GOOGLE_ADS_CLIENT_ID and GOOGLE_ADS_CLIENT_SECRET must be set.");
  const accessToken = await googleAccessToken({ ...client, refreshToken: openSecret(row.refreshTokenEnc) });
  const accounts = await listGoogleAdsAccounts({ accessToken, developerToken: developerToken(env), apiVersion: apiVersion(env) });
  const reachable = new Set(accounts.map((a) => a.id));
  const selected = row.selectedAccounts.filter((a) => reachable.has(a.id));
  await getDb()
    .update(s.adConnections)
    .set({ availableAccounts: accounts, selectedAccounts: selected, updatedAt: new Date() })
    .where(eq(s.adConnections.platform, "google"));
  return { available: accounts, selected };
}

/** Forget the sign-in and revoke it at Google. Synced spend stays. */
export async function disconnectGoogle(ctx: StaffContext) {
  requirePermission(ctx, "acquisition.manage");
  const row = await googleRow();
  if (!row) return;
  await getDb().delete(s.adConnections).where(eq(s.adConnections.platform, "google"));
  try {
    await revokeGoogleToken(openSecret(row.refreshTokenEnc));
  } catch {
    // Key changed since it was saved: the row is gone, which is what matters.
  }
}

/**
 * The sources the sync reads. Google comes from the admin connection when
 * there is one; env credentials still work as a fallback. Meta comes from env.
 */
export async function loadAdSources(env: Env = process.env): Promise<{
  sources: AdSpendSource[];
  incomplete: ReturnType<typeof adSourcesFromEnv>["incomplete"];
}> {
  const fromEnv = adSourcesFromEnv(env);
  const row = await googleRow();
  const client = googleOAuthClient(env);
  // Client id and secret alone is the normal "ready to connect" state, not a half-done setup.
  let incomplete = fromEnv.incomplete.filter(
    (i) => !(i.platform === "google" && i.missing.every((m) => m === "GOOGLE_ADS_REFRESH_TOKEN" || m === "GOOGLE_ADS_CUSTOMER_IDS")),
  );
  if (!row) return { sources: fromEnv.sources, incomplete };

  const others = fromEnv.sources.filter((src) => src.platform !== "google");
  incomplete = incomplete.filter((i) => i.platform !== "google");
  if (!client || row.selectedAccounts.length === 0) {
    const missing = [...(client ? [] : ["GOOGLE_ADS_CLIENT_ID", "GOOGLE_ADS_CLIENT_SECRET"]), ...(row.selectedAccounts.length ? [] : ["an ad account picked on the Acquisition page"])];
    return { sources: others, incomplete: [...incomplete, { platform: "google", missing }] };
  }
  let refreshToken: string;
  try {
    refreshToken = openSecret(row.refreshTokenEnc);
  } catch {
    return { sources: others, incomplete: [...incomplete, { platform: "google", missing: ["AD_TOKEN_ENCRYPTION_KEY (changed since connecting; connect again)"] }] };
  }
  const google = googleAdsSource({
    ...client,
    refreshToken,
    developerToken: developerToken(env),
    apiVersion: apiVersion(env),
    customerIds: row.selectedAccounts.map((a) => ({ id: a.id, loginCustomerId: a.loginCustomerId })),
  });
  return { sources: [google, ...others], incomplete };
}

/** Sync just Google now, e.g. a 90-day backfill right after accounts are picked. */
export async function syncGoogleNow(opts: { days: number; env?: Env }) {
  const { sources } = await loadAdSources(opts.env ?? process.env);
  const google = sources.filter((src) => src.platform === "google");
  if (!google.length) return null;
  return syncAdSpend({ sources: google, days: opts.days });
}

/**
 * "Pull the last 90 days" on the Acquisition page: re-sync every connected
 * platform, to fill gaps (a platform connected mid-month, a missed night).
 */
export async function backfillAdSpend(ctx: StaffContext, opts: { days?: number; env?: Env } = {}) {
  requirePermission(ctx, "acquisition.manage");
  const { sources } = await loadAdSources(opts.env ?? process.env);
  if (!sources.length) throw invalid("No ad platform is connected yet.");
  return syncAdSpend({ sources, days: opts.days ?? 90 });
}
