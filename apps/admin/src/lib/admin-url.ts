import "server-only";

/**
 * This app's address, for links in team emails. Production always uses the admin domain:
 * a request may arrive on the vercel.app address. Elsewhere it's the origin of the request.
 */
export function adminUrl(requestOrigin: string): string {
  return process.env.ADMIN_URL?.trim() || (process.env.VERCEL_ENV === "production" ? "https://admin.petwealth.com" : requestOrigin);
}
