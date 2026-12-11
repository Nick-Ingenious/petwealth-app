import "server-only";
import { notFound } from "next/navigation";

/**
 * Revenue mockups (refer a friend, subscriptions) are for design review only. Never on in
 * production. On in Vercel preview deployments, and locally with REVENUE_MOCKUPS=1.
 */
export const REVENUE_MOCKUPS =
  process.env.VERCEL_ENV !== "production" && (process.env.REVENUE_MOCKUPS === "1" || process.env.VERCEL_ENV === "preview");

/** 404 a mockup page unless the flag is on. */
export function requireMockups(): void {
  if (!REVENUE_MOCKUPS) notFound();
}
