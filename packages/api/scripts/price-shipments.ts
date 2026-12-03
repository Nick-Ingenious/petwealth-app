/**
 * Price every shipped FedEx shipment that has no cost yet, at our account
 * rates (see services/shipping-costs.ts). Only asks FedEx for tracking and
 * rate quotes; it never creates labels or shipments.
 *
 *   pnpm --filter @petwealth/api shipping:price            # dry run, prints what it would save
 *   pnpm --filter @petwealth/api shipping:price --apply    # saves the costs
 *
 * Options: --limit N (stop after N shipments). Reads DATABASE_URL and the
 * FedEx settings the admin app uses from the environment, then the repo's
 * root .env. With VERCEL_ENV=production it talks to FedEx production.
 *
 * Shipments that already have a cost are never touched, so running it again
 * only prices what's new. A shipment FedEx couldn't price is retried after a day.
 */
import { pathToFileURL } from "node:url";
import { getDb } from "@petwealth/db";
import { getCarrier } from "@petwealth/integrations/carrier";
import { priceShipments, shipmentsToPrice, type PricedShipment } from "../src/services/shipping-costs";

const BATCH = 25;

export function parseArgs(argv: string[]) {
  const i = argv.indexOf("--limit");
  const limit = i >= 0 ? Number(argv[i + 1]) : undefined;
  if (limit != null && !(limit > 0)) throw new Error("Usage: shipping:price [--limit N] [--apply]");
  return { apply: argv.includes("--apply"), limit };
}

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const line = (s: PricedShipment) =>
  `  ${s.direction.padEnd(8)} ${s.trackingNumber.padEnd(16)} ${s.detail.serviceType.padEnd(20)} ${String(s.detail.weightLbs).padStart(4)} lb ${s.detail.fromPostalCode ?? "?"} to ${s.detail.toPostalCode ?? "?"}  ${
    s.cents != null ? money(s.cents) : `not priced: ${s.error}`
  }${s.detail.guessed.length ? `  (assumed ${s.detail.guessed.join(", ")})` : ""}`;

export async function run(argv: string[], env: NodeJS.ProcessEnv = process.env) {
  const { apply, limit } = parseArgs(argv);
  const carrier = getCarrier(env);
  const target = (env.DATABASE_URL ?? "").replace(/\/\/[^@]*@/, "//");
  const all = await shipmentsToPrice(carrier.name, { limit });
  console.log(`${apply ? "Applying" : "Dry run (add --apply to save)"}: ${all.length} ${carrier.name} shipments to price, database ${target || "(DATABASE_URL not set)"}`);

  const totals = { priced: 0, failed: 0, cents: { outbound: 0, return: 0 }, count: { outbound: 0, return: 0 }, assumed: 0 };
  let shown = 0;
  for (let i = 0; i < all.length; i += BATCH) {
    const r = await priceShipments(all.slice(i, i + BATCH), { carrier, dryRun: !apply, env });
    for (const s of r.shipments) {
      if (shown++ < 10) console.log(line(s));
      if (s.cents != null) {
        totals.priced++;
        totals.cents[s.direction] += s.cents;
        totals.count[s.direction]++;
      } else totals.failed++;
      if (s.detail.guessed.length) totals.assumed++;
    }
    console.log(`  ...${Math.min(i + BATCH, all.length)} of ${all.length}`);
  }
  const avg = (d: "outbound" | "return") => (totals.count[d] ? money(totals.cents[d] / totals.count[d]) : "n/a");
  console.log(`Done: priced ${totals.priced}, not priced ${totals.failed}, priced with an assumed detail ${totals.assumed}`);
  console.log(`  returns: ${totals.count.return} at ${avg("return")} average; outbound: ${totals.count.outbound} at ${avg("outbound")} average`);
  return totals;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2))
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exitCode = 1;
    })
    .finally(() => getDb().$client.end());
}
