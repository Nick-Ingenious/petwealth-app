/**
 * The store's variants and subscription plans, looked up by SKU at runtime (never hard-coded ids),
 * plus the $0 draft order the app makes for a member's month 6 kit.
 *
 * Two ways to read the catalog, same result shape:
 * - Admin GraphQL (needs read_products): `productVariants` by SKU with their selling plan groups.
 * - The storefront's public product JSON (`/products/<handle>.js`), for apps without Admin API
 *   keys (the customer portal, previews). Variants are still matched by SKU inside it.
 */
import { z } from "zod";
import { fromGid, SHOPIFY_API_VERSION } from "./fulfillment";
import { ShopifyPayloadError } from "./order";

export interface StoreSellingPlan {
  id: string;
  name: string;
  /** The plan's group, which is what the store calls the plan ("Complete yearly"). */
  groupName: string;
}

export interface StoreVariant {
  sku: string;
  variantId: string;
  productId: string;
  priceCents: number;
  available: boolean;
  sellingPlans: StoreSellingPlan[];
}

/** By upper-cased SKU. */
export type StoreCatalog = Map<string, StoreVariant>;

export type ShopifyAdminApi = { shopDomain: string; accessToken: string; apiVersion?: string; fetchImpl?: typeof fetch };
type Api = ShopifyAdminApi;

export async function adminGraphql<T>(api: Api, query: string, variables: Record<string, unknown>, scopeHint: string): Promise<T> {
  const res = await (api.fetchImpl ?? fetch)(`https://${api.shopDomain}/admin/api/${api.apiVersion ?? SHOPIFY_API_VERSION}/graphql.json`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-shopify-access-token": api.accessToken },
    body: JSON.stringify({ query, variables }),
  });
  if (res.status === 401 || res.status === 403) throw new ShopifyPayloadError(`Shopify rejected the Admin API token. Check the app has the ${scopeHint} scope.`);
  if (!res.ok) throw new Error(`Shopify Admin API returned ${res.status}`);
  const json = (await res.json()) as { data?: T; errors?: { message: string; extensions?: { code?: string } }[] };
  if (json.errors?.length) {
    const denied = json.errors.some((e) => e.extensions?.code === "ACCESS_DENIED" || /access denied/i.test(e.message));
    throw new ShopifyPayloadError(
      denied ? `Shopify denied access. The app needs the ${scopeHint} scope.` : `Shopify: ${[...new Set(json.errors.map((e) => e.message))].join(" ")}`,
    );
  }
  if (!json.data) throw new ShopifyPayloadError("Shopify returned no data.");
  return json.data;
}

const toCents = (v: string | number | null | undefined) => Math.round(Number(v ?? 0) * 100);

// ── Admin API ──────────────────────────────────────────────────────────

export const VARIANTS_BY_SKU_QUERY = /* GraphQL */ `
  query VariantsBySku($query: String!) {
    productVariants(first: 50, query: $query) {
      nodes {
        id
        sku
        price
        availableForSale
        product { id }
        sellingPlanGroups(first: 10) {
          nodes { name sellingPlans(first: 10) { nodes { id name } } }
        }
      }
    }
  }
`;

type GqlVariant = {
  id: string;
  sku: string | null;
  price: string;
  availableForSale: boolean;
  product: { id: string };
  sellingPlanGroups?: { nodes: { name: string; sellingPlans: { nodes: { id: string; name: string }[] } }[] } | null;
};

/** Variants with these SKUs, with their subscription plans (Admin API, read_products). */
export async function fetchAdminVariantsBySku(api: Api, skus: string[]): Promise<StoreCatalog> {
  const out: StoreCatalog = new Map();
  for (let i = 0; i < skus.length; i += 20) {
    const chunk = skus.slice(i, i + 20);
    const data = await adminGraphql<{ productVariants: { nodes: GqlVariant[] } }>(
      api,
      VARIANTS_BY_SKU_QUERY,
      { query: chunk.map((s) => `sku:'${s.replace(/'/g, "")}'`).join(" OR ") },
      "read_products",
    );
    for (const v of data.productVariants.nodes) {
      if (!v.sku) continue;
      out.set(v.sku.toUpperCase(), {
        sku: v.sku,
        variantId: fromGid(v.id),
        productId: fromGid(v.product.id),
        priceCents: toCents(v.price),
        available: v.availableForSale,
        sellingPlans: (v.sellingPlanGroups?.nodes ?? []).flatMap((g) =>
          g.sellingPlans.nodes.map((p) => ({ id: fromGid(p.id), name: p.name, groupName: g.name })),
        ),
      });
    }
  }
  return out;
}

// ── Storefront product JSON ────────────────────────────────────────────

