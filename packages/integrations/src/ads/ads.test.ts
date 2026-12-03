import { describe, expect, it, vi } from "vitest";
import { AdsApiError, adSourcesFromEnv, googleAdsSource, googleCampaignQuery, metaAdsSource, parseGoogleStream, parseMetaInsights } from "./index";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("Google Ads", () => {
  it("turns micros into cents and keeps platform conversions", () => {
    const rows = parseGoogleStream("1234567890", [
      {
        results: [
          {
            segments: { date: "2026-12-01" },
            campaign: { id: "111", name: "Search · Fecal" },
            customer: { currencyCode: "USD" },
            metrics: { costMicros: "45670000", impressions: "1200", clicks: "80", conversions: 3.5, conversionsValue: 412.5 },
          },
        ],
      },
    ]);
    expect(rows).toEqual([
      {
        platform: "google",
        accountId: "1234567890",
        campaignId: "111",
        campaignName: "Search · Fecal",
        date: "2026-12-01",
        spendCents: 4567,
        impressions: 1200,
        clicks: 80,
        conversions: 3.5,
        conversionValueCents: 41250,
        currency: "USD",
      },
    ]);
  });

  it("rejects anything but plain dates in the query", () => {
    expect(() => googleCampaignQuery("2026-12-01' OR 1=1", "2026-12-02")).toThrow();
  });

  it("refreshes the token, then queries each account with the manager id", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes("oauth2")) return json({ access_token: "at" });
      return json([{ results: [{ segments: { date: "2026-12-01" }, campaign: { id: "9", name: "PMax" }, metrics: { costMicros: "1000000" } }] }]);
    });
    const src = googleAdsSource({
      developerToken: "dev",
      clientId: "cid",
      clientSecret: "sec",
      refreshToken: "rt",
      customerIds: ["123-456-7890"],
      loginCustomerId: "999-000-1111",
      fetchImpl: fetchImpl as typeof fetch,
    });
    const rows = await src.fetchDaily("2026-12-01", "2026-12-01");
    expect(rows[0]).toMatchObject({ accountId: "1234567890", spendCents: 100 });
    const [url, init] = fetchImpl.mock.calls[1]! as unknown as [string, RequestInit];
    expect(url).toBe("https://googleads.googleapis.com/v26/customers/1234567890/googleAds:searchStream");
    expect(init.headers).toMatchObject({ authorization: "Bearer at", "developer-token": "dev", "login-customer-id": "9990001111" });
  });

  it("keeps the OAuth error code when the token refresh is refused", async () => {
    const fetchImpl = vi.fn(async () => json({ error: "invalid_client", error_description: "Unauthorized" }, 401));
    const src = googleAdsSource({ clientId: "c", clientSecret: "s", refreshToken: "r", customerIds: ["1"], fetchImpl: fetchImpl as typeof fetch });
    await expect(src.fetchDaily("2026-12-01", "2026-12-01")).rejects.toThrow("Google Ads API 401: OAuth refresh failed: invalid_client: Unauthorized");
  });

  it("works without a developer token and leaves the header off", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) =>
      String(url).includes("oauth2") ? json({ access_token: "at" }) : json([{ results: [] }]),
    );
    const src = googleAdsSource({ clientId: "c", clientSecret: "s", refreshToken: "r", customerIds: ["1"], fetchImpl: fetchImpl as typeof fetch });
    await src.fetchDaily("2026-12-01", "2026-12-01");
    const [, init] = fetchImpl.mock.calls[1]! as unknown as [string, RequestInit];
    expect(init.headers).not.toHaveProperty("developer-token");
  });

  it("reports the API's own error message", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) =>
      String(url).includes("oauth2")
        ? json({ access_token: "at" })
        : json([{ error: { message: "Request failed", details: [{ errors: [{ message: "The Google Cloud project is not approved for production access." }] }] } }], 403),
    );
    const src = googleAdsSource({ developerToken: "d", clientId: "c", clientSecret: "s", refreshToken: "r", customerIds: ["1"], fetchImpl: fetchImpl as typeof fetch });
    await expect(src.fetchDaily("2026-12-01", "2026-12-01")).rejects.toThrow("not approved for production access");
  });
});

