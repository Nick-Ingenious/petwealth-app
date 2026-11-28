import { describe, expect, it } from "vitest";
import { formatKitSerial, kitCodePrefix, kitQrUrl, parseKitCode } from "./kit-code";
import { generateKitBatchSchema, KIT_BATCH_MAX } from "./validators";

describe("kit ID generation helpers", () => {
  it("formats a serial as NNN-NNN and parses back", () => {
    expect(formatKitSerial("dog", "fecal", 500_000)).toBe("CFEC-500-000");
    expect(formatKitSerial("cat", "oral", 501_234)).toBe("FORA-501-234");
    expect(formatKitSerial("cat", "respiratory", 2_946)).toBe("FRES-002-946");
    const parsed = parseKitCode(formatKitSerial("dog", "respiratory", 999_999));
    expect(parsed).toMatchObject({ code: "CRES-999-999", species: "dog", panel: "respiratory" });
  });

  it("rejects serials outside 0 to 999999", () => {
    expect(() => formatKitSerial("dog", "fecal", 1_000_000)).toThrow(RangeError);
    expect(() => formatKitSerial("dog", "fecal", -1)).toThrow(RangeError);
    expect(() => formatKitSerial("dog", "fecal", 1.5)).toThrow(RangeError);
  });

  it("builds the prefix", () => {
    expect(kitCodePrefix("cat", "fecal")).toBe("FFEC");
  });

  it("encodes the same QR path the old app printed", () => {
    expect(kitQrUrl("CFEC-500-000", "https://app.petwealth.com/")).toBe(
      "https://app.petwealth.com/activate?kit_id=CFEC-500-000",
    );
  });
});

describe("generateKitBatchSchema", () => {
  const base = { species: "dog", panel: "fecal", quantity: "250" };

  it("accepts form input and turns blanks into null", () => {
    const parsed = generateKitBatchSchema.parse({ ...base, lotNumber: " ", mfgDate: "", notes: "" });
    expect(parsed).toEqual({ species: "dog", panel: "fecal", quantity: 250, lotNumber: null, mfgDate: null, notes: null });
  });

  it("keeps lot number and manufacturing date", () => {
    const parsed = generateKitBatchSchema.parse({ ...base, lotNumber: " LOT-26-11 ", mfgDate: "2026-11-01" });
    expect(parsed.lotNumber).toBe("LOT-26-11");
    expect(parsed.mfgDate).toBe("2026-11-01");
  });

  it("rejects bad quantities, species and future dates", () => {
    for (const bad of [
      { ...base, quantity: "0" },
      { ...base, quantity: String(KIT_BATCH_MAX + 1) },
      { ...base, quantity: "2.5" },
      { ...base, species: "horse" },
      { ...base, panel: "complete" },
      { ...base, mfgDate: "2999-01-01" },
    ]) {
      expect(generateKitBatchSchema.safeParse(bad).success).toBe(false);
    }
  });
});
