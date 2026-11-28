import { describe, expect, it } from "vitest";
import { labelMimeType, s3Key } from "./copy-files";

describe("legacy file copy", () => {
  it("turns stored values into S3 keys", () => {
    expect(s3Key("pets-photo/auth0|abc_123.jpg")).toBe("pets-photo/auth0|abc_123.jpg");
    expect(s3Key("/fedex-returns/PWR1.png")).toBe("fedex-returns/PWR1.png");
    expect(s3Key("https://cdn.petwealth.com/pdf-report/user-reports/32-name/report%201.pdf")).toBe("pdf-report/user-reports/32-name/report 1.pdf");
  });

  it("knows label file types", () => {
    expect(labelMimeType("fedex-returns/a.png")).toBe("image/png");
    expect(labelMimeType("a.PDF")).toBe("application/pdf");
    expect(labelMimeType("a.jpeg")).toBe("image/jpeg");
  });
});
