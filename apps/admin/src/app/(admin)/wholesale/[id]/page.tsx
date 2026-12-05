import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { CheckCircle2, ChevronLeft, Pencil } from "lucide-react";
import { AppError, getWholesaleOrder } from "@petwealth/api";
import {
  Badge,
  Card,
  buttonClasses,
  CardBody,
  CardHeader,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@petwealth/ui";
import { Timeline } from "@/components/timeline";
import { requireStaff } from "@/lib/auth";
import { formatCents, formatDate, orderRef } from "@/lib/format";
import { kitTypeLabel } from "../shared";
import { DeleteWholesaleOrderButton } from "./delete-button";

export const metadata = { title: "Wholesale order" };

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export default async function WholesaleOrderPage({
  params,
  searchParams,
}: PageProps<"/wholesale/[id]">) {
  const staff = await requireStaff("wholesale.manage");
  const { id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const order = await getWholesaleOrder(staff, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const note = order.note;
  const ref = orderRef(order.number);

  return (
    <div className="space-y-6">
      <Link
        href={"/wholesale" as never}
        className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800"
      >
        <ChevronLeft className="size-4" aria-hidden /> Wholesale
      </Link>

      {sp.recorded ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden /> Recorded. Revenue on the
          Dashboard and Reports for {formatDate(order.placedAt)} now includes this order.
        </p>
      ) : sp.updated ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden /> Saved. The Dashboard and Reports
          now use the updated order.
        </p>
      ) : null}

      <Card className="p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[30px] leading-tight font-normal tracking-[-0.03em] text-ink">
            {ref}
          </h1>
          <Badge tone="brand">Wholesale</Badge>
        </div>
        <p className="mt-1 text-sm text-ink-muted">
          Entered by staff. Wholesale orders have no customer account, kit IDs or shipments.
        </p>
        <dl className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <Item label="Company">
            <Link
              href={`/wholesale?account=${order.account.id}` as never}
              className="font-medium text-brand-700 hover:underline"
            >
              {order.account.name}
            </Link>
          </Item>
          <Item label="Order date">{formatDate(order.placedAt)}</Item>
          <Item label="Total">
            <span className="tabular-nums">{formatCents(order.totalCents)}</span>
          </Item>
          <Item label="Kits">
            <span className="tabular-nums">
              {order.kitCount.toLocaleString()}
              {order.kitCount ? (
                <span className="text-ink-subtle">
                  {" "}
                  · {formatCents(Math.round(order.totalCents / order.kitCount))} per kit
                </span>
              ) : null}
            </span>
          </Item>
        </dl>
        {note ? (
          <div className="mt-6 border-t border-line pt-4">
            <p className="text-xs font-medium tracking-wide text-ink-subtle uppercase">Note</p>
            <p className="mt-1 text-sm whitespace-pre-line text-ink">{note}</p>
          </div>
        ) : null}
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader
            title="Kits ordered"
            description="Counted in Kits ordered by type for the order date."
          />
          <Table>
            <THead>
              <tr>
                <TH>Kit type</TH>
                <TH className="text-right">Quantity</TH>
              </tr>
            </THead>
            <TBody>
              {order.kits.map((k) => (
                <TR key={`${k.species}-${k.panel}`}>
                  <TD className="text-ink">{kitTypeLabel(k)}</TD>
                  <TD className="text-right tabular-nums">{k.quantity.toLocaleString()}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="Activity" />
          <CardBody>
            <Timeline events={order.timeline} />
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line pt-4">
              <Link
                href={`/wholesale/${order.id}/edit` as never}
                className={buttonClasses("secondary", "sm")}
              >
                <Pencil className="size-3.5" aria-hidden /> Edit order
              </Link>
              <DeleteWholesaleOrderButton
                id={order.id}
                label={`${ref} for ${order.account.name}`}
              />
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium tracking-wide text-ink-subtle uppercase">{label}</dt>
      <dd className="mt-1 text-sm text-ink">{children}</dd>
    </div>
  );
}
