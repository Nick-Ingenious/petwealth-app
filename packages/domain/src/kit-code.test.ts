import { describe, expect, it } from "vitest";
import { formatKitCode, kitCodeFromQr, kitQrUrl, normalizeKitCode, parseKitCode } from "./kit-code";

describe("kit codes", () => {
  it("parses a canonical code", () => {
    expect(parseKitCode("FFEC-002-946")).toEqual({
      code: "FFEC-002-946",
      species: "cat",
      panel: "fecal",
      lot: "002",
      serial: "946",
    });
  });

  it("normalises scanner and keyboard variants", () => {
    expect(normalizeKitCode("  cres 002 736 ")).toBe("CRES-002-736");
    expect(normalizeKitCode("FORA–001–846")).toBe("FORA-001-846");
    expect(parseKitCode("cora_002_724")?.panel).toBe("oral");
  });

  it("rejects invalid codes", () => {
    for (const bad of ["", "FEC-123-456", "XFEC-001-001", "FFEC-1-946", "FFEC-002-9461"]) {
      expect(parseKitCode(bad)).toBeNull();
    }
  });

  it("round-trips through formatKitCode", () => {
    const code = formatKitCode("dog", "respiratory", 4, 57);
    expect(code).toBe("CRES-004-057");
    expect(parseKitCode(code)?.species).toBe("dog");
  });
});

describe("kitCodeFromQr", () => {
  it("reads the kit_id on tube QR links, not the /activate path", () => {
    expect(kitCodeFromQr("https://app.petwealth.com/activate?kit_id=CFEC-500-000")).toBe("CFEC-500-000");
    expect(kitCodeFromQr(kitQrUrl("FRES-001-937", "https://app-v2.petwealth.com/"))).toBe("FRES-001-937");
  });

  it("reads portal register links and bare IDs", () => {
    expect(kitCodeFromQr("https://app-v2.petwealth.com/register?kit=CORA-002-724")).toBe("CORA-002-724");
    expect(kitCodeFromQr(" FFEC-002-946 ")).toBe("FFEC-002-946");
  });

  it("finds a kit ID in a path segment or another parameter", () => {
    expect(kitCodeFromQr("https://example.com/kits/CRES-004-057/activate")).toBe("CRES-004-057");
    expect(kitCodeFromQr("https://example.com/activate?id=CRES-004-057")).toBe("CRES-004-057");
  });

  it("never returns a path word for a link without a kit ID", () => {
    expect(kitCodeFromQr("https://app.petwealth.com/activate")).toBe("https://app.petwealth.com/activate");
  });
});
