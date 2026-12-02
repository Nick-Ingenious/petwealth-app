import Link from "next/link";
import { Plus, QrCode } from "lucide-react";
import { can, listKitBatches } from "@petwealth/api";
import { buttonClasses, Card, EmptyState, PageHeader, TBody, TD, TH, THead, TR, Table } from "@petwealth/ui";
import { RowLink } from "@/components/row-link";
import { Pagination } from "@/components/pagination";
import { requireStaff } from "@/lib/auth";
import { formatDate, kitName } from "@/lib/format";
import { batchRef, formatDateOnly } from "./shared";

export const metadata = { title: "Kit IDs" };

export default async function KitIdsPage({ searchParams }: PageProps<"/kit-ids">) {
  const staff = await requireStaff("kits.view");
  const sp = await searchParams;
  const page = await listKitBatches(staff, sp);
  const canGenerate = can(staff, "kits.generate");
  const newButton = canGenerate ? (
    <Link href="/kit-ids/new" className={buttonClasses("primary")}>
      <Plus className="size-4" /> Generate kit IDs
    </Link>
  ) : null;

  return (
    <>
      <PageHeader
        icon={<QrCode className="size-6" />}
        title="Kit IDs"
        description="Batches of kit IDs and QR codes generated for the manufacturer to print."
        actions={newButton}
      />
      <Card className="overflow-hidden">
        {page.items.length === 0 ? (
          <EmptyState
            icon={<QrCode className="size-8" />}
            title="No kit IDs generated yet"
            description="Generate a batch for one species and test, then download the files for the manufacturer."
            action={newButton ?? undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <THead>
                <tr><TH>Batch</TH><TH>Test</TH><TH>Kit IDs</TH><TH className="text-right">Kits</TH><TH className="text-right">Registered</TH><TH>Lot</TH><TH>Made</TH><TH>Created</TH></tr>
              </THead>
              <TBody>
                {page.items.map((b) => (
                  <RowLink key={b.id} href={`/kit-ids/${b.id}`}>
                    <TD className="whitespace-nowrap">
                      <Link href={`/kit-ids/${b.id}`} className="font-medium text-brand-700">{batchRef(b.number)}</Link>
                    </TD>
                    <TD className="whitespace-nowrap">{kitName(b)}</TD>
                    <TD className="whitespace-nowrap font-mono text-xs">{b.firstCode} to {b.lastCode}</TD>
                    <TD className="text-right tabular-nums">{b.quantity.toLocaleString("en-US")}</TD>
                    <TD className="text-right tabular-nums text-ink-muted">{b.registered.toLocaleString("en-US")}</TD>
                    <TD className="whitespace-nowrap text-ink-muted">{b.lotNumber ?? "–"}</TD>
                    <TD className="whitespace-nowrap text-ink-muted">{formatDateOnly(b.mfgDate)}</TD>
                    <TD className="whitespace-nowrap text-ink-muted">
                      <p>{formatDate(b.createdAt)}</p>
                      <p className="text-xs text-ink-subtle">{b.createdByLabel}</p>
                    </TD>
                  </RowLink>
                ))}
              </TBody>
            </Table>
          </div>
        )}
        <Pagination {...page} noun="batches" basePath="/kit-ids" searchParams={sp} />
      </Card>
    </>
  );
}
