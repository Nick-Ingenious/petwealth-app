/**
 * Copy Shopify order tags and source name onto orders we already have, so
 * Faire orders (tagged "Wholesale") count as wholesale on the Revenue report.
 * Needs only the read_orders scope; without read_all_orders Shopify returns
 * the last 60 days.
 *
 *   pnpm --filter @petwealth/api tags:backfill --from 2026-08-01           # dry run
 *   pnpm --filter @petwealth/api tags:backfill --from 2026-08-01 --apply   # writes it
 *
 * Options: --to YYYY-MM-DD (exclusive, default two days from now). Reads the
 * same environment as attribution:backfill. Safe to rerun.
 */
import { pathToFileURL } from "node:url";
import { getDb } from "@petwealth/db";
import { normalizeShopDomain } from "@petwealth/integrations/shopify";
import { backfillOrderTags, type OrderTagBackfillResult } from "../src/services/shopify";
import { parseArgs } from "./backfill-order-attribution";

const summary = (r: OrderTagBackfillResult) =>
  `checked ${r.checked}, updated ${r.updated} (${r.wholesale} now wholesale), unchanged ${r.unchanged}, not in our database ${r.notHere}, errors ${r.errors.length}`;

export async function run(
  argv: string[],
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl?: typeof fetch,
) {
  const { from, to, apply } = parseArgs(argv);
  const target = (env.DATABASE_URL ?? "").replace(/\/\/[^@]*@/, "//");
  console.log(
    `${apply ? "Applying" : "Dry run (add --apply to write)"}: orders created ${from} up to ${to}, database ${target || "(DATABASE_URL not set)"}`,
  );
  const result = await backfillOrderTags({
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
