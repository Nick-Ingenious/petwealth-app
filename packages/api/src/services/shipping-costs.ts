/**
 * What each shipment cost us, from FedEx at our account rates.
 *
 * FedEx has no API for invoices, so:
 * - printed return labels keep the price the Ship API gave when the label was
 *   made (returns.ts, cost source "fedex_label");
 * - everything else that has shipped (QR returns, outbound kits sent on FedEx)
 *   is priced here once tracking shows it moving: FedEx tracking says which
 *   service, weight and ZIP codes it shipped with, and the Rate API quotes
 *   today's account price for that (cost source "fedex_quote").
 *
 * The quote is close to the bill but not exact: it misses later adjustments
 * (address corrections, reweighs) and uses today's rates for older shipments.
 * The tracking cron prices a few shipments each run; the
 * `shipping:price` script does the backlog.
 */
import { getDb, sql } from "@petwealth/db";
import { getCarrier, type Carrier, type TrackingUpdate } from "@petwealth/integrations/carrier";
import { labAddress } from "../config";

const RETRY_AFTER_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RETURN_SERVICE = "FEDEX_2_DAY";
const DEFAULT_OUTBOUND_SERVICE = "FEDEX_GROUND";

export interface ShipmentToPrice {
  id: string;
  direction: "outbound" | "return";
  trackingNumber: string;
  /** The order's ship-to ZIP, or the customer's default address. */
  customerPostalCode: string | null;
}

export interface PricedShipment {
  id: string;
  trackingNumber: string;
  direction: "outbound" | "return";
  cents: number | null;
  detail: { serviceType: string; weightLbs: number; fromPostalCode: string | null; toPostalCode: string | null; guessed: string[] };
  error: string | null;
}

export interface PricingResult {
  checked: number;
  priced: number;
  failed: number;
  totalCents: number;
  shipments: PricedShipment[];
}

const zip5 = (z: string | null | undefined) => /^\d{5}/.exec((z ?? "").trim())?.[0] ?? null;

/** Shipped shipments on this carrier with no cost yet (and not tried in the last day). */
export async function shipmentsToPrice(carrierName: string, opts: { limit?: number; now?: Date } = {}): Promise<ShipmentToPrice[]> {
  const now = opts.now ?? new Date();
  const retryBefore = new Date(now.getTime() - RETRY_AFTER_MS).toISOString();
  const rows = await getDb().execute<{ id: string; direction: "outbound" | "return"; tracking_number: string; customer_zip: string | null }>(sql`
    select sh.id, sh.direction, sh.tracking_number, coalesce(oa.postal_code, ca.postal_code) as customer_zip
    from shipments sh
    left join orders o on o.id = sh.order_id
    left join addresses oa on oa.id = o.shipping_address_id
    left join lateral (
      select a.postal_code from addresses a where a.customer_id = sh.customer_id order by a.is_default desc, a.created_at desc limit 1
    ) ca on true
    where sh.carrier = ${carrierName}
      and sh.tracking_number is not null
      and sh.status in ('in_transit', 'delivered')
      and sh.cost_cents is null
      and (sh.cost_checked_at is null or sh.cost_checked_at < ${retryBefore}::timestamptz)
    order by sh.created_at desc
    ${opts.limit ? sql`limit ${opts.limit}` : sql``}`);
  return rows.map((r) => ({ id: r.id, direction: r.direction, trackingNumber: r.tracking_number, customerPostalCode: zip5(r.customer_zip) }));
}

/**
 * Price these shipments: one tracking call for their details, then a rate
 * quote each. Writes the cost (or the reason it couldn't) unless `dryRun`.
 */
