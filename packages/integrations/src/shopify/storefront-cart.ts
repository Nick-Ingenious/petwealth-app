/**
 * A fresh Shopify cart for one checkout (Storefront API, tokenless: carts need no token).
 *
 * The store's `/cart/add` adds to whatever the browser's cart already holds, so a buyer who once
 * picked a membership and later a kit landed on a checkout with both, and checkout can't remove
 * lines. A new cart per checkout holds exactly what they chose, with the selling plan and hidden
 * line properties (`_pet_id`) that cart permalinks can't carry.
 */
import { SHOPIFY_API_VERSION } from "./fulfillment";
import { ShopifyPayloadError } from "./order";

export interface StorefrontCartLine {
  variantId: string;
  sellingPlanId: string | null;
  /** Line item properties; names starting with "_" are hidden from the buyer. */
  attributes: Record<string, string>;
}

const CART_CREATE = /* GraphQL */ `
  mutation CartCreate($input: CartInput!) {
    cartCreate(input: $input) { cart { checkoutUrl } userErrors { field message } }
  }
`;

/** Make a cart with just `line` and return its checkout URL. */
export async function createCheckoutUrl(
  o: { storefrontUrl: string; apiVersion?: string; fetchImpl?: typeof fetch },
  line: StorefrontCartLine,
): Promise<string> {
  const res = await (o.fetchImpl ?? fetch)(`${o.storefrontUrl.replace(/\/+$/, "")}/api/${o.apiVersion ?? SHOPIFY_API_VERSION}/graphql.json`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      query: CART_CREATE,
      variables: {
        input: {
          lines: [
            {
              merchandiseId: `gid://shopify/ProductVariant/${line.variantId}`,
              quantity: 1,
              ...(line.sellingPlanId ? { sellingPlanId: `gid://shopify/SellingPlan/${line.sellingPlanId}` } : {}),
              attributes: Object.entries(line.attributes).map(([key, value]) => ({ key, value })),
            },
          ],
        },
      },
    }),
  });
  if (!res.ok) throw new Error(`Shopify Storefront API returned ${res.status}`);
  const json = (await res.json()) as {
    data?: { cartCreate?: { cart: { checkoutUrl: string } | null; userErrors: { message: string }[] } };
    errors?: { message: string }[];
  };
  if (json.errors?.length) throw new ShopifyPayloadError(`Shopify: ${json.errors.map((e) => e.message).join(" ")}`);
  const out = json.data?.cartCreate;
  if (out?.userErrors.length) throw new ShopifyPayloadError(`Shopify: ${out.userErrors.map((e) => e.message).join(" ")}`);
  if (!out?.cart?.checkoutUrl) throw new ShopifyPayloadError("Shopify didn't return a checkout.");
  return out.cart.checkoutUrl;
}
