import Link from "next/link";
import { notFound } from "next/navigation";
import { Microscope } from "lucide-react";
import { AppError, can, getLabResult } from "@petwealth/api";
import { KIT_STATUS_META, kitDisplayName } from "@petwealth/domain";
import { Badge, Card, CardBody, CardHeader, PageHeader } from "@petwealth/ui";
import { requireStaff } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { AiSummaryPanel } from "../../[id]/ai-summary";
import { ResultStatusBadge } from "../../status";

export const metadata = { title: "Lab result" };
// Writing an AI summary can take up to a minute.
export const maxDuration = 120;

const fmtCq = (cq: number | null) => (cq === null ? "Undetermined" : cq.toFixed(2));

/** One kit's result on its own, so results found by search (or not from any upload) can be reviewed. */
export default async function LabResultPage({ params }: PageProps<"/lab-results/result/[resultId]">) {
  const staff = await requireStaff("lab_results.view");
  const { resultId } = await params;
  const r = await getLabResult(staff, resultId).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const who = [r.petName, r.customerName].filter(Boolean).join(" · ");

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/lab-results" className="text-ink-muted hover:text-ink">
          ← Lab Results
        </Link>
      </p>
      <PageHeader
        icon={<Microscope className="size-6" />}
        title={r.kitCode ?? "Lab result"}
        description={`${kitDisplayName(r.species, r.panel)}${who ? ` · ${who}` : ""}`}
      />

      <Card className="mb-6">
        <CardBody>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <ResultStatusBadge status={r.status} />
            <span className="text-ink-muted">
              {r.releasedAt ? `Released ${formatDateTime(r.releasedAt)}` : `Received ${formatDateTime(r.createdAt)}`}
            </span>
            <span className="text-ink-muted">
              {r.batchId ? (
                <Link href={`/lab-results/${r.batchId}`} className="text-brand-700 hover:underline">
                  Run #{r.batchNumber}
                </Link>
              ) : (
                "Not from an upload"
              )}
            </span>
            {r.kitCode ? (
              <span className="text-ink-muted">
                <Link href={`/kits/${r.kitCode}`} className="text-brand-700 hover:underline">
                  Open kit
                </Link>{" "}
                · {KIT_STATUS_META[r.kitStatus].description}
              </span>
            ) : null}
          </div>
        </CardBody>
      </Card>

      <Card className="mb-6">
        <CardHeader title="Targets" description={r.panelCode ?? undefined} />
        <CardBody>
          {r.targets.length === 0 ? <p className="text-sm text-ink-muted">No pathogen data on this result.</p> : null}
          <table className="w-full max-w-2xl text-sm">
            <tbody>
              {r.targets.map((t) => (
                <tr key={t.labCode} className="border-b border-line/60 last:border-0">
                  <td className="py-1 pr-3">{t.name}</td>
                  <td className="py-1 pr-3 text-right tabular-nums text-ink-muted">{fmtCq(t.cq)}</td>
                  <td className="py-1 text-right">
                    {t.call === "detected" ? <Badge tone="warning">Detected</Badge> : <span className="text-xs text-ink-muted">Not detected</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <AiSummaryPanel batchId={r.batchId} resultId={r.id} report={r.aiReport} canEdit={can(staff, "lab_results.release")} />
    </>
  );
}
