import {
  KIT_CLOSE_REASON_META,
  KIT_CLOSE_REASONS,
  KIT_STATUS_META,
  KIT_STATUSES,
  type KitCloseReason,
  type KitStatus,
} from "@petwealth/domain";
import { formatDateTime } from "@/lib/format";

export interface EventRow {
  id: string;
  entityId: string;
  type: string;
  actorType: string;
  actorLabel: string | null;
  payload: Record<string, unknown>;
  occurredAt: Date;
}

const isStatus = (v: unknown): v is KitStatus =>
  typeof v === "string" && (KIT_STATUSES as readonly string[]).includes(v);
const isCloseReason = (v: unknown): v is KitCloseReason =>
  typeof v === "string" && (KIT_CLOSE_REASONS as readonly string[]).includes(v);

const LABELS: Record<string, string> = {
  "order.created": "Order placed",
  "order.cancelled": "Order cancelled",
  "order.refunded": "Order refunded in Shopify",
  "order.needs_attention": "⚠ Needs attention",
  "membership.cancelled": "Membership ended",
  "membership.shopify_cancelled": "Subscription cancelled in Shopify",
  "order.note": "Note added",
  "order.tracking_added": "Outbound tracking added",
  "order.tracking_updated": "Outbound tracking changed",
  "order.wholesale_recorded": "Wholesale order recorded",
  "order.wholesale_updated": "Wholesale order updated",
  "kit.created": "Kit ordered",
  "kit.reset": "Kit ID removed, waiting for its tube again",
  "kit.deleted": "Kit deleted",
  "kit.shipping_exception": "⚠ FedEx shipping exception",
  "shipment.created": "Return mailer opened",
  "shipment.label_created": "FedEx return code created",
  "shipment.label_failed": "⚠ FedEx return code failed",
  "shipment.in_transit": "Picked up by FedEx",
  "shipment.delivered": "Delivered to lab",
  "shipment.exception": "⚠ FedEx exception",
  "customer.updated": "Customer details updated",
  "pet.updated": "Pet details updated",
  "referral.earned": "Referral reward earned (order shipped)",
  "referral.rewarded": "Referral reward code sent",
};

export function describeEvent(e: EventRow): string {
  if (e.type === "kit.status_changed" && e.payload.to === "closed") {
    const reason = isCloseReason(e.payload.reason)
      ? `: ${KIT_CLOSE_REASON_META[e.payload.reason].label}`
      : "";
    const replacement =
      typeof e.payload.replacementKitCode === "string"
        ? `, replaced by ${e.payload.replacementKitCode}`
        : "";
    return `Closed out${reason}${replacement}`;
  }
  if (e.type === "kit.replacement_linked") {
    return typeof e.payload.replacesKitCode === "string"
      ? `Sent as a replacement for ${e.payload.replacesKitCode}`
      : "Sent as a replacement kit";
  }
  // Recorded by a support data fix when a kit ID was mistyped.
  if (e.type === "kit.code_corrected" || e.type === "kit.replacement_corrected") {
    const from = typeof e.payload.from === "string" ? e.payload.from : null;
    const to = typeof e.payload.to === "string" ? e.payload.to : null;
    const what = e.type === "kit.code_corrected" ? "Kit ID corrected" : "Replacement kit ID corrected";
    return from && to ? `${what} from ${from} to ${to}` : what;
  }
  if (e.type === "kit.pet_changed" || e.type === "kit.pet_corrected") {
    const from = typeof e.payload.from === "string" ? e.payload.from : null;
    const to = typeof e.payload.to === "string" ? e.payload.to : null;
    const review = e.payload.summariesUnapproved ? ". Summary needs review again" : "";
    return `${from && to ? `Pet changed from ${from} to ${to}` : "Pet changed"}${review}`;
  }
  if (e.type === "kit.status_changed" && isStatus(e.payload.to)) {
    const pet = typeof e.payload.petName === "string" ? ` (${e.payload.petName})` : "";
    return `${KIT_STATUS_META[e.payload.to].label}${pet}`;
  }
  if (
    e.type === "order.wholesale_updated" &&
    e.payload.before &&
    typeof e.payload.before === "object"
  ) {
    const before = e.payload.before as Record<string, unknown>;
    const fields: [string, string][] = [
      ["account", "company"],
      ["orderDate", "date"],
      ["totalCents", "total"],
      ["kits", "kits"],
      ["note", "note"],
    ];
    const changed = fields
      .filter(([k]) => JSON.stringify(before[k]) !== JSON.stringify(e.payload[k]))
      .map(([, label]) => label);
    if (changed.length) return `Wholesale order updated: ${listOf(changed)}`;
  }
  const code = typeof e.payload.code === "string" ? e.payload.code : null;
  if (e.type === "referral.joined") return `Referral order, code ${code ?? "unknown"}`;
  if (e.type === "referral.not_counted") {
    const why = typeof e.payload.reason === "string" ? `: ${e.payload.reason.toLowerCase()}` : "";
    return `Referral code ${code ?? ""} used, not counted${why}`;
  }
  if (e.type === "referral.void") return `Referral cancelled, no reward${code ? ` (code ${code})` : ""}`;
  if (e.type === "referral.rewarded" && code) return `Referral reward code sent: ${code}`;
  return LABELS[e.type] ?? e.type;
}

const listOf = (words: string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

/** Audit timeline (newest first) built from the `events` table. */
export function Timeline({
  events,
  kitCodes,
}: {
  events: EventRow[];
  kitCodes?: Map<string, string | null>;
}) {
  if (!events.length) return <p className="text-sm text-ink-muted">No activity yet.</p>;
  return (
    <ol className="relative ml-1 space-y-5 border-l border-line pl-6">
      {events.map((e) => {
        const code = kitCodes?.get(e.entityId);
        return (
          <li key={e.id} className="relative">
            <span
              className="absolute -left-[29px] top-1.5 size-2.5 rounded-full bg-brand-500 ring-4 ring-surface"
              aria-hidden
            />
            <p className="text-sm font-medium text-ink">
              {describeEvent(e)}
              {code ? <span className="ml-2 font-mono text-xs text-ink-muted">{code}</span> : null}
            </p>
            <p className="text-xs text-ink-subtle">
              {formatDateTime(e.occurredAt)} · {e.actorLabel ?? e.actorType}
              {typeof e.payload.note === "string" ? `: “${e.payload.note}”` : ""}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
