import type { AiReportView } from "@petwealth/api";
import { Badge } from "@petwealth/ui";

const RESULT_STATUS = {
  pending: ["warning", "To review"],
  released: ["success", "Released"],
  rerun: ["danger", "Rerun"],
  discarded: ["neutral", "Replaced"],
} as const;

export function ResultStatusBadge({ status }: { status: keyof typeof RESULT_STATUS }) {
  const [tone, label] = RESULT_STATUS[status];
  return <Badge tone={tone}>{label}</Badge>;
}

/** Where the customer-facing AI summary stands. */
export function SummaryBadge({ report }: { report: AiReportView | null }) {
  if (!report) return <span className="text-xs text-ink-muted">No summary</span>;
  return report.approved ? <Badge tone="success">Summary approved</Badge> : <Badge tone="warning">Summary draft</Badge>;
}