const storefrontProductSchema = z.object({
  id: z.union([z.number(), z.string()]).transform(String),
  variants: z.array(
    z.object({
      id: z.union([z.number(), z.string()]).transform(String),
      sku: z.string().nullish(),
      price: z.union([z.number(), z.string()]).transform(Number),
      available: z.boolean().nullish(),
      selling_plan_allocations: z.array(z.object({ selling_plan_id: z.union([z.number(), z.string()]).transform(String) })).nullish(),
    }),
  ),
  selling_plan_groups: z
    .array(z.object({ name: z.string(), selling_plans: z.array(z.object({ id: z.union([z.number(), z.string()]).transform(String), name: z.string() })) }))
    .nullish(),
});

/** One storefront product JSON (`/products/<handle>.js`, prices in cents) into catalog entries. */
export function parseStorefrontProduct(json: unknown): StoreVariant[] {
  const p = storefrontProductSchema.parse(json);
  const plans = (p.selling_plan_groups ?? []).flatMap((g) => g.selling_plans.map((sp) => ({ id: sp.id, name: sp.name, groupName: g.name })));
  return p.variants
    .filter((v) => v.sku)
    .map((v) => {
      const allocated = new Set((v.selling_plan_allocations ?? []).map((a) => a.selling_plan_id));
      return {
        sku: v.sku!,
        variantId: v.id,
        productId: p.id,
        priceCents: Math.round(v.price),
        available: v.available ?? true,
        // Older themes leave allocations out; then every plan on the product applies.
        sellingPlans: allocated.size ? plans.filter((sp) => allocated.has(sp.id)) : plans,
      };
    });
}

/** Read these products from the public storefront and index their variants by SKU. */
export async function fetchStorefrontCatalog(opts: { storefrontUrl: string; handles: string[]; fetchImpl?: typeof fetch; retryDelayMs?: number }): Promise<StoreCatalog> {
  const out: StoreCatalog = new Map();
  const base = opts.storefrontUrl.replace(/\/+$/, "");
  const doFetch = opts.fetchImpl ?? fetch;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // The storefront rate-limits bursts (HTTP 429), so a few at a time, retrying a 429 twice.
  const one = async (h: string) => {
    for (let attempt = 0; ; attempt++) {
      const res = await doFetch(`${base}/products/${encodeURIComponent(h)}.js`, { headers: { accept: "application/json" } });
      if (res.status === 429 && attempt < 2) {
        const after = Number(res.headers.get("retry-after"));
        await wait(Math.min(Number.isFinite(after) && after > 0 ? after * 1000 : (opts.retryDelayMs ?? 500) * (attempt + 1), 2000));
        continue;
      }
      if (!res.ok) throw new Error(`${h}: HTTP ${res.status}`);
      return parseStorefrontProduct(await res.json());
    }
  };
  const results: PromiseSettledResult<StoreVariant[]>[] = [];
  for (let i = 0; i < opts.handles.length; i += 3) {
    results.push(...(await Promise.allSettled(opts.handles.slice(i, i + 3).map(one))));
  }
  for (const r of results) if (r.status === "fulfilled") for (const v of r.value) out.set(v.sku.toUpperCase(), v);
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length === results.length) throw new ShopifyPayloadError(`Couldn't read the store's products (${String((failed[0] as PromiseRejectedResult).reason)}).`);
  return out;
}

/** The plan in this group ("Complete yearly"), case-insensitive. */
export function findSellingPlan(v: StoreVariant | undefined, groupName: string): StoreSellingPlan | null {
  return v?.sellingPlans.find((p) => p.groupName.trim().toLowerCase() === groupName.trim().toLowerCase()) ?? null;
}

// ── Draft orders (write_draft_orders) ──────────────────────────────────

export interface DraftOrderInput {
  /** Finds an earlier attempt, so a retry never makes a second order. */
  idempotencyTag: string;
  tags: string[];
  note: string;
  email: string;
  shopifyCustomerId: string | null;
  shippingAddress: {
    firstName: string | null;
    lastName: string | null;
    address1: string;
    address2: string | null;
    city: string;
    provinceCode: string;
    zip: string;
    countryCode: string;
  };
  variantId: string;
  /** Line item properties (custom attributes), e.g. `_pet_id`. */
  attributes: Record<string, string>;
}

export interface CompletedDraftOrder {
  draftOrderId: string;
  orderId: string;
  orderName: string | null;
  /** True when an earlier run had already made it. */
  existing: boolean;
}

const FIND_DRAFT = /* GraphQL */ `
  query FindDraft($query: String!) {
    draftOrders(first: 1, query: $query) { nodes { id status order { id name } } }
  }
`;
const CREATE_DRAFT = /* GraphQL */ `
  mutation CreateDraft($input: DraftOrderInput!) {
    draftOrderCreate(input: $input) { draftOrder { id } userErrors { field message } }
  }
`;
const COMPLETE_DRAFT = /* GraphQL */ `
  mutation CompleteDraft($id: ID!) {
    draftOrderComplete(id: $id) { draftOrder { id status order { id name } } userErrors { field message } }
  }
`;

