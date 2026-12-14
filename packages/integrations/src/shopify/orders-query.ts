/**
 * Read orders from the Admin GraphQL API, for catching up on orders a webhook
 * never delivered. Each order is turned into the same JSON shape Shopify's
 * order webhooks send, so `normalizeShopifyOrder` handles both paths.
 *
 * Only order fields are requested, so the app needs read_orders and nothing
 * more: the customer comes from the order's email and shipping address
 * (matched by email), and products from each line item's SKU or title.
 * Synced orders therefore never opt a customer in to texts.
 *
 * First-visit attribution comes from `customerJourneySummary`, which also needs
 * only read_orders. It is mapped to the webhook's `landing_site` and
 * `referring_site`, plus Shopify's parsed UTMs (`utm_source`, `utm_medium`,
 * `utm_campaign`), which `normalizeShopifyOrder` prefers over the landing URL.
 * Shopify stores the landing page without its query string, so click ids
 * (gclid, fbclid) never come through this path; UTMs do.
 */
import { fromGid, SHOPIFY_API_VERSION } from "./fulfillment";
import { ShopifyPayloadError } from "./order";

export const ORDERS_CREATED_QUERY = /* GraphQL */ `
  query OrdersCreated($query: String!, $after: String) {
    orders(first: 50, after: $after, query: $query, sortKey: CREATED_AT) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id
        name
        email
        phone
        createdAt
        processedAt
        cancelledAt
        cancelReason
        test
        displayFinancialStatus
        currencyCode
        subtotalPriceSet { shopMoney { amount } }
        totalDiscountsSet { shopMoney { amount } }
        totalTaxSet { shopMoney { amount } }
        totalPriceSet { shopMoney { amount } }
        totalShippingPriceSet { shopMoney { amount } }
        tags
        sourceName
        customerJourneySummary {
          firstVisit { landingPage referrerUrl source utmParameters { source medium campaign } }
        }
        shippingAddress { firstName lastName address1 address2 city provinceCode province zip countryCodeV2 phone }
        billingAddress { firstName lastName phone }
        lineItems(first: 100) {
          nodes {
            id
            sku
            title
            quantity
            requiresShipping
            customAttributes { key value }
            originalUnitPriceSet { shopMoney { amount } }
          }
        }
      }
    }
  }
`;

type Money = { shopMoney: { amount: string } } | null | undefined;
type Gql = Record<string, unknown> & {
  id: string;
  name: string;
  lineItems: {
    nodes: (Record<string, unknown> & {
      id: string;
      variant?: { id: string } | null;
      product?: { id: string } | null;
      originalUnitPriceSet?: Money;
      customAttributes?: { key: string; value: string | null }[] | null;
    })[];
  };
  customer?: (Record<string, unknown> & { id: string; smsMarketingConsent?: { marketingState?: string | null } | null }) | null;
  shippingAddress?: Record<string, unknown> | null;
  billingAddress?: Record<string, unknown> | null;
  customerJourneySummary?: {
    firstVisit?: {
      landingPage?: string | null;
      referrerUrl?: string | null;
      source?: string | null;
      utmParameters?: { source?: string | null; medium?: string | null; campaign?: string | null } | null;
    } | null;
  } | null;
};

const amount = (m: Money) => m?.shopMoney.amount ?? "0";

