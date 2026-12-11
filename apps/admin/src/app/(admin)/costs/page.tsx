import Link from "next/link";
import { Receipt } from "lucide-react";
import { can, listUnitCosts, shippingCostStatus } from "@petwealth/api";
import { COSTED_ITEMS, UNIT_COST_COMPONENT_LABEL, formatCents } from "@petwealth/domain";
import { Card, PageHeader } from "@petwealth/ui";
import { requireStaff } from "@/lib/auth";
import { AddCostForm, CostActions } from "./cost-form";
import { ITEM_LABEL } from "./shared";

export const metadata = { title: "Unit costs" };

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function CostsPage() {
  const staff = await requireStaff("acquisition.view");
  const [costs, shipping] = await Promise.all([listUnitCosts(staff), shippingCostStatus()]);
  const canEdit = can(staff, "acquisition.manage");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const missing = COSTED_ITEMS.flatMap((c) =>
    c.components.filter((comp) => !costs.some((x) => x.item === c.item && x.component === comp)).map((comp) => `${ITEM_LABEL[c.item]}: ${UNIT_COST_COMPONENT_LABEL[comp].toLowerCase()}`),
  );

  return (
    <>
      <PageHeader
        icon={<Receipt className="size-6" />}
        title="Unit costs"
        description={
          <>
            What each kit costs us, used by the{" "}
            <Link href={"/reports#profit" as never} className="font-medium text-brand-700 hover:underline">
              Profit report
            </Link>
            . A new cost applies to orders from its date, so past months keep the cost they had. Edit fixes a cost on file, including the months it already covers.
          </>
        }
      />

      <div className="flex flex-col gap-5">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-ink">Shipping from FedEx</h2>
          <p className="mt-1 text-sm text-ink-muted">
            {shipping.shipped
              ? `${shipping.priced.toLocaleString("en-US")} of ${shipping.shipped.toLocaleString("en-US")} shipped packages have a FedEx price at our account rates (${shipping.labels.toLocaleString("en-US")} from printed labels, the rest quoted from tracking).`
              : "No packages have shipped yet."}{" "}
            The shipping estimates below only apply to packages FedEx hasn&apos;t priced.
          </p>
          {shipping.failed ? (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              FedEx couldn&apos;t price {shipping.failed.toLocaleString("en-US")} {shipping.failed === 1 ? "package" : "packages"}. Most common reason: {shipping.topError}
            </p>
          ) : null}
        </Card>

        {missing.length ? (
          <Card className="border-amber-200 bg-amber-50/60 p-5">
            <h2 className="text-sm font-semibold text-amber-900">Costs still to add</h2>
            <p className="mt-1 text-sm text-amber-900">The profit report counts these as $0 until they&apos;re added: {missing.join("; ")}.</p>
          </Card>
        ) : null}

        {canEdit ? (
          <Card className="p-5">
            <h2 className="mb-4 text-sm font-semibold text-ink">Add a cost</h2>
            <AddCostForm today={today} />
          </Card>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-2">
          {COSTED_ITEMS.map((c) => (
            <Card key={c.item} className="overflow-hidden">
              <h2 className="border-b border-line px-5 py-3.5 text-sm font-semibold text-ink">{ITEM_LABEL[c.item]}</h2>
              <ul className="divide-y divide-line">
                {c.components.map((comp) => {
                  const history = costs.filter((x) => x.item === c.item && x.component === comp).reverse();
                  const [current, ...earlier] = history;
                  return (
                    <li key={comp} className="px-5 py-3">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="text-ink-muted">{UNIT_COST_COMPONENT_LABEL[comp]}</span>
                        <span className="font-semibold text-ink tabular-nums">{current ? formatCents(current.cents) : "Not set"}</span>
                      </div>
                      {current ? (
                        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-ink-subtle">
                          <span>since {day(current.effectiveFrom)}</span>
                          {canEdit ? <CostActions id={current.id} cents={current.cents} effectiveFrom={current.effectiveFrom} label={`${formatCents(current.cents)} from ${day(current.effectiveFrom)}`} /> : null}
                        </div>
                      ) : null}
                      {earlier.map((e) => (
                        <div key={e.id} className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-ink-subtle">
                          <span className="tabular-nums">
                            {formatCents(e.cents)} from {day(e.effectiveFrom)}
                          </span>
                          {canEdit ? <CostActions id={e.id} cents={e.cents} effectiveFrom={e.effectiveFrom} label={`${formatCents(e.cents)} from ${day(e.effectiveFrom)}`} /> : null}
                        </div>
                      ))}
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}
