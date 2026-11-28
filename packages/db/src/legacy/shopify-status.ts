/**
 * Where each Shopify order stands, from the Shopify Admin API. The old app
 * never recorded shipping (every order says "placed"), so Shopify is the only
 * place that knows which imported orders still have kits waiting to ship.
 *
 * Read-only: needs the read_orders scope. Without read_all_orders Shopify
 * only returns the last 60 days, which covers every order still in flight.
 */

export type ShopifyOrderState = "open" | "fulfilled" | "cancelled";

/** Shopify's displayFulfillmentStatus (+ cancelledAt) as our order status. */
export function shopifyOrderState(displayFulfillmentStatus: string | null | undefined, cancelledAt: string | null | undefined): ShopifyOrderState {
  if (cancelledAt) return "cancelled";
  // FULFILLED is done; RESTOCKED means the items came back, so nothing is left to ship.
  if (displayFulfillmentStatus === "FULFILLED" || displayFulfillmentStatus === "RESTOCKED") return "fulfilled";
  // UNFULFILLED, PARTIALLY_FULFILLED, IN_PROGRESS, ON_HOLD, OPEN, PENDING_FULFILLMENT, SCHEDULED, REQUEST_DECLINED
  return "open";
}

const ORDERS_QUERY = /* GraphQL */ `
  query OrderStates($cursor: String, $query: String) {
    orders(first: 250, after: $cursor, query: $query) {
      pageInfo { hasNextPage endCursor }
      nodes { id displayFulfillmentStatus cancelledAt }
    }
  }
`;

interface ShopifyAccess {
  shopDomain: string;
  clientId?: string;
  clientSecret?: string;
  accessToken?: string;
  apiVersion?: string;
  fetchImpl?: typeof fetch;
}

async function token(o: ShopifyAccess, f: typeof fetch): Promise<string> {
  if (o.accessToken) return o.accessToken;
  const res = await f(`https://${o.shopDomain}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: o.clientId!, client_secret: o.clientSecret! }),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string };
  if (!res.ok || !json.access_token) throw new Error(`Shopify didn't issue an Admin API token (HTTP ${res.status}).`);
  return json.access_token;
}

/** State of every Shopify order created since `since`, by numeric Shopify order id. */
export async function fetchShopifyOrderStates(o: ShopifyAccess, since: Date): Promise<Map<string, ShopifyOrderState>> {
  const f = o.fetchImpl ?? fetch;
  const accessToken = await token(o, f);
  const states = new Map<string, ShopifyOrderState>();
  let cursor: string | null = null;
  do {
    const res = await f(`https://${o.shopDomain}/admin/api/${o.apiVersion ?? "2026-07"}/graphql.json`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-shopify-access-token": accessToken },
      body: JSON.stringify({ query: ORDERS_QUERY, variables: { cursor, query: `created_at:>=${since.toISOString().slice(0, 10)}` } }),
    });
    if (!res.ok) throw new Error(`Shopify Admin API returned ${res.status}`);
    const json = (await res.json()) as {
      data?: { orders: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: { id: string; displayFulfillmentStatus: string; cancelledAt: string | null }[] } };
      errors?: { message: string }[];
    };
    if (json.errors?.length || !json.data) throw new Error(`Shopify: ${json.errors?.map((e) => e.message).join("; ") ?? "no data"}`);
    for (const n of json.data.orders.nodes) states.set(n.id.slice(n.id.lastIndexOf("/") + 1), shopifyOrderState(n.displayFulfillmentStatus, n.cancelledAt));
    cursor = json.data.orders.pageInfo.hasNextPage ? json.data.orders.pageInfo.endCursor : null;
  } while (cursor);
  return states;
}