type DraftNode = { id: string; status: string; order: { id: string; name: string } | null };

const userErrors = (errs: { field?: string[] | null; message: string }[] | undefined) => {
  if (errs?.length) throw new ShopifyPayloadError(`Shopify: ${errs.map((e) => e.message).join(" ")}`);
};

/**
 * Create a free (100% off, free shipping) one-line draft order and complete it into a real order.
 * Idempotent: an earlier draft with the same tag is reused, and completed if it wasn't.
 */
export async function createFreeOrderFromDraft(api: Api, input: DraftOrderInput): Promise<CompletedDraftOrder> {
  const scope = "write_draft_orders";
  const found = await adminGraphql<{ draftOrders: { nodes: DraftNode[] } }>(api, FIND_DRAFT, { query: `tag:'${input.idempotencyTag}'` }, scope);
  let draft = found.draftOrders.nodes[0];
  const existing = Boolean(draft);
  if (!draft) {
    const created = await adminGraphql<{ draftOrderCreate: { draftOrder: { id: string } | null; userErrors: { field?: string[]; message: string }[] } }>(
      api,
      CREATE_DRAFT,
      {
        input: {
          email: input.email,
          ...(input.shopifyCustomerId ? { purchasingEntity: { customerId: `gid://shopify/Customer/${input.shopifyCustomerId}` } } : {}),
          note: input.note,
          tags: [...new Set([...input.tags, input.idempotencyTag])],
          shippingAddress: input.shippingAddress,
          shippingLine: { title: "Free shipping", priceWithCurrency: { amount: "0.00", currencyCode: "USD" } },
          lineItems: [
            {
              variantId: `gid://shopify/ProductVariant/${input.variantId}`,
              quantity: 1,
              appliedDiscount: { value: 100, valueType: "PERCENTAGE", title: "Included with membership" },
              customAttributes: Object.entries(input.attributes).map(([key, value]) => ({ key, value })),
            },
          ],
        },
      },
      scope,
    );
    userErrors(created.draftOrderCreate.userErrors);
    if (!created.draftOrderCreate.draftOrder) throw new ShopifyPayloadError("Shopify didn't return the draft order.");
    draft = { id: created.draftOrderCreate.draftOrder.id, status: "OPEN", order: null };
  }
  if (!draft.order) {
    const done = await adminGraphql<{ draftOrderComplete: { draftOrder: DraftNode | null; userErrors: { field?: string[]; message: string }[] } }>(
      api,
      COMPLETE_DRAFT,
      { id: draft.id },
      scope,
    );
    userErrors(done.draftOrderComplete.userErrors);
    draft = done.draftOrderComplete.draftOrder ?? draft;
  }
  if (!draft.order) throw new ShopifyPayloadError("Shopify didn't complete the draft order.");
  return { draftOrderId: fromGid(draft.id), orderId: fromGid(draft.order.id), orderName: draft.order.name, existing };
}

// ── Access scopes ──────────────────────────────────────────────────────

/** The scopes this token has (`/admin/oauth/access_scopes.json`). */
export async function fetchAccessScopes(api: Api): Promise<string[]> {
  const res = await (api.fetchImpl ?? fetch)(`https://${api.shopDomain}/admin/oauth/access_scopes.json`, {
    headers: { "x-shopify-access-token": api.accessToken },
  });
  if (!res.ok) throw new Error(`Shopify returned ${res.status} for access scopes`);
  const json = (await res.json()) as { access_scopes?: { handle: string }[] };
  return (json.access_scopes ?? []).map((s) => s.handle);
}

// ── Subscription contract webhooks ─────────────────────────────────────

const contractSchema = z.object({
  id: z.union([z.number(), z.string()]).transform(String),
  status: z.string().nullish(),
  origin_order_id: z.union([z.number(), z.string()]).nullish().transform((v) => (v == null ? null : String(v))),
  admin_graphql_api_origin_order_id: z.string().nullish(),
});

export interface NormalizedSubscriptionContract {
  contractId: string;
  /** active, paused, cancelled, expired, failed (lower-cased). */
  status: string;
  originOrderId: string | null;
}

/** `subscription_contracts/*` webhook payload. */
export function normalizeSubscriptionContract(payload: unknown): NormalizedSubscriptionContract {
  const parsed = contractSchema.safeParse(payload);
  if (!parsed.success) throw new ShopifyPayloadError(`Unrecognised subscription contract payload: ${z.prettifyError(parsed.error)}`);
  const c = parsed.data;
  return {
    contractId: c.id,
    status: (c.status ?? "").toLowerCase(),
    originOrderId: c.origin_order_id ?? (c.admin_graphql_api_origin_order_id ? fromGid(c.admin_graphql_api_origin_order_id) : null),
  };
}
