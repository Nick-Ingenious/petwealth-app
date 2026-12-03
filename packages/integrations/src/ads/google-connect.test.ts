import { describe, expect, it, vi } from "vitest";
import { emailFromIdToken, exchangeGoogleCode, formatCustomerId, googleAdsSource, googleAuthUrl, listGoogleAdsAccounts } from "./index";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const idToken = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;

describe("Connect Google Ads", () => {
  it("builds a consent URL that asks for offline Google Ads access", () => {
    const u = new URL(googleAuthUrl({ clientId: "cid", redirectUri: "https://admin.example/cb", state: "st" }));
    expect(u.origin + u.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(u.searchParams.get("scope")).toContain("https://www.googleapis.com/auth/adwords");
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("prompt")).toBe("consent");
    expect(u.searchParams.get("state")).toBe("st");
    expect(u.searchParams.get("redirect_uri")).toBe("https://admin.example/cb");
  });

  it("reads the email from an id_token and tolerates junk", () => {
    expect(emailFromIdToken(idToken({ email: "ads@petwealth.com" }))).toBe("ads@petwealth.com");
    expect(emailFromIdToken("nope")).toBeNull();
    expect(emailFromIdToken(undefined)).toBeNull();
  });

  it("exchanges the code for a refresh token", async () => {
    const fetchImpl = vi.fn(async () =>
      json({ access_token: "at", refresh_token: "rt", id_token: idToken({ email: "a@b.com" }), scope: "openid email https://www.googleapis.com/auth/adwords" }),
    );
    const out = await exchangeGoogleCode({ clientId: "c", clientSecret: "s", redirectUri: "r", code: "x" }, fetchImpl as typeof fetch);
    expect(out).toEqual({ refreshToken: "rt", accessToken: "at", email: "a@b.com" });
    const body = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as URLSearchParams;
    expect(body.get("grant_type")).toBe("authorization_code");
  });

  it("refuses a sign-in where the Google Ads box was unticked", async () => {
    const fetchImpl = vi.fn(async () => json({ access_token: "at", refresh_token: "rt", scope: "openid email" }));
    await expect(exchangeGoogleCode({ clientId: "c", clientSecret: "s", redirectUri: "r", code: "x" }, fetchImpl as typeof fetch)).rejects.toThrow(/Google Ads access was not granted/);
  });

  it("lists direct and manager-held accounts, skipping managers and preferring direct access", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.endsWith("customers:listAccessibleCustomers")) return json({ resourceNames: ["customers/1111111111", "customers/2222222222", "customers/9999999999"] });
      if (u.includes("/customers/1111111111/")) {
        // A manager with two children, one of which is also accessible directly.
        return json([
          {
            results: [
              { customerClient: { id: "1111111111", descriptiveName: "MCC", manager: true, level: "0", status: "ENABLED" } },
              { customerClient: { id: "2222222222", descriptiveName: "Petwealth", manager: false, level: "1", status: "ENABLED" } },
              { customerClient: { id: "3333333333", descriptiveName: "Petwealth CA", manager: false, level: "1", status: "ENABLED" } },
              { customerClient: { id: "4444444444", descriptiveName: "Old", manager: false, level: "1", status: "CANCELED" } },
            ],
          },
        ]);
      }
      if (u.includes("/customers/2222222222/")) return json([{ results: [{ customerClient: { id: "2222222222", descriptiveName: "Petwealth", manager: false, level: "0", status: "ENABLED" } }] }]);
      return json({ error: { message: "PERMISSION_DENIED" } }, 403);
    });
    const accounts = await listGoogleAdsAccounts({ accessToken: "at" }, fetchImpl as typeof fetch);
    expect(accounts).toEqual([
      { id: "2222222222", name: "Petwealth", loginCustomerId: null },
      { id: "3333333333", name: "Petwealth CA", loginCustomerId: "1111111111" },
    ]);
    const mccCall = fetchImpl.mock.calls.find((c) => String(c[0]).includes("/customers/1111111111/")) as unknown as [string, RequestInit];
    expect((mccCall[1].headers as Record<string, string>)["login-customer-id"]).toBe("1111111111");
  });

  it("sends each picked account's own manager id when syncing", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) =>
      String(url).includes("oauth2") ? json({ access_token: "at" }) : json([{ results: [] }]),
    );
    const src = googleAdsSource({
      clientId: "c",
      clientSecret: "s",
      refreshToken: "r",
      customerIds: [{ id: "2222222222", loginCustomerId: null }, { id: "3333333333", loginCustomerId: "1111111111" }],
      fetchImpl: fetchImpl as typeof fetch,
    });
    await src.fetchDaily("2026-12-01", "2026-12-02");
    const headers = fetchImpl.mock.calls.slice(1).map((c) => ((c as unknown as [string, RequestInit])[1].headers as Record<string, string>)["login-customer-id"]);
    expect(headers).toEqual([undefined, "1111111111"]);
  });

  it("formats ids the way Google Ads shows them", () => {
    expect(formatCustomerId("1338959194")).toBe("133-895-9194");
  });
});
