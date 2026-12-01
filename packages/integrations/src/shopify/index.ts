export * from "./fulfillment";
export * from "./order";
export * from "./orders-query";
export * from "./verify";

/** Webhook topics we subscribe to. Register exactly these in Shopify. */
export const SHOPIFY_TOPICS = ["orders/create", "orders/paid", "orders/updated", "orders/cancelled", "fulfillments/create", "fulfillments/update"] as const;
export type ShopifyTopic = (typeof SHOPIFY_TOPICS)[number];
export const isShopifyTopic = (t: string | null): t is ShopifyTopic => (SHOPIFY_TOPICS as readonly string[]).includes(t ?? "");
