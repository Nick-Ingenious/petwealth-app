import { describe, expect, it } from "vitest";
import { normalizeShopifyOrder } from "./order";
import { fetchOrdersCreatedBetween, graphqlOrderToWebhookPayload, ORDERS_CREATED_QUERY, pageOrdersCreatedBetween } from "./orders-query";

type FirstVisit = { landingPage?: string | null; referrerUrl?: string | null; source?: string | null; utmParameters?: { source?: string | null; medium?: string | null; campaign?: string | null } | null };

function node(id: number, firstVisit?: FirstVisit | null) {
  return {
    id: `gid://shopify/Order/${id}`,
    name: `#${id}`,
    email: "jordan@example.com",
    phone: null,
    createdAt: "2026-11-12T15:00:00Z",
    processedAt: "2026-11-12T15:00:00Z",
    cancelledAt: null,
    cancelReason: null,
    test: false,
    displayFinancialStatus: "PAID",
    currencyCode: "USD",
    subtotalPriceSet: { shopMoney: { amount: "99.00" } },
    totalDiscountsSet: { shopMoney: { amount: "0.00" } },
    totalTaxSet: { shopMoney: { amount: "0.00" } },
    totalPriceSet: { shopMoney: { amount: "99.00" } },
    totalShippingPriceSet: { shopMoney: { amount: "0.00" } },
    shippingAddress: null,
    billingAddress: null,
    customerJourneySummary: firstVisit === undefined ? undefined : { firstVisit },
    lineItems: { nodes: [{ id: "gid://shopify/LineItem/1", sku: "DFEC", title: "Dog Fecal Kit", quantity: 1, requiresShipping: true, originalUnitPriceSet: { shopMoney: { amount: "99.00" } } }] },
  };
}

const attribution = (n: ReturnType<typeof node>) => normalizeShopifyOrder(graphqlOrderToWebhookPayload(n)).attribution;

describe("graphqlOrderToWebhookPayload tags", () => {
  it("joins GraphQL tags into the webhook's comma-separated string", () => {
    const o = normalizeShopifyOrder(
      graphqlOrderToWebhookPayload({
        ...node(9),
        tags: ["Wholesale", "Faire"],
        sourceName: "faire",
      }),
    );
    expect(o).toMatchObject({ tags: ["Wholesale", "Faire"], sourceName: "faire" });
    expect(normalizeShopifyOrder(graphqlOrderToWebhookPayload(node(10)))).toMatchObject({
      tags: [],
      sourceName: null,
    });
  });
});

describe("ORDERS_CREATED_QUERY", () => {
  it("asks for the first visit from the customer journey, and still no customer or product fields", () => {
    expect(ORDERS_CREATED_QUERY).toMatch(/customerJourneySummary \{\s*firstVisit \{ landingPage referrerUrl source utmParameters \{ source medium campaign \} \}/);
    expect(ORDERS_CREATED_QUERY).not.toMatch(/customer \{|variant \{|product \{/);
  });
});

describe("graphqlOrderToWebhookPayload first visit", () => {
  it("maps the first visit to the webhook's landing_site and referring_site, plus UTMs", () => {
    const payload = graphqlOrderToWebhookPayload(
      node(1, {
        landingPage: "https://petwealth.com/products/dog-fecal?gclid=Cj0KTEST&utm_campaign=search-fecal",
        referrerUrl: "https://www.google.com/",
        source: "Google",
        utmParameters: { source: "google", medium: "cpc", campaign: "search-fecal" },
      }),
    );
    expect(payload).toMatchObject({
      landing_site: "https://petwealth.com/products/dog-fecal?gclid=Cj0KTEST&utm_campaign=search-fecal",
      referring_site: "https://www.google.com/",
      utm_source: "google",
      utm_medium: "cpc",
      utm_campaign: "search-fecal",
      first_visit_source: "Google",
    });
  });

  it("attributes a Google Ads click from the full landing URL", () => {
    const a = attribution(node(2, { landingPage: "https://petwealth.com/?gclid=Cj0KTEST", referrerUrl: "https://www.google.com/", utmParameters: null }));
    expect(a).toMatchObject({ channel: "google_ads", gclid: "Cj0KTEST", referringSite: "https://www.google.com/" });
  });

  it("uses Shopify's parsed UTMs when the landing page has none", () => {
    const a = attribution(node(3, { landingPage: "https://petwealth.com/", referrerUrl: null, utmParameters: { source: "facebook", medium: "paid_social", campaign: "bf-2026" } }));
    expect(a).toMatchObject({ channel: "meta_ads", utmSource: "facebook", utmMedium: "paid_social", utmCampaign: "bf-2026" });
  });

  it("falls back to the landing URL's UTMs when Shopify's are blank", () => {
    const a = attribution(node(4, { landingPage: "https://petwealth.com/?utm_source=ig&utm_medium=paid", utmParameters: { source: "", medium: null, campaign: null } }));
    expect(a).toMatchObject({ channel: "meta_ads", utmSource: "ig", utmMedium: "paid" });
  });

  it("leaves everything empty when Shopify has no first visit", () => {
    for (const n of [node(5), node(6, null), node(7, { landingPage: null, referrerUrl: null, utmParameters: null })]) {
      expect(attribution(n)).toEqual({ landingSite: null, referringSite: null, utmSource: null, utmMedium: null, utmCampaign: null, gclid: null, fbclid: null, channel: "unknown" });
    }
  });
});

describe("pageOrdersCreatedBetween", () => {
  const api = (pages: ReturnType<typeof node>[][]) => {
    const afters: (string | null)[] = [];
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      const { variables } = JSON.parse(String(init.body)) as { variables: { after: string | null; query: string } };
      afters.push(variables.after);
      const i = variables.after ? Number(variables.after) : 0;
      return Response.json({ data: { orders: { pageInfo: { hasNextPage: i + 1 < pages.length, endCursor: String(i + 1) }, nodes: pages[i] } } });
    }) as unknown as typeof fetch;
    return { opts: { shopDomain: "petwealth-test.myshopify.com", accessToken: "shpat_test", fetchImpl }, afters };
  };

  it("follows the cursor and yields one page at a time", async () => {
    const { opts, afters } = api([[node(1), node(2)], [node(3)]]);
    const pages: string[][] = [];
    for await (const page of pageOrdersCreatedBetween(opts, "2026-11-01", "2026-12-01")) pages.push(page.map((p) => String(p.id)));
    expect(pages).toEqual([["1", "2"], ["3"]]);
    expect(afters).toEqual([null, "1"]);
  });

  it("still caps fetchOrdersCreatedBetween at maxOrders", async () => {
    const { opts, afters } = api([[node(1), node(2)], [node(3)]]);
    expect(await fetchOrdersCreatedBetween({ ...opts, maxOrders: 2 }, "2026-11-01", "2026-12-01")).toHaveLength(2);
    expect(afters).toEqual([null]);
  });
});
