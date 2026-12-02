/**
 * Links from outside the app (camera, Safari, email). The portal sends /activate?kit_id=… on to
 * /register?kit=…, so either can arrive here; both go through /activate, which holds the kit
 * through sign-in. Everything else opens as is.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const url = new URL(path, "https://app.petwealth.com");
    // petwealth://register?kit=… puts "register" in the host; https links have it in the path.
    const route = url.protocol.startsWith("http") ? url.pathname : `/${url.host}${url.pathname}`.replace(/\/+$/, "");
    if (route === "/register") {
      const kit = url.searchParams.get("kit") ?? url.searchParams.get("code");
      if (kit) return `/activate?kit_id=${encodeURIComponent(kit)}`;
    }
  } catch {
    // Not a URL we understand: let the router try it.
  }
  return path;
}
