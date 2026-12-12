/**
 * Sales channels for the Revenue report, and how an order is assigned to one.
 *
 * The channels match the revenue plan's lines. Direct-to-consumer covers the
 * Shopify store (and Pawp, the affiliate); everything else is wholesale.
 * Plan targets live in the database, never here, because the repo is public.
 */

export const SALES_CHANNELS = [
  "dtc",
  "pawp",
  "kennel_connection",
  "retail",
  "vet",
  "independents",
] as const;
export type SalesChannel = (typeof SALES_CHANNELS)[number];

export type SalesSegment = "dtc" | "wholesale";

export const SALES_CHANNEL_INFO: Record<
  SalesChannel,
  { label: string; segment: SalesSegment; note: string }
> = {
  dtc: { label: "Direct to consumer", segment: "dtc", note: "Shopify store" },
  pawp: { label: "Pawp", segment: "dtc", note: "Affiliate" },
  kennel_connection: { label: "Kennel Connection", segment: "wholesale", note: "Partner" },
  retail: {
    label: "Retail national accounts",
    segment: "wholesale",
    note: "Chewy and other national retailers",
  },
  vet: { label: "Veterinary partnerships", segment: "wholesale", note: "Sold at wholesale" },
  independents: {
    label: "Independents / small business",
    segment: "wholesale",
    note: "Faire and independent shops",
  },
};

export const isSalesChannel = (v: unknown): v is SalesChannel =>
  typeof v === "string" && (SALES_CHANNELS as readonly string[]).includes(v);

/** Shopify tags that mark an order as wholesale (Faire orders arrive tagged "Wholesale"). */
const WHOLESALE_TAGS = new Set(["wholesale", "faire"]);

/** Shopify's comma-separated tags string → trimmed, de-duplicated tags. */
export function parseShopifyTags(tags: string | null | undefined): string[] {
  if (!tags) return [];
  return [
    ...new Set(
      tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ];
}

/**
 * The sales channel an order counts towards.
 *
 * - A wholesale order entered by staff takes its account's channel.
 * - A Shopify order tagged Wholesale (or placed through Faire) is an independent shop.
 * - A Shopify order tagged Pawp is Pawp.
 * - Everything else is the direct-to-consumer store.
 */
export function salesChannelFor(o: {
  source: string;
  shopifyTags?: readonly string[] | null;
  shopifySourceName?: string | null;
  accountChannel?: SalesChannel | null;
}): SalesChannel {
  if (o.source === "wholesale") return o.accountChannel ?? "independents";
  const tags = (o.shopifyTags ?? []).map((t) => t.toLowerCase());
  if (tags.some((t) => WHOLESALE_TAGS.has(t)) || o.shopifySourceName?.toLowerCase() === "faire")
    return "independents";
  if (tags.includes("pawp")) return "pawp";
  return "dtc";
}

/** Plan to date: the month's plan prorated to the days elapsed, so a partial month compares like with like. */
export const planToDate = (planCents: number, daysElapsed: number, daysInMonth: number) =>
  daysInMonth > 0 ? Math.round((planCents * Math.min(daysElapsed, daysInMonth)) / daysInMonth) : 0;

/** On plan at 100% or more, close at 85% or more, otherwise behind. */
export type PlanStatus = "ahead" | "close" | "behind" | "no_plan";
export function planStatus(actualCents: number, targetCents: number): PlanStatus {
  if (targetCents <= 0) return "no_plan";
  const r = actualCents / targetCents;
  return r >= 1 ? "ahead" : r >= 0.85 ? "close" : "behind";
}
