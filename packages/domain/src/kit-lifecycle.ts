/**
 * Kit lifecycle — the single source of truth for where a physical test kit is.
 *
 * Every status change in the system (admin UI, API, MCP, webhooks, crons) must
 * go through `assertKitTransition` so that the dashboard pipeline, customer
 * notifications, and audit trail can never disagree with each other.
 */

export const KIT_STATUSES = [
  "ordered",
  "label_created",
  "shipped",
  "delivered",
  "activated",
  "assigned",
  "sample_collected",
  "in_transit",
  "received_at_lab",
  "processing",
  "completed",
  "rerun",
  "cancelled",
  "closed",
] as const;
export type KitStatus = (typeof KIT_STATUSES)[number];

/** Statuses shown, in order, in the dashboard "Order & Test Pipeline". */
export const PIPELINE_STATUSES = KIT_STATUSES.filter(
  (s): s is Exclude<KitStatus, "rerun" | "cancelled" | "closed"> => s !== "rerun" && s !== "cancelled" && s !== "closed",
);

export const KIT_STATUS_META: Record<
  KitStatus,
  { label: string; description: string; tone: "neutral" | "info" | "progress" | "success" | "warning" | "danger" }
> = {
  ordered: { label: "Ordered", description: "Order received; kit not yet labelled.", tone: "neutral" },
  label_created: { label: "Label Created", description: "Outbound + return FedEx labels generated.", tone: "neutral" },
  shipped: { label: "Kit Shipped", description: "Kit handed to FedEx.", tone: "info" },
  delivered: { label: "Kit Delivered", description: "FedEx confirmed delivery to the customer.", tone: "info" },
  activated: { label: "Activated", description: "Customer scanned the kit QR code.", tone: "progress" },
  assigned: { label: "Assigned", description: "Kit linked to a pet.", tone: "progress" },
  sample_collected: { label: "Sample Collected", description: "Customer reported the sample collected.", tone: "progress" },
  in_transit: { label: "In Transit", description: "Return shipment on its way to the lab.", tone: "info" },
  received_at_lab: { label: "Received at Lab", description: "Lab scanned the kit in.", tone: "progress" },
  processing: { label: "Processing", description: "Sample is being run by the lab.", tone: "progress" },
  completed: { label: "Completed", description: "Results released to the customer.", tone: "success" },
  rerun: { label: "Rerun", description: "Lab result held; sample queued for rerun.", tone: "warning" },
  cancelled: { label: "Cancelled", description: "Kit voided before anything happened to it (refund or cancelled order).", tone: "danger" },
  closed: { label: "Closed Out", description: "Kit could not be completed (damaged, lost, or no result). See the close-out reason.", tone: "neutral" },
};

/**
 * Why staff closed out a kit that can't be completed normally. A closed kit is
 * final: it never shows as completed and never stays open in the pipeline.
 */
export const KIT_CLOSE_REASONS = ["damaged_in_transit", "lost_in_transit", "unable_to_process"] as const;
export type KitCloseReason = (typeof KIT_CLOSE_REASONS)[number];

export const KIT_CLOSE_REASON_META: Record<
  KitCloseReason,
  { label: string; description: string; customerTitle: string; customerMessage: string }
> = {
  damaged_in_transit: {
    label: "Damaged in Transit",
    description: "The sample arrived damaged and could not be tested.",
    customerTitle: "This kit was damaged in the mail",
    customerMessage: "Your sample was damaged on its way to our lab, so we weren't able to test it.",
  },
  lost_in_transit: {
    label: "Lost in Transit",
    description: "The sample never reached the lab.",
    customerTitle: "This kit didn't reach our lab",
    customerMessage: "Your sample was lost on its way to our lab, so we weren't able to test it.",
  },
  unable_to_process: {
    label: "Unable to Process",
    description: "The lab could not get a valid result (no internal control).",
    customerTitle: "We couldn't get a result from this sample",
    customerMessage: "Our lab wasn't able to get a reliable reading from this sample, so there is no result for this kit.",
  },
};

/**
 * Allowed transitions. Customers frequently skip optional steps (e.g. they
 * never tap "sample collected"), so the lab can receive a kit from any
 * post-shipment state.
 */
