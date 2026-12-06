/**
 * Return-shipping rules shared by the customer portal, admin and API.
 *
 * Customers register one or more tubes together; everything registered in one
 * go ships back in ONE mailer with ONE FedEx code (QR or label) and one RMA.
 */
import { z } from "zod";
import { addressSchema } from "./customer";
import { kitCodeSchema } from "./validators";

/** Mailer capacity, from the customer app: "Up to 10 tubes." */
export const MAX_KITS_PER_MAILER = 10;

/** Days the customer has to drop the mailer off after collecting the sample. */
export const DROP_OFF_WITHIN_DAYS = 6;

/** A pickup day, "2026-12-08" → "Tuesday, December 8". The date is local to the address, so no time zone math. */
export function formatPickupDate(date: string, opts: { short?: boolean } = {}): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: opts.short ? "short" : "long",
    month: opts.short ? "short" : "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** A pickup time, "13:30" → "1:30 PM". */
export function formatPickupTime(time: string): string {
  const [h, m] = time.split(":").map(Number) as [number, number];
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Customer-facing return authorisation number, e.g. 100172 → "PWR0100172". */
export function formatRma(shipmentNumber: number): string {
  return `PWR${String(shipmentNumber).padStart(7, "0")}`;
}

export const kitRegistrationSchema = z.object({
  kits: z
    .array(z.object({ kitCode: kitCodeSchema, petId: z.uuid("Choose which pet this kit is for") }))
    .min(1, "Scan at least one kit")
    .max(MAX_KITS_PER_MAILER, `A mailer holds up to ${MAX_KITS_PER_MAILER} tubes. Register the rest separately`)
    .refine((kits) => new Set(kits.map((k) => k.kitCode)).size === kits.length, "The same kit was scanned twice"),
  /** Saved as the default address when the customer has none yet, so registering isn't a dead end. */
  address: addressSchema.optional(),
});
export type KitRegistration = z.infer<typeof kitRegistrationSchema>;
