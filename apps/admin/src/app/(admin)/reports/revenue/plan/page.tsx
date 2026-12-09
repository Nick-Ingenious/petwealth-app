import Link from "next/link";
import { Target } from "lucide-react";
import { can, getRevenuePlan } from "@petwealth/api";
import { SALES_CHANNELS, SALES_CHANNEL_INFO } from "@petwealth/domain";
import { Card, PageHeader } from "@petwealth/ui";
import { requireStaff } from "@/lib/auth";
import { AccountChannelSelect, PlanMonthRow } from "./plan-form";

export const metadata = { title: "Revenue plan" };

export default async function RevenuePlanPage() {
  const staff = await requireStaff("acquisition.view");
  const plan = await getRevenuePlan(staff);
  const canEdit = can(staff, "acquisition.manage");

  return (
    <>
      <PageHeader
        icon={<Target className="size-6" />}
        title="Revenue plan"
        description={
          <>
            Monthly net sales targets for each channel, measured on the{" "}
            <Link
              href={"/reports/revenue" as never}
              className="font-medium text-brand-700 hover:underline"
            >
              Revenue report
            </Link>
            . Targets are whole-month figures; the report prorates the month in progress by days.
            Leave a channel blank for no target.
          </>
        }
      />

      <div className="flex flex-col gap-5">
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[980px] text-sm tabular-nums">
            <thead className="border-b border-line">
              <tr className="text-xs text-ink-muted">
                <th className="py-3 pr-3 pl-[22px] text-left font-semibold">Month</th>
                {SALES_CHANNELS.map((c) => (
                  <th key={c} className="px-1.5 py-3 text-right font-semibold">
                    {SALES_CHANNEL_INFO[c].label}
                  </th>
                ))}
                <th className="px-3 py-3 text-right font-semibold">Total</th>
                {canEdit ? <th className="pr-[22px]" /> : null}
              </tr>
            </thead>
            <tbody>
              {plan.months.map((m) => (
                <PlanMonthRow
                  key={m.key}
                  month={m.key}
                  label={m.label}
                  cents={m.cents}
                  canEdit={canEdit}
                />
              ))}
            </tbody>
          </table>
        </Card>

        <Card className="overflow-hidden p-0">
          <div className="border-b border-line px-5 py-3.5">
            <h2 className="text-sm font-semibold text-ink">Wholesale companies</h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              Which plan line each company&apos;s wholesale orders count towards. Shopify orders
              tagged Wholesale (Faire) always count as independents.
            </p>
          </div>
          {plan.accounts.length ? (
            <ul className="divide-y divide-line">
              {plan.accounts.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <span className="font-medium text-ink">{a.name}</span>
                  <AccountChannelSelect
                    id={a.id}
                    name={a.name}
                    channel={a.channel}
                    canEdit={canEdit}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-4 text-sm text-ink-muted">
              No wholesale companies yet. They&apos;re added when a wholesale order is recorded.
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
