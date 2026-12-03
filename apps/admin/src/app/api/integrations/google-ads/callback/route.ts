import { timingSafeEqual } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { can, googleOAuthClient, saveGoogleConnection, syncGoogleNow } from "@petwealth/api";
import { AdsApiError, exchangeGoogleCode, listGoogleAdsAccounts } from "@petwealth/integrations/ads";
import { getStaff } from "@/lib/auth";
import { FLASH_COOKIE, OAUTH_PATH, STATE_COOKIE, redirectUri, secureCookies } from "@/lib/google-ads-oauth";

export const maxDuration = 300;

const sameState = (a: string | undefined, b: string | null) =>
  !!a && !!b && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Google sends the user back here with a one-time code after the consent screen. */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const done = (outcome: "connected" | "error", message?: string) => {
    const res = NextResponse.redirect(new URL(`/acquisition?google=${outcome}`, origin));
    res.cookies.delete({ name: STATE_COOKIE, path: OAUTH_PATH });
    if (message) {
      res.cookies.set(FLASH_COOKIE, message.slice(0, 300), { httpOnly: true, secure: secureCookies(), sameSite: "lax", path: "/acquisition", maxAge: 60 });
    }
    return res;
  };

  const staff = await getStaff();
  if (!staff) return done("error", "Your session expired. Sign in and connect again.");
  if (!can(staff, "acquisition.manage")) return NextResponse.redirect(new URL("/access-denied?need=acquisition.manage", origin));

  const q = req.nextUrl.searchParams;
  if (!sameState(req.cookies.get(STATE_COOKIE)?.value, q.get("state"))) {
    return done("error", "That sign-in link expired or was opened in another browser. Connect again.");
  }
  if (q.get("error")) {
    return done("error", q.get("error") === "access_denied" ? "Google sign-in was cancelled." : `Google sign-in failed: ${q.get("error")}`);
  }
  const code = q.get("code");
  const client = googleOAuthClient();
  if (!code || !client) return done("error", "Google sign-in didn't return a code. Connect again.");

  try {
    const signIn = await exchangeGoogleCode({ ...client, redirectUri: redirectUri(req), code });
    const accounts = await listGoogleAdsAccounts({
      accessToken: signIn.accessToken,
      developerToken: process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim() || null,
      apiVersion: process.env.GOOGLE_ADS_API_VERSION?.trim() || undefined,
    });
    const { selected } = await saveGoogleConnection(staff, { refreshToken: signIn.refreshToken, email: signIn.email, accounts });
    // Fill the last 90 days in the background once an account is picked, so the page has history right away.
    if (selected.length) after(() => syncGoogleNow({ days: 90 }).catch((e) => console.error("[google-ads] backfill failed", e)));
    if (!accounts.length) return done("error", `Signed in as ${signIn.email ?? "that Google account"}, but it can't see any Google Ads accounts. Ask an account admin to invite it, then connect again.`);
    return done("connected");
  } catch (e) {
    console.error("[google-ads] connect failed", e);
    return done("error", e instanceof AdsApiError ? e.message : "Connecting Google Ads failed. The error has been logged.");
  }
}
