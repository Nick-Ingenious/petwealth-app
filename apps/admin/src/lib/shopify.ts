import "server-only";
import type { ShopifyIntakeOptions } from "@petwealth/api";

/** Same rules for webhook orders and synced orders. */
export function shopifyIntakeOptions(): ShopifyIntakeOptions {
  return {
    acceptTestOrders: process.env.SHOPIFY_ACCEPT_TEST_ORDERS
      ? process.env.SHOPIFY_ACCEPT_TEST_ORDERS === "true"
      : process.env.VERCEL_ENV !== "production",
    smsConsentMode: process.env.SHOPIFY_SMS_CONSENT_MODE === "checkout_phone" ? "checkout_phone" : "marketing_consent",
  };
}
