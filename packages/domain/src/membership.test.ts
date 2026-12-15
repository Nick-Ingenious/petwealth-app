import { describe, expect, it } from "vitest";
import {
  deleteAccountMembershipNotice,
  ALL_KIT_SKUS,
  ALL_MEMBERSHIP_SKUS,
  MEMBERSHIP_PLAN_INFO,
  COMPLETE_KIT_SAVE_CENTS,
  addMonths,
  dollars,
  kitSku,
  membershipFirstKit,
  membershipSku,
  membershipState,
  membershipYearProgress,
  month6Panel,
  month6ShipsLabel,
  parseMembershipSku,
} from "./membership";

describe("membership SKUs", () => {
  it("builds the store's eight SKUs", () => {
    expect(ALL_MEMBERSHIP_SKUS.sort()).toEqual(
      [
        "PW-MEMBER-COMPLETE-DOG",
        "PW-MEMBER-COMPLETE-CAT",
        "PW-MEMBER-ESSENTIALS-DOG-FECAL",
        "PW-MEMBER-ESSENTIALS-DOG-ORAL",
        "PW-MEMBER-ESSENTIALS-DOG-RESPIRATORY",
        "PW-MEMBER-ESSENTIALS-CAT-FECAL",
        "PW-MEMBER-ESSENTIALS-CAT-ORAL",
        "PW-MEMBER-ESSENTIALS-CAT-RESPIRATORY",
      ].sort(),
    );
  });

  it("parses every SKU back, case-insensitively", () => {
    for (const sku of ALL_MEMBERSHIP_SKUS) {
      const p = parseMembershipSku(sku.toLowerCase())!;
      expect(membershipSku(p.plan, p.species, p.firstPanel)).toBe(sku);
    }
    expect(parseMembershipSku("PW-MEMBER-ESSENTIALS-CAT-ORAL")).toEqual({ plan: "essentials", species: "cat", firstPanel: "oral" });
  });

  it("rejects anything else", () => {
    for (const sku of [null, "", "PW-FECAL-CAN-IND", "PW-MEMBER-COMPLETE-DOG-FECAL", "PW-MEMBER-ESSENTIALS-DOG", "PW-MEMBER-COMPLETE-HORSE"]) {
      expect(parseMembershipSku(sku)).toBeNull();
    }
  });

  it("needs a first kit for Essentials", () => {
    expect(() => membershipSku("essentials", "dog")).toThrow();
  });
});

describe("kits", () => {
  it("knows what ships first and at month 6", () => {
    expect(membershipFirstKit({ plan: "complete", firstPanel: null })).toBe("complete");
    expect(membershipFirstKit({ plan: "essentials", firstPanel: "oral" })).toBe("oral");
    expect(month6Panel({ plan: "complete", firstPanel: null })).toBe("fecal");
    expect(month6Panel({ plan: "essentials", firstPanel: "respiratory" })).toBe("respiratory");
  });

  it("uses the customer's month 6 pick over the default", () => {
    expect(month6Panel({ plan: "complete", firstPanel: null, month6PanelChoice: "oral" })).toBe(
      "oral",
    );
    expect(
      month6Panel({ plan: "essentials", firstPanel: "respiratory", month6PanelChoice: "fecal" }),
    ).toBe("fecal");
    expect(month6Panel({ plan: "complete", firstPanel: null, month6PanelChoice: null })).toBe(
      "fecal",
    );
  });

  describe("Complete follows up on what was found", () => {
    const month6At = new Date("2027-06-05T00:00:00Z");
    const at = (iso: string) => new Date(iso);
    const complete = (results: { panel: "fecal" | "oral" | "respiratory"; detected: number; releasedAt: Date }[]) =>
      month6Panel({ plan: "complete", firstPanel: null, findings: { results, month6At } });

    it("picks oral when only oral found something", () => {
      expect(
        complete([
          { panel: "fecal", detected: 0, releasedAt: at("2026-12-20T00:00:00Z") },
          { panel: "oral", detected: 2, releasedAt: at("2026-12-20T00:00:00Z") },
          { panel: "respiratory", detected: 0, releasedAt: at("2026-12-20T00:00:00Z") },
        ]),
      ).toBe("oral");
    });

    it("picks the panel that found the most, ties going fecal, oral, respiratory", () => {
      expect(
        complete([
          { panel: "oral", detected: 1, releasedAt: at("2026-12-20T00:00:00Z") },
          { panel: "respiratory", detected: 3, releasedAt: at("2026-12-20T00:00:00Z") },
        ]),
      ).toBe("respiratory");
      expect(
        complete([
          { panel: "respiratory", detected: 2, releasedAt: at("2026-12-20T00:00:00Z") },
          { panel: "oral", detected: 2, releasedAt: at("2026-12-20T00:00:00Z") },
        ]),
      ).toBe("oral");
    });

    it("uses each panel's latest result before month 6 only", () => {
      // Oral found something, then came back clear: nothing to follow up.
      expect(
        complete([
          { panel: "oral", detected: 2, releasedAt: at("2026-12-20T00:00:00Z") },
          { panel: "oral", detected: 0, releasedAt: at("2027-02-01T00:00:00Z") },
        ]),
      ).toBe("fecal");
      // The month 6 kit's own result (after month 6) doesn't change what it was.
      expect(
        complete([
          { panel: "oral", detected: 2, releasedAt: at("2026-12-20T00:00:00Z") },
          { panel: "respiratory", detected: 5, releasedAt: at("2027-06-20T00:00:00Z") },
        ]),
      ).toBe("oral");
    });

    it("stays fecal when all clear or without results, and keeps the customer's pick", () => {
      expect(complete([{ panel: "oral", detected: 0, releasedAt: at("2026-12-20T00:00:00Z") }])).toBe("fecal");
      expect(complete([])).toBe("fecal");
      expect(
        month6Panel({
          plan: "complete",
          firstPanel: null,
          month6PanelChoice: "respiratory",
          findings: { results: [{ panel: "oral", detected: 2, releasedAt: at("2026-12-20T00:00:00Z") }], month6At },
        }),
      ).toBe("respiratory");
    });

    it("leaves Essentials repeating its first test", () => {
      expect(
        month6Panel({
          plan: "essentials",
          firstPanel: "fecal",
          findings: { results: [{ panel: "oral", detected: 2, releasedAt: at("2026-12-20T00:00:00Z") }], month6At },
        }),
      ).toBe("fecal");
    });
  });

  it("says when the month 6 kit ships", () => {
    const due = new Date("2027-06-06T15:00:00Z");
    expect(month6ShipsLabel(due, new Date("2027-06-10T00:00:00Z"))).toBe("Ships this week");
    expect(month6ShipsLabel(due, new Date("2027-06-01T00:00:00Z"))).toBe("Ships this week");
    expect(month6ShipsLabel(due, new Date("2027-05-25T00:00:00Z"))).toBe("Ships in 2 weeks");
    expect(month6ShipsLabel(due, new Date("2027-05-10T00:00:00Z"))).toBe("Ships in about a month");
    expect(month6ShipsLabel(due, new Date("2026-12-14T00:00:00Z"))).toBe("Ships in June 2027");
  });

  it("counts the months of the membership year", () => {
    const start = new Date("2026-12-06T15:00:00Z");
    const renews = addMonths(start, 12);
    expect(membershipYearProgress(start, renews, new Date("2026-12-14T00:00:00Z")).month).toBe(1);
    expect(membershipYearProgress(start, renews, new Date("2027-01-06T15:00:00Z")).month).toBe(2);
    expect(membershipYearProgress(start, renews, new Date("2027-12-01T00:00:00Z")).month).toBe(12);
    expect(membershipYearProgress(start, renews, new Date("2028-02-01T00:00:00Z"))).toEqual({
      month: 12,
      fraction: 1,
    });
    expect(membershipYearProgress(start, renews, new Date("2026-12-01T00:00:00Z")).fraction).toBe(
      0,
    );
  });

  it("matches the store's kit SKUs", () => {
    expect(kitSku("dog", "fecal")).toBe("PW-FECAL-CAN-IND");
    expect(kitSku("cat", "respiratory")).toBe("PW-RESP-FEL-IND");
    expect(kitSku("cat", "complete")).toBe("PW-COMBO-FEL-3PK");
    expect(new Set(ALL_KIT_SKUS).size).toBe(8);
  });
});

