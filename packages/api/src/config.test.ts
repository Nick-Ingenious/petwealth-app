import { describe, expect, it } from "vitest";
import { labAddress, printableLabelsEnabled } from "./config";

const lab = { LAB_SHIP_TO_LINE1: "1 Lab Rd", LAB_SHIP_TO_CITY: "Plano", LAB_SHIP_TO_REGION: "TX", LAB_SHIP_TO_POSTAL_CODE: "75001", LAB_SHIP_TO_PHONE: "5125550100" };

describe("labAddress", () => {
  it("uses the configured lab address", () => {
    expect(labAddress({ ...lab, VERCEL_ENV: "production" })).toMatchObject({ line1: "1 Lab Rd", city: "Plano", postalCode: "75001" });
    // No made-up company line under the lab's name.
    expect(labAddress({ ...lab, VERCEL_ENV: "production" }).company).toBeNull();
    expect(labAddress({ ...lab, LAB_SHIP_TO_COMPANY: "Acme", VERCEL_ENV: "production" }).company).toBe("Acme");
  });
  it("never puts a placeholder address on a production label", () => {
    expect(() => labAddress({ VERCEL_ENV: "production" })).toThrow(/lab's address isn't set/);
    expect(labAddress({ VERCEL_ENV: "preview" }).line1).toBe("100 Example Lab Way");
  });
});

describe("printableLabelsEnabled", () => {
  it("is off unless switched on", () => {
    expect(printableLabelsEnabled({})).toBe(false);
    expect(printableLabelsEnabled({ PRINTABLE_LABELS_ENABLED: "true" })).toBe(true);
  });
});
