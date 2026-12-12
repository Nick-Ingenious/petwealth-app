import type { Address } from "@petwealth/integrations/carrier";

/**
 * The lab's address for printed return labels (the Ship API fallback). QR
 * returns don't use it — FedEx holds the lab's address under
 * FEDEX_RETURN_SHIP_TO_ADDRESS_ID — and production always uses QR returns, so
 * a placeholder stands in when LAB_SHIP_TO_* isn't set.
 */
export function labAddress(env: Record<string, string | undefined> = process.env): Address {
  const a: Address = {
    name: env.LAB_SHIP_TO_NAME ?? "Sample Receiving",
    // Only printed when set: the label already leads with LAB_SHIP_TO_NAME (e.g. "Petwealth Diagnostics").
    company: env.LAB_SHIP_TO_COMPANY?.trim() || null,
    phone: env.LAB_SHIP_TO_PHONE ?? "",
    line1: env.LAB_SHIP_TO_LINE1 ?? "",
    line2: env.LAB_SHIP_TO_LINE2 ?? null,
    city: env.LAB_SHIP_TO_CITY ?? "",
    region: env.LAB_SHIP_TO_REGION ?? "",
    postalCode: env.LAB_SHIP_TO_POSTAL_CODE ?? "",
    country: env.LAB_SHIP_TO_COUNTRY ?? "US",
  };
  if (labAddressConfigured(env)) return a;
  // A printed label to a made-up address would send real samples nowhere.
  if (env.VERCEL_ENV === "production") throw new Error("The lab's address isn't set (LAB_SHIP_TO_LINE1, LAB_SHIP_TO_CITY, LAB_SHIP_TO_POSTAL_CODE, LAB_SHIP_TO_PHONE).");
  return { ...a, phone: "5555550100", line1: "100 Example Lab Way", city: "Austin", region: "TX", postalCode: "78701" };
}

export function labAddressConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.LAB_SHIP_TO_LINE1?.trim() && env.LAB_SHIP_TO_CITY?.trim() && env.LAB_SHIP_TO_POSTAL_CODE?.trim() && env.LAB_SHIP_TO_PHONE?.trim());
}

/**
 * "Get a printable shipping label" on the kit page. Off until FedEx approves
 * our production Ship API labels (label validation) and the lab's address is
 * set; then set PRINTABLE_LABELS_ENABLED=true. Previews and local dev can turn
 * it on to try it against the FedEx sandbox.
 */
export function printableLabelsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.PRINTABLE_LABELS_ENABLED?.trim().toLowerCase() === "true";
}

/**
 * "Schedule a free FedEx pickup" on the kit page. Pickups need a printed label
 * on the mailer, so this also needs PRINTABLE_LABELS_ENABLED. Off until the
 * FedEx project behind our production keys has the Pickup Request API; then
 * set FEDEX_PICKUPS_ENABLED=true. Previews and local dev use the sandbox.
 */
export function fedexPickupsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.FEDEX_PICKUPS_ENABLED?.trim().toLowerCase() === "true" && printableLabelsEnabled(env);
}

/**
 * Shipments imported from the old app (legacy_id set) are history until
 * switchover: the old app still tracks them and messages those customers.
 * Set IMPORTED_SHIPMENTS_ACTIVE=true at switchover so the tracking poll and
 * "mail your sample" reminders take them over (docs/SWITCHOVER.md).
 */
export function importedShipmentsActive(env: Record<string, string | undefined> = process.env): boolean {
  return env.IMPORTED_SHIPMENTS_ACTIVE?.trim().toLowerCase() === "true";
}