describe("prices", () => {
  it("says save $79 and save $39", () => {
    expect(dollars(MEMBERSHIP_PLAN_INFO.complete.saveCents)).toBe("$79");
    expect(dollars(MEMBERSHIP_PLAN_INFO.essentials.saveCents)).toBe("$39");
    expect(dollars(MEMBERSHIP_PLAN_INFO.complete.priceCents)).toBe("$349");
    expect(dollars(MEMBERSHIP_PLAN_INFO.essentials.priceCents)).toBe("$219");
    expect(dollars(COMPLETE_KIT_SAVE_CENTS)).toBe("$98");
  });
});

describe("dates", () => {
  it("adds calendar months and clamps to the month's end", () => {
    expect(addMonths(new Date("2026-12-14T15:00:00Z"), 6).toISOString()).toBe("2027-06-14T15:00:00.000Z");
    expect(addMonths(new Date("2026-08-31T00:00:00Z"), 6).toISOString()).toBe("2027-02-28T00:00:00.000Z");
    expect(addMonths(new Date("2026-12-14T00:00:00Z"), 12).toISOString()).toBe("2027-12-14T00:00:00.000Z");
  });

  it("ends a membership 14 days after a missed renewal", () => {
    const renewsAt = new Date("2027-12-14T00:00:00Z");
    expect(membershipState({ status: "active", renewsAt }, new Date("2027-12-20T00:00:00Z"))).toBe("active");
    expect(membershipState({ status: "active", renewsAt }, new Date("2027-12-29T00:00:00Z"))).toBe("ended");
    expect(membershipState({ status: "cancelled", renewsAt }, new Date("2027-01-01T00:00:00Z"))).toBe("cancelled");
  });
});

describe("deleteAccountMembershipNotice", () => {
  it("is empty without a renewing membership", () => {
    expect(deleteAccountMembershipNotice([])).toBeNull();
  });
  it("names one pet", () => {
    const n = deleteAccountMembershipNotice(["Kaia"])!;
    expect(n.title).toBe("Kaia's membership ends");
    expect(n.body).toContain("cancel it yourself");
  });
  it("names several pets", () => {
    const n = deleteAccountMembershipNotice(["Kaia", "Miso", "Pip"])!;
    expect(n.title).toBe("Kaia, Miso and Pip's memberships end");
    expect(n.body).toContain("cancel them yourself");
    expect(n.body).not.toMatch(/[\u2013\u2014]/);
  });
});
