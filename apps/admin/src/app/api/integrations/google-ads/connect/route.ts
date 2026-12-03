import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { can, googleOAuthClient, secretKey } from "@petwealth/api";
import { googleAuthUrl } from "@petwealth/integrations/ads";
import { getStaff } from "@/lib/auth";
import { FLASH_COOKIE, OAUTH_PATH, STATE_COOKIE, redirectUri, secureCookies } from "@/lib/google-ads-oauth";

/** "Connect Google Ads": send the staff member to Google's consent screen. */
export async function GET(req: NextRequest) {
  const staff = await getStaff();
  if (!staff) return NextResponse.redirect(new URL("/acquisition", req.nextUrl.origin));
  if (!can(staff, "acquisition.manage")) return NextResponse.redirect(new URL("/access-denied?need=acquisition.manage", req.nextUrl.origin));

  const client = googleOAuthClient();
  if (!client || !secretKey()) {
    const res = NextResponse.redirect(new URL("/acquisition?google=error", req.nextUrl.origin));
    res.cookies.set(FLASH_COOKIE, "Google Ads sign-in isn't set up yet: the OAuth client or encryption key is missing.", {
      httpOnly: true,
      secure: secureCookies(),
      sameSite: "lax",
      path: "/acquisition",
      maxAge: 60,
    });
    return res;
  }

  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(googleAuthUrl({ clientId: client.clientId, redirectUri: redirectUri(req), state }));
  // Lax so the cookie comes back on Google's top-level redirect to the callback.
  res.cookies.set(STATE_COOKIE, state, { httpOnly: true, secure: secureCookies(), sameSite: "lax", path: OAUTH_PATH, maxAge: 600 });
  return res;
}
