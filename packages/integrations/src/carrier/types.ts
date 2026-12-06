/**
 * Carrier-neutral shipping interface. Services depend only on this, so FedEx
 * can be swapped, mocked in tests, or joined by another carrier later.
 */

export interface Address {
  name: string;
  company?: string | null;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  region: string;
  postalCode: string;
  country: string;
}

export interface ReturnShipmentRequest {
  /** Our RMA number, printed on the label / shown under the QR code. */
  rmaNumber: string;
  /** The customer (pickup / drop-off origin). */
  from: Address;
  /** The lab. */
  to: Address;
  /** The customer's account email — FedEx Returns ties the RMA to it. */
  customerEmail: string;
  kitCount: number;
  weightLbs: number;
  /** Printed in the label's REF field, e.g. the kit codes in the mailer. Defaults to the RMA number. */
  reference?: string;
}

export type LabelFormat = "qr_png" | "pdf";

export interface CreatedShipment {
  trackingNumber: string;
  label: { format: LabelFormat; mimeType: string; contentBase64: string };
  /** The carrier's own id for the return (FedEx Returns rmaId), for support lookups. */
  carrierReference?: string;
  /** What the label costs at our account rates, when the carrier says (FedEx Ship API). QR returns are priced later. */
  chargeCents?: number;
}

export type TrackStatus = "label_created" | "in_transit" | "out_for_delivery" | "delivered" | "exception" | "unknown";

export interface TrackingUpdate {
  trackingNumber: string;
  status: TrackStatus;
  description: string | null;
  occurredAt: Date | null;
  pickedUpAt: Date | null;
  deliveredAt: Date | null;
  /** What the carrier says it shipped, used to price the shipment. Absent when it doesn't say. */
  serviceType?: string | null;
  weightLbs?: number | null;
  originPostalCode?: string | null;
  destinationPostalCode?: string | null;
}

export interface RateQuoteRequest {
  fromPostalCode: string;
  toPostalCode: string;
  /** Carrier service, e.g. FEDEX_2_DAY, FEDEX_GROUND. */
  serviceType: string;
  weightLbs: number;
  /** Delivery to a home (FedEx Home Delivery rates for Ground). */
  residential: boolean;
  /** Dropped off at a FedEx location (returns) rather than picked up. */
  dropoff: boolean;
}

export interface RateQuote {
  /** Net charge at our account rates, surcharges included. */
  cents: number;
  serviceType: string;
}

export interface Carrier {
  readonly name: "fedex" | "test";
  createReturnShipment(req: ReturnShipmentRequest): Promise<CreatedShipment>;
  /** A printable PDF return label, for drop-off points that can't scan a QR code. */
  createPrintedReturnShipment(req: ReturnShipmentRequest): Promise<CreatedShipment>;
  track(trackingNumbers: string[]): Promise<TrackingUpdate[]>;
  /** Today's price at our account rates for a shipment like this one. */
  quoteRate(req: RateQuoteRequest): Promise<RateQuote>;
}

/** A day the carrier can pick up from an address, with the times it offers (24h "HH:MM"). */
export interface PickupDay {
  /** "YYYY-MM-DD", in the pickup address's local time. */
  date: string;
  /** When the package can be ready, earliest first. */
  readyTimes: string[];
  /** Latest time someone is there to hand it over, earliest first. */
  latestTimes: string[];
  defaultReadyTime: string | null;
  defaultLatestTime: string | null;
}

export interface PickupRequest {
  /** Where the driver collects the package (the customer's home). */
  address: Address;
  /** "YYYY-MM-DD" */
  date: string;
  /** "HH:MM", local to the address. */
  readyTime: string;
  /** "HH:MM", local to the address. */
  latestTime: string;
  packageCount: number;
  weightLbs: number;
  /** Tracking number of the label already on the package. */
  trackingNumber?: string;
  /** Short note for the driver, e.g. "Front porch". */
  instructions?: string;
}

export interface ScheduledPickup {
  confirmationCode: string;
  /** The carrier's dispatch location code, needed to cancel. */
  location: string;
}

/** Booking a driver to collect a labelled package from the customer's door. */
export interface Pickups {
  /** The next days the carrier can pick up from this address. */
  pickupDays(address: Address): Promise<PickupDay[]>;
  schedulePickup(req: PickupRequest): Promise<ScheduledPickup>;
  cancelPickup(pickup: ScheduledPickup & { date: string }): Promise<void>;
}

/** `retryable` = worth trying again later (timeouts, 5xx, rate limits). */
export class CarrierError extends Error {
  override name = "CarrierError";
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** The RMA number already belongs to another return on the account (e.g. the old system). A fresh number fixes it. */
export class RmaInUseError extends CarrierError {
  override name = "RmaInUseError";
  constructor(readonly rmaNumber: string) {
    super(`RMA ${rmaNumber} is already used in FedEx Returns by a different return (probably the old system).`, false);
  }
}
