import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { openSecret, sealSecret, secretKey } from "./secret-box";

describe("secret box", () => {
  const key = randomBytes(32);

  it("round-trips and never stores the plain text", () => {
    const sealed = sealSecret("1//refresh-token", key);
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(sealed).not.toContain("refresh-token");
    expect(openSecret(sealed, key)).toBe("1//refresh-token");
    expect(sealSecret("same", key)).not.toBe(sealSecret("same", key));
  });

  it("rejects a wrong key or a tampered value", () => {
    const sealed = sealSecret("x", key);
    expect(() => openSecret(sealed, randomBytes(32))).toThrow();
    const parts = sealed.split(".");
    // Flip every bit, so the tampered value always differs (a fixed "y" matched 1 time in 256).
    parts[3] = Buffer.from(Buffer.from(parts[3]!, "base64url").map((b) => b ^ 0xff)).toString("base64url");
    expect(() => openSecret(parts.join("."), key)).toThrow();
  });

  it("reads a base64 or hex key from env and ignores bad ones", () => {
    expect(secretKey({ AD_TOKEN_ENCRYPTION_KEY: key.toString("base64") })?.equals(key)).toBe(true);
    expect(secretKey({ AD_TOKEN_ENCRYPTION_KEY: ` "${key.toString("hex")}" ` })?.equals(key)).toBe(true);
    expect(secretKey({ AD_TOKEN_ENCRYPTION_KEY: "short" })).toBeNull();
    expect(secretKey({})).toBeNull();
  });
});
