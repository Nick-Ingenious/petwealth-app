import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, currentUser } from "@clerk/nextjs/server";
import { relinkPreviewLogin, resolveCustomerContext, type CustomerContext } from "@petwealth/api";
import { DEV_BYPASS_CUSTOMER_EMAIL, PREVIEW_LOGIN_RELINK } from "./env";
import { RETURN_URL_HEADER, signInPath } from "./return-url";

/** The signed-in customer for this request (memoised), or null. */
export const getCustomer = cache(async (): Promise<CustomerContext | null> => {
  if (DEV_BYPASS_CUSTOMER_EMAIL) return resolveCustomerContext({ clerkUserId: null, email: DEV_BYPASS_CUSTOMER_EMAIL });
  const { userId } = await auth();
  if (!userId) return null;
  const user = await currentUser();
  const primary = user?.primaryEmailAddress;
  // Only verified emails can claim an existing (e.g. Shopify) customer record.
  if (!primary || primary.verification?.status !== "verified") return null;
  const identity = { clerkUserId: userId, email: primary.emailAddress };
  const customer = await resolveCustomerContext(identity);
  // Preview deploys only: a production customer's row still carries their production Clerk id.
  if (!customer && PREVIEW_LOGIN_RELINK) return relinkPreviewLogin(identity);
  return customer;
});

/** Where a signed-in login with no customer account is sent, instead of back to sign-in. */
export const LOGIN_NOT_LINKED_PATH = "/login-not-linked";

/** Pages a customer may be sent back to after onboarding (open-redirect safe). */
export function safeNext(raw: unknown): string {
  // Same-site paths only: no scheme-relative ("//x") or backslash ("/\\x") tricks.
  return typeof raw === "string" && raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("\\") ? raw : "/register";
}

/**
 * Gate for every signed-in page. Signed-out visitors go to sign-in and come
 * back to this page. A Clerk session with no customer account (email not
 * verified, a different login already on the account, or a disabled account)
 * goes to LOGIN_NOT_LINKED_PATH: sending it to sign-in would loop, because
 * Clerk's sign-in bounces an active session straight back here. New
 * customers go through onboarding first and then come back to `next`, so a
 * QR deep link (/register?kit=…) survives sign-up.
 */
export async function requireCustomer(opts: { allowOnboarding?: boolean; next?: string } = {}): Promise<CustomerContext> {
  const customer = await getCustomer();
  // Back to this exact page after signing in (the proxy passes the requested path).
  if (!customer) {
    if (!DEV_BYPASS_CUSTOMER_EMAIL && (await auth()).userId) redirect(LOGIN_NOT_LINKED_PATH as never);
    redirect(signInPath((await headers()).get(RETURN_URL_HEADER) ?? opts.next) as never);
  }
  if (customer.needsOnboarding && !opts.allowOnboarding) {
    redirect(`/onboarding${opts.next ? `?next=${encodeURIComponent(opts.next)}` : ""}` as never);
  }
  return customer;
}
