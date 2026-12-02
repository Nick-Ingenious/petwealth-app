/**
 * Lets the Petwealth Android app open kit QR links (App Links), like the iPhone file next door.
 * ANDROID_APP_CERT_SHA256 is the app signing certificate's SHA-256 from Play Console (App
 * integrity), comma separated if there's more than one. Until it's set this lists no apps, and
 * the links open on the web.
 */
export const dynamic = "force-dynamic";

export function GET() {
  const fingerprints = (process.env.ANDROID_APP_CERT_SHA256 ?? "")
    .split(",")
    .map((f) => f.trim().toUpperCase())
    .filter((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f));
  if (!fingerprints.length) return Response.json([]);
  return Response.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: "com.petwealth.app", sha256_cert_fingerprints: fingerprints },
    },
  ]);
}
