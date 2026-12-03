import { describe, expect, it } from "vitest";
import { attributeOrder, costPer, isUnresolvedGoogleVisit } from "./acquisition";

describe("attributeOrder", () => {
  it("treats a gclid as Google Ads even without UTMs", () => {
    const a = attributeOrder({ landingSite: "/products/fecal-test?gclid=Cj0KCQ123", referringSite: "https://www.google.com/" });
    expect(a.channel).toBe("google_ads");
    expect(a.gclid).toBe("Cj0KCQ123");
  });

  it("reads paid Meta UTMs from a full URL", () => {
    const a = attributeOrder({ landingSite: "https://petwealth.com/?utm_source=facebook&utm_medium=paid_social&utm_campaign=bf-2026&fbclid=abc" });
    expect(a).toMatchObject({ channel: "meta_ads", utmSource: "facebook", utmMedium: "paid_social", utmCampaign: "bf-2026", fbclid: "abc" });
  });

  it("does not count an organic Instagram click as paid", () => {
    expect(attributeOrder({ landingSite: "/?fbclid=xyz", referringSite: "https://l.instagram.com/" }).channel).toBe("organic_social");
  });

  it("separates organic search, email, referral and direct", () => {
    expect(attributeOrder({ landingSite: "/", referringSite: "https://www.google.com/" }).channel).toBe("organic_search");
    expect(attributeOrder({ landingSite: "/?utm_source=klaviyo&utm_medium=email" }).channel).toBe("email");
    expect(attributeOrder({ landingSite: "/", referringSite: "https://www.vetblog.com/post" }).channel).toBe("referral");
    expect(attributeOrder({ landingSite: "/collections/all" }).channel).toBe("direct");
  });

  it("does not mistake a lookalike host for a social network", () => {
    expect(attributeOrder({ landingSite: "/", referringSite: "https://notx.com/" }).channel).toBe("referral");
  });

  it("marks orders with nothing recorded as unknown, not direct", () => {
    expect(attributeOrder({}).channel).toBe("unknown");
  });

  it("puts paid traffic from other networks in other paid", () => {
    expect(attributeOrder({ landingSite: "/?utm_source=tiktok&utm_medium=cpc" }).channel).toBe("other_paid");
  });

  it("prefers explicit UTM values over the landing page", () => {
    expect(attributeOrder({ landingSite: "/", utmSource: "google", utmMedium: "cpc" }).channel).toBe("google_ads");
  });
});

describe("costPer", () => {
  it("divides and rounds, and is null with nothing acquired", () => {
    expect(costPer(10_000, 3)).toBe(3333);
    expect(costPer(10_000, 0)).toBeNull();
  });
});

describe("isUnresolvedGoogleVisit", () => {
  const visit = (landingSite: string, referringSite: string | null, utm: { utmSource?: string; utmMedium?: string } = {}) =>
    attributeOrder({ landingSite, referringSite, ...utm });

  it("flags Google visits that weren't attributed to Google Ads", () => {
    expect(isUnresolvedGoogleVisit(visit("https://petwealth.com/products/dog-fecal-health-kit", "https://www.google.com/"))).toBe(true);
    expect(isUnresolvedGoogleVisit(visit("https://petwealth.com/", "https://www.google.co.uk/"))).toBe(true);
    expect(isUnresolvedGoogleVisit(visit("https://petwealth.com/", "android-app://com.google.android.googlequicksearchbox/"))).toBe(true);
    // The Google & YouTube app's product feed tag covers both Shopping ads and free listings.
    expect(isUnresolvedGoogleVisit(visit("https://petwealth.com/", null, { utmSource: "google", utmMedium: "product_sync" }))).toBe(true);
    // Shopify's own label, when the referrer is missing.
    expect(isUnresolvedGoogleVisit(visit("https://petwealth.com/", null), "Google")).toBe(true);
  });

  it("keeps Google Ads, other search engines, Gmail and everything else", () => {
    expect(isUnresolvedGoogleVisit(visit("/?gclid=Cj0K", "https://www.google.com/"))).toBe(false);
    expect(isUnresolvedGoogleVisit(visit("https://petwealth.com/", null, { utmSource: "google", utmMedium: "cpc" }))).toBe(false);
    expect(isUnresolvedGoogleVisit(visit("https://petwealth.com/", "https://www.bing.com/"))).toBe(false);
    expect(isUnresolvedGoogleVisit(visit("https://petwealth.com/", "android-app://com.google.android.gm/"))).toBe(false);
    expect(isUnresolvedGoogleVisit(visit("https://petwealth.com/", "https://l.facebook.com/", { utmSource: "facebook", utmMedium: "paid" }))).toBe(false);
    expect(isUnresolvedGoogleVisit(visit("https://petwealth.com/", null), "direct")).toBe(false);
    expect(isUnresolvedGoogleVisit(visit("https://petwealth.com/", "https://notgoogle.example/"))).toBe(false);
  });
});
