import Link from "next/link";
import { Building2, ChevronRight, Plus } from "lucide-react";
import { listWholesaleAccounts, listWholesaleOrders } from "@petwealth/api";
import { Card, EmptyState, PageHeader, TBody, TD, TH, THead, Table, buttonClasses } from "@petwealth/ui";
import { FilterSelect, SearchBox } from "@/components/list-controls";
import { Pagination } from "@/components/pagination";
import { RowLink } from "@/components/row-link";
import { requireStaff } from "@/lib/auth";
import { formatCents, formatDate, orderRef } from "@/lib/format";
import { kitTypeLabel } from "./shared";

export const metadata = { title: "Wholesale" };

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

export default async function WholesalePage({ searchParams }: PageProps<"/wholesale">) {
  const staff = await requireStaff("wholesale.manage");
  const sp = await searchParams;
  const [page, accounts] = await Promise.all([listWholesaleOrders(staff, sp), listWholesaleAccounts(staff)]);
  const filtered = Boolean(sp.q || sp.account);
  const recordButton = (
    <Link href={"/wholesale/new" as never} className={buttonClasses("primary")}>
      <Plus className="size-4" aria-hidden /> Record wholesale order
    </Link>
  );

  return (
    <>
      <PageHeader
        icon={<Building2 className="size-6" />}
        title="Wholesale"
        description={
          page.total
            ? `${plural(page.total, "order")} · ${formatCents(page.totalCents)}${filtered ? " in this view" : " in total"}. Counted in revenue and kits ordered on the Dashboard and Reports.`
            : "Orders from companies we sell to in bulk. They count in revenue and kits ordered on the Dashboard and Reports."
        }
        actions={recordButton}
      />
      {sp.deleted ? (
        <p role="status" className="mb-4 rounded-lg bg-canvas px-4 py-2.5 text-sm text-ink-muted">
          Order deleted. Revenue on the Dashboard and Reports no longer includes it.
        </p>
      ) : null}
      {accounts.length ? (
        <div className="mb-4 flex flex-wrap gap-3">
          <SearchBox placeholder="Search company or order #…" />
          <FilterSelect name="account" label="All companies" options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
        </div>
      ) : null}
      <Card className="overflow-hidden">
        {page.items.length === 0 ? (
          <EmptyState
            icon={<Building2 className="size-8" />}
            title={filtered ? "No wholesale orders match" : "No wholesale orders yet"}
            description={filtered ? "Try a different search or company." : "Record an order with the company, date, total and kits, and it counts in that month's revenue."}
            action={filtered ? undefined : recordButton}
          />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Order</TH>
                <TH>Company</TH>
                <TH>Kits</TH>
                <TH>Order date</TH>
                <TH className="text-right">Total</TH>
                <TH>
                  <span className="sr-only">Open</span>
                </TH>
              </tr>
            </THead>
            <TBody>
              {page.items.map((o) => (
                <RowLink key={o.id} href={`/wholesale/${o.id}`}>
                  <TD>
                    <Link href={`/wholesale/${o.id}` as never} className="whitespace-nowrap font-semibold text-ink">
                      {orderRef(o.number)}
                    </Link>
                  </TD>
                  <TD className="text-ink">{o.account.name}</TD>
                  <TD className="min-w-48">
                    <p className="text-ink">{plural(o.kitCount, "kit")}</p>
                    <p className="text-xs text-ink-subtle">{o.kits.map((k) => `${kitTypeLabel(k)} ${k.quantity.toLocaleString()}`).join(" · ")}</p>
                  </TD>
                  <TD className="whitespace-nowrap text-ink-muted">{formatDate(o.placedAt)}</TD>
                  <TD className="text-right tabular-nums">{formatCents(o.totalCents)}</TD>
                  <TD className="w-8 text-ink-subtle">
                    <ChevronRight className="size-4" />
                  </TD>
                </RowLink>
              ))}
            </TBody>
          </Table>
        )}
        <Pagination {...page} noun="orders" basePath="/wholesale" searchParams={sp} />
      </Card>
    </>
  );
}
