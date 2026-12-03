import Link from "next/link";
import { Microscope } from "lucide-react";
import { can, listLabBatches, searchLabResults } from "@petwealth/api";
import { kitDisplayName } from "@petwealth/domain";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, TBody, TD, TH, THead, TR, Table } from "@petwealth/ui";
import { SearchBox } from "@/components/list-controls";
import { RowLink } from "@/components/row-link";
import { requireStaff } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { ResultStatusBadge, SummaryBadge } from "./status";
import { UploadForm } from "./upload-form";

export const metadata = { title: "Lab Results" };
/** Uploading starts the AI review right after the response (up to a minute or so). */
export const maxDuration = 120;

export default async function LabResultsPage({ searchParams }: PageProps<"/lab-results">) {
  const staff = await requireStaff("lab_results.view");
  const q = (await searchParams).q;
  const query = typeof q === "string" ? q.trim() : "";
  const [batches, found] = await Promise.all([listLabBatches(staff), searchLabResults(staff, query)]);
  return (
    <>
      <PageHeader
        icon={<Microscope className="size-6" />}
        title="Lab Results"
        description="Upload the lab's results export, review each kit, then release results to customers."
      />
      {can(staff, "lab_results.upload") ? (
        <Card className="mb-6">
          <CardHeader
            title="Upload results"
            description="The WellResult CSV from the PCR software, as exported. Controls and mistyped codes are fine; they're flagged for review."
          />
          <CardBody>
            <UploadForm />
          </CardBody>
        </Card>
      ) : null}
      <div className="mb-4">
        <SearchBox placeholder="Search kit ID, pet, or customer…" />
      </div>
      {query ? (
        <Card className="mb-6 overflow-hidden">
          <CardHeader
            title={`Results for "${query}"`}
            description={found.length === 25 ? "Showing the 25 most recent. Add more of the kit ID to narrow it down." : "Most recent first"}
          />
          <div className="mt-4">
            {found.length === 0 ? (
              <EmptyState title="No results match" description="Try the full kit ID, like FFEC-002-692." />
            ) : (
              <Table>
                <THead>
                  <tr>
                    <TH>Kit</TH>
                    <TH>Pet</TH>
                    <TH>Customer</TH>
                    <TH>Status</TH>
                    <TH>AI summary</TH>
                    <TH>Run</TH>
                  </tr>
                </THead>
                <TBody>
                  {found.map((r) => (
                    <RowLink key={r.id} href={`/lab-results/result/${r.id}`}>
                      <TD>
                        <Link href={`/lab-results/result/${r.id}`} className="font-mono text-brand-700 hover:underline">
                          {r.kitCode}
                        </Link>
                        <div className="text-xs text-ink-muted">{kitDisplayName(r.species, r.panel)}</div>
                      </TD>
                      <TD>{r.petName ?? "-"}</TD>
                      <TD>{r.customerName ?? "-"}</TD>
                      <TD className="whitespace-nowrap">
                        <ResultStatusBadge status={r.status} />
                        <div className="mt-1 text-xs text-ink-muted">{formatDateTime(r.releasedAt ?? r.createdAt)}</div>
                      </TD>
                      <TD>
                        <SummaryBadge report={r.aiReport} />
                      </TD>
                      <TD className="text-ink-muted">{r.batchNumber ? `#${r.batchNumber}` : "Not from an upload"}</TD>
                    </RowLink>
                  ))}
                </TBody>
              </Table>
            )}
          </div>
        </Card>
      ) : null}
      <Card className="overflow-hidden">
        <CardHeader title="Uploads" description="Most recent first" />
        <div className="mt-4">
          {batches.length === 0 ? (
            <EmptyState title="No lab files uploaded yet" />
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Run</TH>
                  <TH>File</TH>
                  <TH>Uploaded</TH>
                  <TH className="text-right">To review</TH>
                  <TH className="text-right">Released</TH>
                  <TH className="text-right">Rerun</TH>
                  <TH>Checks</TH>
                </tr>
              </THead>
              <TBody>
                {batches.map((b) => (
                  <TR key={b.id}>
                    <TD>
                      <Link href={`/lab-results/${b.id}`} className="font-mono text-brand-700 hover:underline">
                        #{b.number}
                      </Link>
                    </TD>
                    <TD className="max-w-64 truncate">{b.filename}</TD>
                    <TD className="whitespace-nowrap text-ink-muted">
                      {formatDateTime(b.createdAt)}
                      {b.uploadedBy ? ` · ${b.uploadedBy}` : ""}
                    </TD>
                    <TD className="text-right tabular-nums">{b.pending || ""}</TD>
                    <TD className="text-right tabular-nums">{b.released || ""}</TD>
                    <TD className="text-right tabular-nums">{b.rerun || ""}</TD>
                    <TD className="space-x-1 whitespace-nowrap">
                      {b.controlsFailed ? (
                        <Badge tone="danger">
                          {b.controlsFailed} control{b.controlsFailed > 1 ? "s" : ""} failed
                        </Badge>
                      ) : null}
                      {b.unmatched ? <Badge tone="warning">{b.unmatched} unmatched</Badge> : null}
                      {!b.pending && !b.unmatched ? <Badge tone="success">Done</Badge> : null}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </div>
      </Card>
    </>
  );
}
