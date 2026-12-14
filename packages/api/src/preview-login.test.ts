/**
 * The preview-only login relink must never run outside a Vercel preview.
 * These checks need no database: the guard returns before any query.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@petwealth/db", async (orig) => {
  const real = await orig<typeof import("@petwealth/db")>();
  return { ...real, getDb: vi.fn(() => { throw new Error("relinkPreviewLogin touched the database outside a preview"); }) };
});

const { relinkPreviewLogin } = await import("./services/portal");
const identity = { clerkUserId: "user_preview_test", email: "someone@example.com" };

describe("relinkPreviewLogin outside a preview", () => {
  it.each([{ VERCEL_ENV: "production" }, { VERCEL_ENV: "development" }, {}])("does nothing for %o", async (env) => {
    await expect(relinkPreviewLogin(identity, env)).resolves.toBeNull();
  });
});
