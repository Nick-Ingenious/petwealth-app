export * from "./catalog";
export * from "./discounts";
export * from "./storefront-cart";
export * from "./fulfillment";
export * from "./order";
export * from "./orders-query";
export * from "./verify";

/** Webhook topics we subscribe to. Register exactly these in Shopify. */
export const SHOPIFY_TOPICS = [
  "orders/create",
  "orders/paid",
  "orders/updated",
  "orders/cancelled",
  "fulfillments/create",
  "fulfillments/update",
  // Memberships: only delivered where Shopify lets this app see the Subscriptions app's contracts.
  "subscription_contracts/create",
  "subscription_contracts/update",
  "subscription_contracts/cancel",
] as const;
export type ShopifyTopic = (typeof SHOPIFY_TOPICS)[number];
export const isShopifyTopic = (t: string | null): t is ShopifyTopic => (SHOPIFY_TOPICS as readonly string[]).includes(t ?? "");
