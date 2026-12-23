import { describe, expect, it } from "vitest";
import { appVersionHasV2, v2ShippedTitle } from "./app-v2";

describe("appVersionHasV2", () => {
  it("is yes from 1.0.2 on", () => {
    for (const v of ["1.0.2", "1.0.10", "1.1", "1.1.0", "2.0.0", " 1.0.3 "]) expect(appVersionHasV2(v), v).toBe(true);
  });

  it("is no for older, missing or odd versions", () => {
    for (const v of ["1.0.1", "1.0.0", "1", "0.9.9", "", null, undefined, "1.0.2-beta", "abc"]) expect(appVersionHasV2(v), String(v)).toBe(false);
  });
});

describe("v2ShippedTitle", () => {
  it("is on its way only until the lab has the kit", () => {
    expect(v2ShippedTitle("in_transit")).toBe("On its way to the lab");
    for (const s of ["received_at_lab", "processing", "rerun", "completed"] as const) expect(v2ShippedTitle(s), s).toBe("At the lab");
  });
});
