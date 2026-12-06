/**
 * FedEx pickups for return mailers: instead of dropping the mailer off, the
 * customer books a FedEx driver to collect it from their door.
 *
 *   pickup days ──► schedule ──► mailer switched to a printed label (a driver
 *        │                       can't use the counter QR code), then FedEx
 *        │                       books the pickup; confirmation kept on the mailer
 *        ▼
 *   cancel ──► FedEx cancels; the printed label stays, so they can still drop it off
 *
 * Free to the customer: Petwealth's FedEx account pays, as for every return.
 */
import { and, desc, eq, getDb, schema as s, type ShipmentPickup } from "@petwealth/db";
import { CarrierError, getCarrier, type Address, type Carrier, type PickupDay, type Pickups } from "@petwealth/integrations/carrier";
import { z } from "zod";
import { recordEvent } from "../audit";
import { fedexPickupsEnabled } from "../config";
import { customerActor, type CustomerContext } from "../context";
import { conflict, invalid, notFound } from "../errors";
import { switchMyMailerToPrintedLabel } from "./returns";

export type PickupOptions = { carrier?: Carrier & Pickups; env?: Record<string, string | undefined> };

const time = z.string().regex(/^\d{2}:\d{2}$/, "Choose a time.");
export const pickupRequestSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a day."),
    readyTime: time,
    latestTime: time,
    instructions: z
      .string()
      .trim()
      .max(40, "Keep the note for the driver under 40 characters.")
      .optional()
      .transform((v) => v || null),
  })
  .refine((v) => v.readyTime < v.latestTime, { message: "The latest time has to be after the ready time.", path: ["latestTime"] });

async function myMailer(ctx: CustomerContext, shipmentId: string, env?: Record<string, string | undefined>) {
  if (!fedexPickupsEnabled(env)) throw conflict("FedEx pickups aren't available yet. Drop your mailer off at a FedEx location instead.");
  const shipment = await getDb().query.shipments.findFirst({
    where: and(eq(s.shipments.id, shipmentId), eq(s.shipments.customerId, ctx.customerId), eq(s.shipments.direction, "return")),
    with: {
      kits: true,
      customer: { with: { addresses: { orderBy: [desc(s.addresses.isDefault), desc(s.addresses.createdAt)] } } },
    },
  });
  if (!shipment) throw notFound("Mailer");
  if (shipment.status !== "label_created") throw conflict("This mailer is already on its way, so a pickup can't be booked.");
  const customer = shipment.customer!;
  const a = customer.addresses[0];
  if (!a) throw invalid("Add your address first, so FedEx knows where to come.");
  const address: Address = {
    name: [customer.firstName, customer.lastName].filter(Boolean).join(" ") || customer.email,
    phone: customer.phone ?? "",
    line1: a.line1,
    line2: a.line2,
    city: a.city,
    region: a.region,
    postalCode: a.postalCode,
    country: a.country,
  };
  return { shipment, address };
}

/** FedEx's own reason, without the request path and error codes. */
function fedexReason(e: unknown): string {
  if (e instanceof CarrierError && Array.isArray(e.details)) {
    const msg = (e.details as { message?: string }[]).map((d) => d.message).find(Boolean);
    if (msg) return msg.replace(/\s+/g, " ").trim();
  }
  return "FedEx didn't respond";
}

/** Where the pickup will be: the address on the customer's account, as FedEx will get it. */
function addressLine(a: Address) {
  return [a.line1, a.line2, `${a.city}, ${a.region} ${a.postalCode}`].filter(Boolean).join(", ");
}

/** The days FedEx can come to the customer's address, and the times on each. */
export async function getMyPickupDays(
  ctx: CustomerContext,
  shipmentId: string,
  opts: PickupOptions = {},
): Promise<{ address: string; phone: string | null; days: PickupDay[] }> {
  const { address } = await myMailer(ctx, shipmentId, opts.env);
  if (!address.phone) return { address: addressLine(address), phone: null, days: [] };
  let days: PickupDay[];
  try {
    days = await (opts.carrier ?? getCarrier()).pickupDays(address);
  } catch (e) {
    console.error("[pickups] availability failed", e);
    throw invalid(`We couldn't check FedEx pickup times: ${fedexReason(e)}. Please try again, or drop your mailer off at a FedEx location.`);
  }
  return { address: addressLine(address), phone: address.phone, days: days.slice(0, 7) };
}

/** Book the pickup. Switches the mailer to a printed label first if it still has a QR code. */
export async function scheduleMyPickup(ctx: CustomerContext, shipmentId: string, input: unknown, opts: PickupOptions = {}) {
  const v = pickupRequestSchema.parse(input);
  let { shipment, address } = await myMailer(ctx, shipmentId, opts.env);
  if (shipment.pickup) throw conflict("A FedEx pickup is already booked for this mailer. Cancel it first to choose another time.");
  if (!address.phone) throw invalid("Add your phone number in My Information first. FedEx needs it to book a pickup.");
  const carrier = opts.carrier ?? getCarrier();

  if (shipment.labelFormat !== "pdf") {
    await switchMyMailerToPrintedLabel(ctx, shipmentId, { carrier });
    ({ shipment, address } = await myMailer(ctx, shipmentId, opts.env));
  }

  let booked;
  try {
    booked = await carrier.schedulePickup({
      address,
      date: v.date,
      readyTime: v.readyTime,
      latestTime: v.latestTime,
      packageCount: 1,
      weightLbs: 1,
      trackingNumber: shipment.trackingNumber ?? undefined,
      instructions: v.instructions ?? undefined,
    });
  } catch (e) {
    console.error("[pickups] schedule failed", e);
    throw invalid(
      `FedEx couldn't book that pickup: ${fedexReason(e)}. Try another day or time. Your printable label is ready, so you can also drop your mailer off at a FedEx location.`,
    );
  }

  const pickup: ShipmentPickup = {
    confirmationCode: booked.confirmationCode,
    location: booked.location,
    date: v.date,
    readyTime: v.readyTime,
    latestTime: v.latestTime,
    instructions: v.instructions,
    scheduledAt: new Date().toISOString(),
  };
  await getDb().transaction(async (tx) => {
    await tx.update(s.shipments).set({ pickup }).where(eq(s.shipments.id, shipmentId));
    await recordEvent(tx, {
      entityType: "shipment",
      entityId: shipmentId,
      type: "shipment.pickup_scheduled",
      ...customerActor(ctx),
      payload: { ...pickup },
    });
  });
  return pickup;
}

/** Cancel a booked pickup. The printed label stays, so the mailer can still be dropped off. */
export async function cancelMyPickup(ctx: CustomerContext, shipmentId: string, opts: PickupOptions = {}) {
  const { shipment } = await myMailer(ctx, shipmentId, opts.env);
  const pickup = shipment.pickup;
  if (!pickup) return { ok: true as const };
  try {
    await (opts.carrier ?? getCarrier()).cancelPickup(pickup);
  } catch (e) {
    console.error("[pickups] cancel failed", e);
    throw invalid(`FedEx couldn't cancel the pickup: ${fedexReason(e)}. Please try again, or call FedEx at 1-800-463-3339 with confirmation number ${pickup.confirmationCode}.`);
  }
  await getDb().transaction(async (tx) => {
    await tx.update(s.shipments).set({ pickup: null }).where(eq(s.shipments.id, shipmentId));
    await recordEvent(tx, {
      entityType: "shipment",
      entityId: shipmentId,
      type: "shipment.pickup_cancelled",
      ...customerActor(ctx),
      payload: { confirmationCode: pickup.confirmationCode, date: pickup.date },
    });
  });
  return { ok: true as const };
}
