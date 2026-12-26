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

/** Who's buying, to fill in checkout. US addresses only, like the rest of the app. */
export interface CheckoutBuyer {
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  address?: { line1: string; line2?: string | null; city: string; region: string; postalCode: string } | null;
}

export interface CheckoutOptions {
  buyer?: CheckoutBuyer;
  /**
   * Turn off the store's analytics and ad pixels for this checkout. Shopify carries the choice in
   * the checkout URL (`_cs`), so never edit the URL it returns.
   */
  noTracking?: boolean;
}

const NO_TRACKING = "@inContext(visitorConsent: { analytics: false, marketing: false, saleOfData: false, preferences: true })";

const cartCreate = (noTracking: boolean) => /* GraphQL */ `
  mutation CartCreate($input: CartInput!) ${noTracking ? NO_TRACKING : ""} {
    cartCreate(input: $input) { cart { checkoutUrl } userErrors { field message } }
  }
`;

function buyerInput(b: CheckoutBuyer) {
  return {
    buyerIdentity: { email: b.email, countryCode: "US" },
    ...(b.address
      ? {
          delivery: {
            addresses: [
              {
                selected: true,
                oneTimeUse: true,
                address: {
                  deliveryAddress: {
                    ...(b.firstName ? { firstName: b.firstName } : {}),
                    ...(b.lastName ? { lastName: b.lastName } : {}),
                    ...(b.phone ? { phone: b.phone } : {}),
                    address1: b.address.line1,
                    ...(b.address.line2 ? { address2: b.address.line2 } : {}),
                    city: b.address.city,
                    provinceCode: b.address.region,
                    zip: b.address.postalCode,
                    countryCode: "US",
                  },
                },
              },
            ],
          },
        }
      : {}),
  };
}

/** Make a cart with just `line` and return its checkout URL. */
export async function createCheckoutUrl(
  o: { storefrontUrl: string; apiVersion?: string; fetchImpl?: typeof fetch },
  line: StorefrontCartLine,
  opts: CheckoutOptions = {},
): Promise<string> {
  const res = await (o.fetchImpl ?? fetch)(`${o.storefrontUrl.replace(/\/+$/, "")}/api/${o.apiVersion ?? SHOPIFY_API_VERSION}/graphql.json`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      query: cartCreate(opts.noTracking ?? false),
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
          ...(opts.buyer ? buyerInput(opts.buyer) : {}),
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
