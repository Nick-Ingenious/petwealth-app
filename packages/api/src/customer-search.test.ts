import { describe, expect, it } from "vitest";
import { phoneDigits } from "./services/customers";

describe("phoneDigits", () => {
  it("ignores emails and names, even with digits in them", () => {
    expect(phoneDigits("jane98@example.com")).toBeNull();
    expect(phoneDigits("heathere05")).toBeNull();
    expect(phoneDigits("Tran Johnson")).toBeNull();
  });

  it("reads phone numbers in any common format", () => {
    expect(phoneDigits("+1 (555) 010-0199")).toBe("15550100199");
    expect(phoneDigits("555.010.0199")).toBe("5550100199");
    expect(phoneDigits("0199")).toBe("0199");
  });

  it("needs at least 3 digits", () => {
    expect(phoneDigits("98")).toBeNull();
    expect(phoneDigits("()-")).toBeNull();
  });
});
