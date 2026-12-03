import "server-only";
import type { NextRequest } from "next/server";

/** Cookies scoped to the OAuth routes; the flash one is read by /acquisition. */
export const STATE_COOKIE = "pw_gads_state";
export const FLASH_COOKIE = "pw_gads_flash";
export const OAUTH_PATH = "/api/integrations/google-ads";

/**
 * Where Google sends the user back. Must match an "Authorized redirect URI"
 * on the OAuth client exactly, so it is built from the host the user is on.
 */
export const redirectUri = (req: NextRequest) => `${req.nextUrl.origin}${OAUTH_PATH}/callback`;

export const secureCookies = () => process.env.NODE_ENV === "production";
