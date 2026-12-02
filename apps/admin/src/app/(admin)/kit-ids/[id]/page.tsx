import Link from "next/link";
import { RowLink } from "@/components/row-link";
import { notFound } from "next/navigation";
import { Download, QrCode } from "lucide-react";
import { AppError, getKitBatch, listKitBatchCodes } from "@petwealth/api";
import { Badge, Card, CardBody, CardHeader, DefinitionList, KitStatusBadge, PageHeader, TBody, TD, TH, THead, TR, Table, buttonClasses } from "@petwealth/ui";
import { Pagination } from "@/components/pagination";
import { requireStaff } from "@/lib/auth";
import { formatDateTime, formatDate, kitName } from "@/lib/format";
import { batchRef, formatDateOnly, KIT_FILE_FORMATS, type KitFileFormat } from "../shared";

export const metadata = { title: "Kit ID batch" };

export default async function KitBatchPage({ params, searchParams }: PageProps<"/kit-ids/[id]">) {
  const staff = await requireStaff("kits.view");
  const { id } = await params;
  const sp = await searchParams;
  const batch = await getKitBatch(staff, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const codes = await listKitBatchCodes(staff, id, sp);
  const expiry = batch.mfgDate ? `${Number(batch.mfgDate.slice(0, 4)) + 1}${batch.mfgDate.slice(4)}` : null;

  return (
    <>
      <p className="mb-2 text-sm"><Link href="/kit-ids" className="text-ink-muted hover:text-ink">← Kit IDs</Link></p>
      <PageHeader
        icon={<QrCode className="size-6" />}
        title={batchRef(batch.number)}
        description={`${batch.quantity.toLocaleString("en-US")} ${kitName(batch)} IDs`}
      />
      {sp.created ? (
        <div role="status" className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Kit IDs generated. Download the files below and send them to the manufacturer.
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Details" />
            <CardBody>
              <DefinitionList
                items={[
                  { label: "Kit IDs", value: <span className="font-mono">{batch.firstCode} to {batch.lastCode}</span> },
                  { label: "Registered by customers", value: <span className="tabular-nums">{batch.registered.toLocaleString("en-US")} of {batch.quantity.toLocaleString("en-US")}</span> },
                  { label: "Lot number", value: batch.lotNumber ?? "–" },
                  { label: "Manufacturing date", value: formatDateOnly(batch.mfgDate) },
                  { label: "Expiry date", value: formatDateOnly(expiry) },
                  { label: "Notes", value: batch.notes ?? "–" },
                  { label: "Created", value: `${formatDateTime(batch.createdAt)} by ${batch.createdByLabel ?? "unknown"}` },
                ]}
              />
            </CardBody>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader title="Kit IDs" description="Each ID links to its test once a customer registers the kit." />
            <div className="overflow-x-auto">
              <Table>
                <THead>
                  <tr><TH>Kit ID</TH><TH>Status</TH><TH>Registered</TH></tr>
                </THead>
                <TBody>
                  {codes.items.map((c) => (
                    <RowLink key={c.code} href={c.kit ? `/kits/${c.code}` : undefined}>
                      <TD className="whitespace-nowrap font-mono">
                        {c.kit ? <Link href={`/kits/${c.code}`} className="font-medium text-brand-700">{c.code}</Link> : c.code}
                      </TD>
                      <TD>
                        {c.voidedAt ? <Badge tone="danger">Void</Badge> : c.kit ? <KitStatusBadge status={c.kit.status} /> : <span className="text-ink-subtle">Not registered</span>}
                      </TD>
                      <TD className="whitespace-nowrap text-ink-muted">{c.kit ? formatDate(c.kit.activatedAt) : "–"}</TD>
                    </RowLink>
                  ))}
                </TBody>
              </Table>
            </div>
            <Pagination {...codes} noun="kit IDs" basePath={`/kit-ids/${batch.id}`} searchParams={{ ...sp, created: undefined }} />
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader title="Files for the manufacturer" description="Every file covers all IDs in this batch." />
          <CardBody className="space-y-3">
            {(Object.keys(KIT_FILE_FORMATS) as KitFileFormat[]).map((f) => (
              <a key={f} href={`/kit-ids/${batch.id}/files/${f}`} download className={buttonClasses("secondary", "md", "w-full justify-between")}>
                <span className="text-left">
                  <span className="block">{KIT_FILE_FORMATS[f].label}</span>
                  <span className="block text-xs font-normal text-ink-muted">{KIT_FILE_FORMATS[f].description}</span>
                </span>
                <Download className="size-4 shrink-0" />
              </a>
            ))}
            <p className="pt-1 text-xs text-ink-subtle">Large batches take a few seconds to build.</p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