describe("Meta Ads", () => {
  it("counts one purchase type only and converts dollars to cents", () => {
    const rows = parseMetaInsights("555", [
      {
        campaign_id: "c1",
        campaign_name: "BF · Prospecting",
        date_start: "2026-11-28",
        spend: "250.37",
        impressions: "10000",
        clicks: "300",
        account_currency: "USD",
        actions: [
          { action_type: "link_click", value: "300" },
          { action_type: "purchase", value: "4" },
          { action_type: "offsite_conversion.fb_pixel_purchase", value: "4" },
        ],
        action_values: [{ action_type: "purchase", value: "596.00" }],
      },
    ]);
    expect(rows[0]).toMatchObject({ spendCents: 25037, conversions: 4, conversionValueCents: 59600, impressions: 10000, clicks: 300 });
  });

  it("follows paging and sends the token as a header, not in the URL", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ data: [{ campaign_id: "a", date_start: "2026-12-01", spend: "1" }], paging: { next: "https://graph.facebook.com/v26.0/next-page" } }))
      .mockResolvedValueOnce(json({ data: [{ campaign_id: "b", date_start: "2026-12-01", spend: "2" }] }));
    const src = metaAdsSource({ accessToken: "secret", adAccountIds: ["act_555"], fetchImpl: fetchImpl as typeof fetch });
    const rows = await src.fetchDaily("2026-12-01", "2026-12-01");
    expect(rows.map((r) => r.campaignId)).toEqual(["a", "b"]);
    const [first, init] = fetchImpl.mock.calls[0]! as [string, RequestInit];
    expect(first).toContain("/v26.0/act_555/insights?");
    expect(first).not.toContain("secret");
    expect(init.headers).toEqual({ authorization: "Bearer secret" });
  });

  it("puts Meta's code, subcode, type, user message and trace id in the error", async () => {
    const body = {
      error: {
        message: "API access blocked.",
        type: "OAuthException",
        code: 200,
        error_subcode: 2859030,
        error_user_title: "App restricted",
        error_user_msg: "This app is restricted.",
        fbtrace_id: "AbC123",
      },
    };
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 400 }));
    const src = metaAdsSource({ accessToken: "secret", adAccountIds: ["555"], fetchImpl: fetchImpl as typeof fetch });
    const err = await src.fetchDaily("2026-12-01", "2026-12-01").catch((e: Error) => e);
    expect(err).toBeInstanceOf(AdsApiError);
    expect((err as Error).message).toBe(
      "Meta API 400: account 555: API access blocked. App restricted: This app is restricted. (code 200, subcode 2859030, OAuthException, trace AbC123)",
    );
    expect((err as Error).message).not.toContain("secret");
  });

  it("keeps a bare Meta error short when only code and type come back", async () => {
    const body = { error: { message: "Invalid OAuth access token.", type: "OAuthException", code: 190 } };
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 401 }));
    const src = metaAdsSource({ accessToken: "secret", adAccountIds: ["555"], fetchImpl: fetchImpl as typeof fetch });
    await expect(src.fetchDaily("2026-12-01", "2026-12-01")).rejects.toThrow(
      "Meta API 401: account 555: Invalid OAuth access token. (code 190, OAuthException)",
    );
  });
});

describe("adSourcesFromEnv", () => {
  it("leaves out platforms with nothing set and flags half-set ones", () => {
    expect(adSourcesFromEnv({})).toEqual({ sources: [], incomplete: [] });
    const r = adSourcesFromEnv({ META_ADS_ACCESS_TOKEN: "t", META_ADS_ACCOUNT_IDS: "1,2", GOOGLE_ADS_CLIENT_ID: "c" });
    expect(r.sources.map((s) => s.platform)).toEqual(["meta"]);
    expect(r.incomplete).toEqual([{ platform: "google", missing: ["GOOGLE_ADS_CLIENT_SECRET", "GOOGLE_ADS_REFRESH_TOKEN", "GOOGLE_ADS_CUSTOMER_IDS"] }]);
  });

  it("ignores spaces, line breaks and quotes pasted around credentials", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request, _init?: RequestInit) =>
      String(url).includes("oauth2") ? json({ access_token: "at" }) : json([{ results: [] }]),
    );
    const env = { GOOGLE_ADS_CLIENT_ID: " cid\n", GOOGLE_ADS_CLIENT_SECRET: '"sec"', GOOGLE_ADS_REFRESH_TOKEN: "'1//rt' ", GOOGLE_ADS_CUSTOMER_IDS: " 133-895-9194 " };
    const realFetch = globalThis.fetch;
    globalThis.fetch = fetchImpl as typeof fetch;
    try {
      const [src] = adSourcesFromEnv(env).sources;
      await src!.fetchDaily("2026-12-01", "2026-12-01");
    } finally {
      globalThis.fetch = realFetch;
    }
    const body = String(fetchImpl.mock.calls[0]![1]!.body);
    expect(Object.fromEntries(new URLSearchParams(body))).toMatchObject({ client_id: "cid", client_secret: "sec", refresh_token: "1//rt" });
    expect(String(fetchImpl.mock.calls[1]![0])).toContain("/customers/1338959194/");
  });

  it("enables Google without a developer token", () => {
    const r = adSourcesFromEnv({ GOOGLE_ADS_CLIENT_ID: "c", GOOGLE_ADS_CLIENT_SECRET: "s", GOOGLE_ADS_REFRESH_TOKEN: "r", GOOGLE_ADS_CUSTOMER_IDS: "1" });
    expect(r).toMatchObject({ incomplete: [] });
    expect(r.sources.map((s) => s.platform)).toEqual(["google"]);
  });
});