export async function priceShipments(
  shipments: ShipmentToPrice[],
  opts: { carrier?: Carrier; dryRun?: boolean; now?: Date; env?: Record<string, string | undefined> } = {},
): Promise<PricingResult> {
  const carrier = opts.carrier ?? getCarrier();
  const env = opts.env ?? process.env;
  const now = opts.now ?? new Date();
  const result: PricingResult = { checked: shipments.length, priced: 0, failed: 0, totalCents: 0, shipments: [] };
  if (!shipments.length) return result;

  let tracked = new Map<string, TrackingUpdate>();
  try {
    tracked = new Map((await carrier.track(shipments.map((s) => s.trackingNumber))).map((u) => [u.trackingNumber, u]));
  } catch (e) {
    // Without tracking details we can still quote from what we know.
    console.warn("[shipping-costs] tracking details unavailable", e instanceof Error ? e.message : e);
  }
  const labZip = zip5(labAddress(env).postalCode);
  const warehouseZip = zip5(env.WAREHOUSE_POSTAL_CODE);

  for (const s of shipments) {
    const u = tracked.get(s.trackingNumber);
    const guessed: string[] = [];
    const ret = s.direction === "return";
    const pick = <T>(actual: T | null | undefined, fallback: T | null, what: string): T | null => {
      if (actual != null) return actual;
      guessed.push(what);
      return fallback;
    };
    const detail = {
      serviceType: pick(u?.serviceType, ret ? env.FEDEX_RETURN_SERVICE_TYPE?.trim() || DEFAULT_RETURN_SERVICE : DEFAULT_OUTBOUND_SERVICE, "service")!,
      weightLbs: pick(u?.weightLbs, 1, "weight")!,
      fromPostalCode: pick(u?.originPostalCode, ret ? s.customerPostalCode : warehouseZip, "from"),
      toPostalCode: pick(u?.destinationPostalCode, ret ? labZip : s.customerPostalCode, "to"),
      guessed,
    };
    let cents: number | null = null;
    let error: string | null = null;
    if (!detail.fromPostalCode || !detail.toPostalCode) {
      error = `No ${!detail.fromPostalCode ? "origin" : "destination"} ZIP code to price this shipment with.`;
    } else {
      try {
        const q = await carrier.quoteRate({
          fromPostalCode: detail.fromPostalCode,
          toPostalCode: detail.toPostalCode,
          serviceType: detail.serviceType,
          weightLbs: detail.weightLbs,
          residential: !ret,
          dropoff: ret,
        });
        cents = q.cents;
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      }
    }
    if (cents != null) {
      result.priced++;
      result.totalCents += cents;
    } else result.failed++;
    result.shipments.push({ id: s.id, trackingNumber: s.trackingNumber, direction: s.direction, cents, detail, error });

    if (!opts.dryRun) {
      await getDb().execute(sql`
        update shipments set
          cost_cents = ${cents},
          cost_source = ${cents != null ? "fedex_quote" : null},
          cost_detail = ${JSON.stringify({ ...detail, quotedAt: now.toISOString() })}::jsonb,
          cost_checked_at = ${now.toISOString()}::timestamptz,
          cost_error = ${error},
          updated_at = now()
        where id = ${s.id} and cost_cents is null`);
    }
  }
  return result;
}

/** Cron step: price a few shipments that shipped since the last run. */
export async function priceRecentShipments(opts: { carrier?: Carrier; limit?: number; now?: Date } = {}) {
  const carrier = opts.carrier ?? getCarrier();
  const due = await shipmentsToPrice(carrier.name, { limit: opts.limit ?? 25, now: opts.now });
  return priceShipments(due, { carrier, now: opts.now });
}

/** How many shipped shipments have a FedEx price, and the most common reason the rest don't. */
export async function shippingCostStatus() {
  const [counts] = await getDb().execute<{ shipped: number; priced: number; labels: number; failed: number }>(sql`
    select count(*)::int as shipped,
           count(cost_cents)::int as priced,
           count(*) filter (where cost_source = 'fedex_label')::int as labels,
           count(*) filter (where cost_cents is null and cost_error is not null)::int as failed
    from shipments
    where status in ('in_transit', 'delivered') and tracking_number is not null`);
  const [top] = await getDb().execute<{ error: string; n: number }>(sql`
    select cost_error as error, count(*)::int as n from shipments
    where cost_cents is null and cost_error is not null
    group by 1 order by 2 desc limit 1`);
  return { shipped: Number(counts?.shipped ?? 0), priced: Number(counts?.priced ?? 0), labels: Number(counts?.labels ?? 0), failed: Number(counts?.failed ?? 0), topError: top?.error ?? null };
}