/** One GraphQL order node → the order webhook's JSON shape. */
export function graphqlOrderToWebhookPayload(o: Gql): Record<string, unknown> {
  const ship = o.shippingAddress;
  const bill = o.billingAddress;
  const visit = o.customerJourneySummary?.firstVisit;
  return {
    id: fromGid(o.id),
    name: o.name,
    email: o.email ?? null,
    phone: o.phone ?? null,
    created_at: o.createdAt,
    processed_at: o.processedAt ?? null,
    cancelled_at: o.cancelledAt ?? null,
    cancel_reason: typeof o.cancelReason === "string" ? o.cancelReason.toLowerCase() : null,
    financial_status: typeof o.displayFinancialStatus === "string" ? o.displayFinancialStatus.toLowerCase() : null,
    test: Boolean(o.test),
    currency: o.currencyCode ?? "USD",
    subtotal_price: amount(o.subtotalPriceSet as Money),
    total_discounts: amount(o.totalDiscountsSet as Money),
    total_tax: amount(o.totalTaxSet as Money),
    total_price: amount(o.totalPriceSet as Money),
    total_shipping_price_set: { shop_money: { amount: amount(o.totalShippingPriceSet as Money) } },
    tags: Array.isArray(o.tags) ? o.tags.join(", ") : null,
    source_name: typeof o.sourceName === "string" ? o.sourceName : null,
    landing_site: visit?.landingPage ?? null,
    referring_site: visit?.referrerUrl ?? null,
    utm_source: visit?.utmParameters?.source ?? null,
    utm_medium: visit?.utmParameters?.medium ?? null,
    utm_campaign: visit?.utmParameters?.campaign ?? null,
    /** Shopify's own label for the first visit ("Google", "Facebook", "direct"). Not a webhook field. */
    first_visit_source: visit?.source ?? null,
    customer: o.customer
      ? {
          id: fromGid(o.customer.id),
          email: o.customer.email ?? null,
          first_name: o.customer.firstName ?? null,
          last_name: o.customer.lastName ?? null,
          phone: o.customer.phone ?? null,
          sms_marketing_consent: { state: o.customer.smsMarketingConsent?.marketingState?.toLowerCase() ?? null },
        }
      : null,
    shipping_address: ship
      ? {
          first_name: ship.firstName ?? null,
          last_name: ship.lastName ?? null,
          address1: ship.address1 ?? null,
          address2: ship.address2 ?? null,
          city: ship.city ?? null,
          province_code: ship.provinceCode ?? null,
          province: ship.province ?? null,
          zip: ship.zip ?? null,
          country_code: ship.countryCodeV2 ?? null,
          phone: ship.phone ?? null,
        }
      : null,
    billing_address: bill ? { first_name: bill.firstName ?? null, last_name: bill.lastName ?? null, phone: bill.phone ?? null } : null,
    line_items: o.lineItems.nodes.map((li) => ({
      id: fromGid(li.id),
      variant_id: li.variant ? fromGid(li.variant.id) : null,
      product_id: li.product ? fromGid(li.product.id) : null,
      sku: li.sku ?? null,
      title: li.title,
      quantity: li.quantity,
      price: amount(li.originalUnitPriceSet),
      requires_shipping: li.requiresShipping ?? true,
      properties: (li.customAttributes ?? []).map((a) => ({ name: a.key, value: a.value })),
    })),
  };
}

type OrdersApi = { shopDomain: string; accessToken: string; apiVersion?: string; fetchImpl?: typeof fetch };

/**
 * Pages of orders created in [from, to), oldest first, as webhook-shaped
 * payloads. Plain dates (YYYY-MM-DD) are read in the shop's time zone, as in
 * the Shopify admin search.
 */
export async function* pageOrdersCreatedBetween(opts: OrdersApi, from: string, to: string): AsyncGenerator<Record<string, unknown>[]> {
  let after: string | null = null;
  do {
    const res = await (opts.fetchImpl ?? fetch)(`https://${opts.shopDomain}/admin/api/${opts.apiVersion ?? SHOPIFY_API_VERSION}/graphql.json`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-shopify-access-token": opts.accessToken },
      body: JSON.stringify({ query: ORDERS_CREATED_QUERY, variables: { query: `created_at:>='${from}' created_at:<'${to}'`, after } }),
    });
    if (res.status === 401 || res.status === 403) {
      throw new ShopifyPayloadError("Shopify rejected the Admin API token. Check it has the read_orders and read_customers scopes.");
    }
    if (!res.ok) throw new Error(`Shopify Admin API returned ${res.status}`);
    const json = (await res.json()) as {
      data?: { orders?: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: Gql[] } };
      errors?: { message: string }[];
    };
    if (json.errors?.length) throw new ShopifyPayloadError(`Shopify: ${[...new Set(json.errors.map((e) => e.message))].join(" ")}`);
    const page = json.data?.orders;
    if (!page) throw new ShopifyPayloadError("Shopify returned no orders data.");
    yield page.nodes.map(graphqlOrderToWebhookPayload);
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after);
}

/** Every order created in [from, to) (see `pageOrdersCreatedBetween`), up to `maxOrders`. */
export async function fetchOrdersCreatedBetween(opts: OrdersApi & { maxOrders?: number }, from: string, to: string): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  const max = opts.maxOrders ?? 2000;
  for await (const page of pageOrdersCreatedBetween(opts, from, to)) {
    out.push(...page);
    if (out.length >= max) break;
  }
  return out;
}
