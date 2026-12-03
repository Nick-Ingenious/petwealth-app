/**
 * Encrypts secrets we store in the database (ad platform refresh tokens) with
 * AES-256-GCM. The key lives only in env, so a database dump alone can't use
 * the tokens. Format: `v1.<iv>.<tag>.<ciphertext>`, each part base64url.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const SECRET_KEY_ENV = "AD_TOKEN_ENCRYPTION_KEY";

/** The 32-byte key from env (base64 or hex), or null when unset or malformed. */
export function secretKey(env: Record<string, string | undefined> = process.env): Buffer | null {
  const raw = env[SECRET_KEY_ENV]?.trim().replace(/^(["'])(.*)\1$/s, "$2").trim();
  if (!raw) return null;
  const key = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  return key.length === 32 ? key : null;
}

function requireKey(key?: Buffer | null): Buffer {
  const k = key ?? secretKey();
  if (!k) throw new Error(`${SECRET_KEY_ENV} is not set or is not 32 bytes (make one with: openssl rand -base64 32)`);
  return k;
}

export function sealSecret(plain: string, key?: Buffer | null): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", requireKey(key), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), ct].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

export function openSecret(sealed: string, key?: Buffer | null): string {
  const [v, iv, tag, ct] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || ct === undefined) throw new Error("Unrecognised secret format");
  const decipher = createDecipheriv("aes-256-gcm", requireKey(key), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}
