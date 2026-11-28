import { NextResponse, type NextRequest } from "next/server";
import { normalizeKitCode } from "@petwealth/domain";

/**
 * Kit tube QR codes open /activate?kit_id=CFEC-500-000. That's the path the old
 * app printed on ~29,600 tubes still in circulation, and new kit IDs use it too
 * (see `kitQrUrl`). Send them to the register page with the code filled in.
 * Only the kit code is carried over; anything else in the URL is dropped.
 */
export function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("kit_id") ?? "";
  const code = normalizeKitCode(raw).replace(/[^A-Z0-9-]/g, "").slice(0, 20);
  const target = new URL(code ? `/register?kit=${encodeURIComponent(code)}` : "/register", req.nextUrl.origin);
  return NextResponse.redirect(target, 308);
}
