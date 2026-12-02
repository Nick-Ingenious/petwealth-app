/**
 * Lets the Petwealth iPhone app open kit QR links (Universal Links). With the app installed, the
 * camera opens /activate?kit_id=… (and the /register?kit=… it redirects to) in the app instead of
 * Safari; without it they keep working on the web. The app lists this domain in app.json
 * (ios.associatedDomains). Apple caches this file, so changes can take a day to reach phones.
 */
const APPLE_APP_ID = "5XDN9783NA.com.petwealth.app"; // Team ID (Petwell Inc) + bundle ID

export const dynamic = "force-static";

export function GET() {
  return Response.json({
    applinks: {
      details: [
        {
          appIDs: [APPLE_APP_ID],
          components: [
            { "/": "/activate", comment: "Kit tube QR codes" },
            { "/": "/register", comment: "Where the web sends kit QR codes" },
          ],
        },
      ],
    },
  });
}
