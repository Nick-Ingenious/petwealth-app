/**
 * Fill first-visit attribution (landing page, referrer, UTMs, click ids and
 * channel) on orders placed before we recorded it, from Shopify's customer
 * journey summary. Needs only the read_orders scope.
 *
 *   pnpm --filter @petwealth/api attribution:backfill --from 2026-01-01           # dry run, prints what it would fill
 *   pnpm --filter @petwealth/api attribution:backfill --from 2026-01-01 --apply   # writes it
 *
 * Options: --to YYYY-MM-DD (exclusive, default two days from now).
 * Reads DATABASE_URL and the Shopify settings the admin app uses
 * (SHOPIFY_SHOP_DOMAIN, SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET, or
 * SHOPIFY_ADMIN_ACCESS_TOKEN; SHOPIFY_API_VERSION optional) from the
 * environment, then the repo's root .env. Variables already set win.
 *
 * Only orders with no landing page and no channel are updated, so recorded
 * values are never overwritten and running it again changes nothing. Visits
 * from Google with no click id or paid UTM stay blank: Shopify drops gclid
 * from the stored landing page, so paid and organic Google look the same.
 */
import { pathToFileURL } from "node:url";
import { getDb } from "@petwealth/db";
import { normalizeShopDomain } from "@petwealth/integrations/shopify";
import { backfillOrderAttribution, type OrderAttributionBackfillResult } from "../src/services/shopify";

const USAGE = "Usage: attribution:backfill --from YYYY-MM-DD [--to YYYY-MM-DD] [--apply]";

export function parseArgs(argv: string[], now = new Date()) {
  const value = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const from = value("--from");
  if (!from) throw new Error(USAGE);
  const to = value("--to") ?? new Date(now.getTime() + 2 * 86_400_000).toISOString().slice(0, 10);
  return { from, to, apply: argv.includes("--apply") };
}

const summary = (r: OrderAttributionBackfillResult) =>
  `checked ${r.checked}, filled ${r.updated}, already recorded ${r.alreadyRecorded}, no first visit in Shopify ${r.nothingRecorded}, Google paid or organic unclear (left blank) ${r.googleUnclear}, not in our database ${r.notHere}, errors ${r.errors.length}`;

export async function run(argv: string[], env: NodeJS.ProcessEnv = process.env, fetchImpl?: typeof fetch) {
  const { from, to, apply } = parseArgs(argv);
  const target = (env.DATABASE_URL ?? "").replace(/\/\/[^@]*@/, "//");
  console.log(`${apply ? "Applying" : "Dry run (add --apply to write)"}: orders created ${from} up to ${to}, database ${target || "(DATABASE_URL not set)"}`);
  const result = await backfillOrderAttribution({
    from,
    to,
    dryRun: !apply,
    shopDomain: normalizeShopDomain(env.SHOPIFY_SHOP_DOMAIN),
    clientId: env.SHOPIFY_CLIENT_ID,
    clientSecret: env.SHOPIFY_CLIENT_SECRET,
    accessToken: env.SHOPIFY_ADMIN_ACCESS_TOKEN,
    apiVersion: env.SHOPIFY_API_VERSION || undefined,
    fetchImpl,
    onPage: (r) => console.log(`  ...${summary(r)}`),
  });
  console.log(`Done: ${summary(result)}`);
  console.log(`${apply ? "Filled" : "Would fill"} by channel:`, result.byChannel);
  for (const e of result.errors) console.log(`  error: ${e}`);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2))
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exitCode = 1;
    })
    .finally(() => getDb().$client.end());
}