const BASE_TRANSITIONS: Record<KitStatus, readonly KitStatus[]> = {
  // A customer can scan + register a kit before we've recorded it as shipped
  // (e.g. outbound tracking not connected, or a kit bought at a vet).
  // ShipStation / Defender ship straight from the Shopify order, so a kit can
  // go from Ordered to Shipped without us creating a label.
  ordered: ["label_created", "shipped", "activated", "cancelled"],
  label_created: ["shipped", "activated", "cancelled"],
  shipped: ["delivered", "activated", "received_at_lab", "cancelled"],
  delivered: ["activated", "received_at_lab", "cancelled"],
  activated: ["assigned", "received_at_lab", "cancelled"],
  assigned: ["sample_collected", "in_transit", "received_at_lab", "cancelled"],
  sample_collected: ["in_transit", "received_at_lab", "cancelled"],
  in_transit: ["received_at_lab", "cancelled"],
  received_at_lab: ["processing", "rerun"],
  processing: ["completed", "rerun"],
  rerun: ["processing", "cancelled"],
  completed: ["rerun"],
  cancelled: [],
  closed: [],
};

/** Statuses a kit can be closed out from: every open one (not completed, cancelled or closed). */
export const CLOSABLE_STATUSES: readonly KitStatus[] = KIT_STATUSES.filter((s) => !["completed", "cancelled", "closed"].includes(s));

/** While a kit is in one of these, its customer can change which pet it is for. After that the lab has the sample, so staff do it. */
export const CUSTOMER_PET_CHANGE_STATUSES: readonly KitStatus[] = ["assigned", "sample_collected", "in_transit"];

/** Any open kit can also be closed out (see `KIT_CLOSE_REASONS`); a closed kit is final. */
const TRANSITIONS = Object.fromEntries(
  KIT_STATUSES.map((s) => [s, CLOSABLE_STATUSES.includes(s) ? [...BASE_TRANSITIONS[s], "closed"] : BASE_TRANSITIONS[s]]),
) as Record<KitStatus, readonly KitStatus[]>;

/** Statuses counted as "in progress" on the dashboard (customer is waiting on us or the lab). */
export const IN_PROGRESS_STATUSES: readonly KitStatus[] = [
  "in_transit",
  "received_at_lab",
  "processing",
  "rerun",
];

/** Statuses in which a kit is still open (not completed, cancelled or closed out). */
export const OPEN_STATUSES: readonly KitStatus[] = KIT_STATUSES.filter(
  (s) => s !== "completed" && s !== "cancelled" && s !== "closed",
);

export function allowedNextStatuses(from: KitStatus): readonly KitStatus[] {
  return TRANSITIONS[from];
}

export function canTransitionKit(from: KitStatus, to: KitStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Kit statuses whose waiting lab results staff can release to the customer. */
export const RELEASABLE_STATUSES: readonly KitStatus[] = ["received_at_lab", "processing", "rerun", "completed"];

/**
 * Whether staff can set a kit to Completed by hand. Completed tells the customer their results
 * are ready, so a result must be released and none can still be waiting for review.
 */
export function canCompleteKit(results: readonly { status: string }[]): boolean {
  return results.some((r) => r.status === "released") && !results.some((r) => r.status === "pending");
}

export class KitTransitionError extends Error {
  constructor(
    readonly from: KitStatus,
    readonly to: KitStatus,
  ) {
    super(
      from === to
        ? `Kit is already ${KIT_STATUS_META[from].label}.`
        : `A kit cannot move from ${KIT_STATUS_META[from].label} to ${KIT_STATUS_META[to].label}.`,
    );
    this.name = "KitTransitionError";
  }
}

export function assertKitTransition(from: KitStatus, to: KitStatus): void {
  if (!canTransitionKit(from, to)) throw new KitTransitionError(from, to);
}

/**
 * Customer email sent when a kit enters a status, if any. Matches what the old
 * app emailed customers; it never emailed when the kit
 * shipped out, so `shipped` has none.
 */
export const KIT_STATUS_EMAILS = ["kit_in_transit", "kit_received", "results_ready"] as const;
export type NotificationTemplate = (typeof KIT_STATUS_EMAILS)[number];

export function notificationForStatus(status: KitStatus): NotificationTemplate | null {
  switch (status) {
    case "in_transit":
      return "kit_in_transit";
    case "received_at_lab":
      return "kit_received";
    case "completed":
      return "results_ready";
    default:
      return null;
  }
}

/** Milestone timestamp column set when a kit enters a status. */
export function milestoneFieldFor(
  status: KitStatus,
): "shippedAt" | "activatedAt" | "receivedAt" | "completedAt" | null {
  switch (status) {
    case "shipped":
      return "shippedAt";
    case "activated":
      return "activatedAt";
    case "received_at_lab":
      return "receivedAt";
    case "completed":
      return "completedAt";
    default:
      return null;
  }
}
