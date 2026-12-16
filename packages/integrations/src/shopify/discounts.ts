/**
 * Refer a friend's Shopify discount codes (Admin GraphQL, needs `write_discounts`, and
 * `read_discounts` to find one again):
 * - a customer's referral code: a percentage off, once per customer, kits and a membership's first
 *   year. Open to everyone at checkout: Shopify only applies segment-limited codes to signed-in
 *   customers, and a referred friend usually has no account yet. "First order only" is enforced
 *   on our side instead: the referrer is rewarded only for a friend's first order;
 * - a referrer's reward: a single-use fixed amount off.
 */
import { adminGraphql, type ShopifyAdminApi } from "./catalog";
import { ShopifyPayloadError } from "./order";

const SCOPE = "write_discounts";

type UserError = { field?: string[] | null; code?: string | null; message: string };

function check(errs: UserError[] | undefined) {
  if (errs?.length) throw new ShopifyPayloadError(`Shopify: ${errs.map((e) => e.message).join(" ")}`);
}

const CREATE_CODE = /* GraphQL */ `
  mutation CreateCode($input: DiscountCodeBasicInput!) {
    discountCodeBasicCreate(basicCodeDiscount: $input) { codeDiscountNode { id } userErrors { field code message } }
  }
`;

async function createBasicCode(api: ShopifyAdminApi, input: Record<string, unknown>): Promise<string> {
  const res = await adminGraphql<{ discountCodeBasicCreate: { codeDiscountNode: { id: string } | null; userErrors: UserError[] } }>(api, CREATE_CODE, { input }, SCOPE);
  check(res.discountCodeBasicCreate.userErrors);
  if (!res.discountCodeBasicCreate.codeDiscountNode) throw new ShopifyPayloadError("Shopify didn't return the discount.");
  return res.discountCodeBasicCreate.codeDiscountNode.id;
}

/**
 * A customer's referral code: `percent` off, once per customer, on one-time purchases and a
 * subscription's first billing cycle. Returns its id.
 */
export function createReferralDiscount(api: ShopifyAdminApi, d: { code: string; percent: number; startsAt: Date }): Promise<string> {
  return createBasicCode(api, {
    title: `Referral ${d.code}`,
    code: d.code,
    startsAt: d.startsAt.toISOString(),
    context: { all: "ALL" },
    customerGets: { value: { percentage: d.percent / 100 }, items: { all: true }, appliesOnOneTimePurchase: true, appliesOnSubscription: true },
    recurringCycleLimit: 1,
    appliesOncePerCustomer: true,
    combinesWith: { orderDiscounts: false, productDiscounts: false, shippingDiscounts: true },
  });
}

/** A referrer's reward: `cents` off one order, usable once. Returns its id. */
export function createRewardDiscount(api: ShopifyAdminApi, d: { code: string; cents: number; startsAt: Date }): Promise<string> {
  return createBasicCode(api, {
    title: `Referral reward ${d.code}`,
    code: d.code,
    startsAt: d.startsAt.toISOString(),
    context: { all: "ALL" },
    customerGets: {
      value: { discountAmount: { amount: (d.cents / 100).toFixed(2), appliesOnEachItem: false } },
      items: { all: true },
      appliesOnOneTimePurchase: true,
      appliesOnSubscription: true,
    },
    recurringCycleLimit: 1,
    usageLimit: 1,
    appliesOncePerCustomer: true,
    combinesWith: { orderDiscounts: false, productDiscounts: false, shippingDiscounts: true },
  });
}

const FIND_CODE = /* GraphQL */ `
  query FindCode($code: String!) {
    codeDiscountNodeByCode(code: $code) { id }
  }
`;

/** The discount that owns `code`, if Shopify has one: lets a retry pick up a code made before a crash. */
export async function findDiscountIdByCode(api: ShopifyAdminApi, code: string): Promise<string | null> {
  const res = await adminGraphql<{ codeDiscountNodeByCode: { id: string } | null }>(api, FIND_CODE, { code }, "read_discounts");
  return res.codeDiscountNodeByCode?.id ?? null;
}
