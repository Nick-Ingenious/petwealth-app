import { randomInt } from "node:crypto";
import QRCode from "qrcode";
import type {
  Address,
  Carrier,
  CreatedShipment,
  PickupDay,
  PickupRequest,
  Pickups,
  RateQuote,
  RateQuoteRequest,
  ReturnShipmentRequest,
  ScheduledPickup,
  TrackingUpdate,
} from "./types";

const MINUTE = 60_000;

/**
 * Development/test carrier — NEVER used in production (see getCarrier).
 *
 * Produces a real, scannable QR code and simulates tracking from the label's
 * age, which is encoded in the tracking number, so it is stateless:
 *   < 10 min  label_created
 *   < 30 min  in_transit (picked up at +10 min)
 *   ≥ 30 min  delivered  (at +30 min)
 */
export class TestCarrier implements Carrier, Pickups {
  readonly name = "test" as const;

  constructor(private readonly now: () => number = Date.now) {}

  async createReturnShipment(req: ReturnShipmentRequest): Promise<CreatedShipment> {
    // Timestamp first (read back by track()), then 9 random digits so tests running at once never collide.
    const trackingNumber = `TEST${Math.floor(this.now() / 1000)}${String(randomInt(1e9)).padStart(9, "0")}`;
    const png = await QRCode.toBuffer(`PETWEALTH-TEST-RETURN|${req.rmaNumber}|${trackingNumber}`, { width: 512, margin: 2 });
    return { trackingNumber, label: { format: "qr_png", mimeType: "image/png", contentBase64: png.toString("base64") } };
  }

  async createPrintedReturnShipment(req: ReturnShipmentRequest): Promise<CreatedShipment> {
    const trackingNumber = `TEST${Math.floor(this.now() / 1000)}${String(randomInt(1e9)).padStart(9, "0")}`;
    const pdf = testLabelPdf(`PETWEALTH TEST RETURN LABEL  ${req.rmaNumber}  ${trackingNumber}`);
    return { trackingNumber, label: { format: "pdf", mimeType: "application/pdf", contentBase64: pdf.toString("base64") }, chargeCents: 1500 };
  }

  /** The next five weekdays, from 8 AM. */
  async pickupDays(_address: Address): Promise<PickupDay[]> {
    const times = (from: number, to: number) => Array.from({ length: (to - from) * 2 + 1 }, (_, i) => `${String(from + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
    const days: PickupDay[] = [];
    for (let d = 1; days.length < 5; d++) {
      const date = new Date(this.now() + d * 864e5);
      if (date.getUTCDay() === 0 || date.getUTCDay() === 6) continue;
      days.push({ date: date.toISOString().slice(0, 10), readyTimes: times(8, 16), latestTimes: times(12, 20), defaultReadyTime: "12:00", defaultLatestTime: "18:00" });
    }
    return days;
  }

  async schedulePickup(_req: PickupRequest): Promise<ScheduledPickup> {
    return { confirmationCode: `TEST${String(randomInt(1e6)).padStart(6, "0")}`, location: "TEST" };
  }

  async cancelPickup(_pickup: ScheduledPickup & { date: string }): Promise<void> {}

  /** A made-up but stable price: $10 plus $2 a pound, $3 more to a home. */
  async quoteRate(req: RateQuoteRequest): Promise<RateQuote> {
    return { cents: 1000 + Math.round(req.weightLbs * 200) + (req.residential ? 300 : 0), serviceType: req.serviceType };
  }

  async track(trackingNumbers: string[]): Promise<TrackingUpdate[]> {
    return trackingNumbers.map((trackingNumber) => {
      const created = Number(/^TEST(\d{10})/.exec(trackingNumber)?.[1]) * 1000;
      if (!created) {
        return { trackingNumber, status: "unknown", description: "Not a test tracking number", occurredAt: null, pickedUpAt: null, deliveredAt: null };
      }
      const age = this.now() - created;
      const pickedUpAt = age >= 10 * MINUTE ? new Date(created + 10 * MINUTE) : null;
      const deliveredAt = age >= 30 * MINUTE ? new Date(created + 30 * MINUTE) : null;
      const status = deliveredAt ? "delivered" : pickedUpAt ? "in_transit" : "label_created";
      return {
        trackingNumber,
        status,
        description: { delivered: "Delivered to lab", in_transit: "Picked up by FedEx", label_created: "Label created" }[status],
        occurredAt: deliveredAt ?? pickedUpAt ?? new Date(created),
        pickedUpAt,
        deliveredAt,
      };
    });
  }
}

/** A one-line, valid PDF so test labels open in a browser. Test only. */
function testLabelPdf(text: string): Buffer {
  const safe = text.replace(/[()\\]/g, "");
  const stream = `BT /F1 14 Tf 40 740 Td (${safe}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}
