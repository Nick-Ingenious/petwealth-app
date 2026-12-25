import type { MessageStatus } from "@petwealth/api";
import { Badge } from "@petwealth/ui";

/** What each message is, in Support's words. */
export const MESSAGE_TYPE_LABEL: Record<string, string> = {
  return_label_ready: "FedEx return code",
  mail_sample_reminder: "Reminder to mail the sample",
  kit_shipped: "Kit shipped",
  kit_in_transit: "Sample on its way to the lab",
  kit_received: "Sample received at the lab",
  results_ready: "Results ready",
  shot_reminder: "Reminder that a shot is due",
  medicine_reminder: "Reminder that a medicine is due",
};

export const messageTypeLabel = (template: string) => MESSAGE_TYPE_LABEL[template] ?? template;

export const MESSAGE_STATUS: Record<MessageStatus, { label: string; tone: "neutral" | "info" | "success" | "warning" | "danger"; help: string }> = {
  queued: { label: "Waiting to send", tone: "neutral", help: "Goes out on the next run, within 10 minutes." },
  sent: { label: "Sent", tone: "info", help: "Handed to the email or text provider. No delivery receipt yet." },
  delivered: { label: "Delivered", tone: "success", help: "The customer's email or phone provider accepted it." },
  failed: { label: "Failed", tone: "danger", help: "It did not reach the customer. See the reason." },
  skipped: { label: "Not sent", tone: "warning", help: "Deliberately not sent. See the reason." },
};

export function MessageStatusBadge({ status }: { status: MessageStatus }) {
  const s = MESSAGE_STATUS[status] ?? { label: status, tone: "neutral" as const, help: "" };
  return (
    <span title={s.help}>
      <Badge tone={s.tone}>{s.label}</Badge>
    </span>
  );
}
