import { describe, expect, it } from "vitest";
import { appV2Mode, appV2Testers, canSeeAppV2, formatPetAge, petDetails, petStatusFrom, type AppV2Result } from "./services/app-v2";

const ctx = { kind: "customer" as const, customerId: "c1", email: "Tester@Example.com", needsOnboarding: false };

describe("appV2Mode", () => {
  it("is off unless set to testers or all", () => {
    expect(appV2Mode({})).toBe("off");
    expect(appV2Mode({ APP_V2: "yes" })).toBe("off");
    expect(appV2Mode({ APP_V2: " Testers " })).toBe("testers");
    expect(appV2Mode({ APP_V2: "all" })).toBe("all");
  });

  it("reads the tester list case-insensitively", () => {
    expect([...appV2Testers({ APP_V2_TESTERS: "A@x.com, b@X.com\nc@x.com" })]).toEqual(["a@x.com", "b@x.com", "c@x.com"]);
  });
});

describe("canSeeAppV2", () => {
  it("never shows v2 when the flag is off, even to listed testers", async () => {
    expect(await canSeeAppV2(ctx, { APP_V2_TESTERS: "tester@example.com" })).toBe(false);
  });
  it("shows v2 to everyone when the flag is all", async () => {
    expect(await canSeeAppV2(ctx, { APP_V2: "all" })).toBe(true);
  });
  it("shows v2 to a listed tester without touching the database", async () => {
    expect(await canSeeAppV2(ctx, { APP_V2: "testers", APP_V2_TESTERS: "someone@else.com, tester@example.com" })).toBe(true);
  });
});

describe("pet details", () => {
  const now = new Date(2026, 11, 13);
  it("formats age in years and months", () => {
    expect(formatPetAge("2021-09-04", now)).toBe("5 yrs 3 mos");
    expect(formatPetAge("2025-12-01", now)).toBe("1 yr");
    expect(formatPetAge("2026-05-20", now)).toBe("6 mos");
    expect(formatPetAge(null, now)).toBeNull();
  });
  it("leaves out what we don't know", () => {
    expect(petDetails({ breed: "Japanese Chin", dateOfBirth: "2021-09-04", weightLbs: 11 }, now)).toBe("Japanese Chin · 5 yrs 3 mos · 11 lbs");
    expect(petDetails({ breed: null, dateOfBirth: null, weightLbs: 10.25 }, now)).toBe("10.3 lbs");
  });
});

describe("petStatusFrom", () => {
  const r = (over: Partial<AppV2Result>): AppV2Result => ({
    kitCode: "K",
    petId: "p1",
    species: "dog",
    panel: "fecal",
    kitName: "Dog Fecal",
    status: "ready",
    date: "2026-12-01T00:00:00.000Z",
    tested: 28,
    detected: 0,
    ...over,
  });
  it("uses the newest result", () => {
    expect(petStatusFrom([], "p1").status).toBe("none");
    expect(petStatusFrom([r({ detected: 2 }), r({ date: "2026-12-05T00:00:00.000Z", status: "processing" })], "p1").status).toBe("pending");
    expect(petStatusFrom([r({ detected: 1 })], "p1").status).toBe("attention");
    expect(petStatusFrom([r({}), r({ petId: "p2", detected: 3 })], "p1").status).toBe("clear");
  });
  it("keeps findings on one panel when a newer test on another panel is clear", () => {
    const fecal = r({ detected: 2 });
    const oral = r({ panel: "oral", date: "2026-12-05T00:00:00.000Z" });
    expect(petStatusFrom([fecal, oral], "p1")).toEqual({ status: "attention", result: fecal });
    expect(petStatusFrom([fecal, r({ date: "2026-12-06T00:00:00.000Z" })], "p1").status).toBe("clear");
  });
});
