import type { RepeatBuyers } from "@petwealth/api";
import { formatCents } from "@petwealth/domain";
import { cn } from "@petwealth/ui";
import { Card, CardTitle, Empty, NoWrap, StatLabel, StatTile } from "@/components/report-ui";

const num = (v: number) => v.toLocaleString("en-US");
const money = (cents: number) => formatCents(Math.round(cents / 100) * 100).replace(/\.00$/, "");
const days = (d: number | null) => (d == null ? null : d < 2 ? `${Math.round(d * 24)} hours` : `${Math.round(d)} days`);

/** The Repeat buyers section of the monthly report: who came back this month, and how often customers buy again. */
export function RepeatBuyersSection({ b, vs, endLabel }: { b: RepeatBuyers; vs: string; endLabel: string }) {
  const { month: m, overall: o } = b;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="RETURNING BUYERS"
          value={num(m.returning)}
          change={m.returningChangePct}
          vs={vs}
          note={m.buyers ? `${m.returningPct}% of ${num(m.buyers)} customers who ordered` : "No orders yet"}
        />
        <StatTile
          label="REVENUE FROM RETURNING"
          value={m.returningRevenuePct == null ? "None yet" : `${m.returningRevenuePct}%`}
          note={m.revenueCents ? `${money(m.returningRevenueCents)} of ${money(m.revenueCents)}` : undefined}
        />
        <StatTile
          label="BOUGHT MORE THAN ONCE"
          value={o.repeatRatePct == null ? "None yet" : `${o.repeatRatePct}%`}
          note={
            <>
              {num(o.repeaters)} of {num(o.customers)} customers, <NoWrap>{endLabel}</NoWrap>
            </>
          }
        />
        <StatTile label="TIME TO COME BACK" value={days(o.medianDaysToSecond) ?? "None yet"} note="Median, first purchase to second" />
      </div>

      <div className="flex flex-wrap gap-4">
        <Card className="min-w-0 flex-[2_1_520px]">
          <CardTitle>Came back, by month of first purchase</CardTitle>
          <div className="mt-3.5 overflow-x-auto">
            <table className="w-full min-w-[460px] text-[13px]">
              <thead>
                <tr className="text-left">
                  <th className="pb-2 font-normal"><StatLabel>FIRST PURCHASE</StatLabel></th>
                  <th className="pb-2 text-right font-normal"><StatLabel>CUSTOMERS</StatLabel></th>
                  {b.cohorts[0]!.windows.map((w) => (
                    <th key={w.days} className="pb-2 pl-3 text-right font-normal"><StatLabel>IN {w.days} DAYS</StatLabel></th>
                  ))}
                  <th className="pb-2 pl-3 text-right font-normal"><StatLabel>SO FAR</StatLabel></th>
                </tr>
              </thead>
              <tbody>
                {b.cohorts.map((c) => (
                  <tr key={c.month} className="border-t border-pw-line-2">
                    <td className="py-2 font-semibold">{c.label}</td>
                    <td className="py-2 text-right">{num(c.customers)}</td>
                    {c.windows.map((w) => (
                      <Rate key={w.days} pct={w.pct} part={w.back} whole={w.eligible} />
                    ))}
                    <Rate pct={c.againPct} part={c.again} whole={c.customers} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-pw-ink-3">
            A dash means nobody to count yet, usually because that month's customers haven't had that long. Each rate counts only the customers who have.
          </p>
        </Card>

        <Card className="min-w-0 flex-[1_1_300px]">
          <CardTitle>Purchases per customer</CardTitle>
          {o.customers ? (
            <>
              <p className="mt-2.5 text-[28px] font-bold tracking-[-0.02em]">{o.purchasesPerCustomer}</p>
              <p className="text-xs text-pw-ink-2">Purchases per customer on average, {endLabel}</p>
              <ul className="mt-3.5 flex flex-col gap-3">
                {o.byCount.map((c) => (
                  <li key={c.label}>
                    <div className="flex justify-between gap-3 text-[13px]">
                      <span className="font-semibold">
                        {c.label} {c.label === "1" ? "purchase" : "purchases"}
                      </span>
                      <span className="text-pw-ink-2">
                        {num(c.n)} · {c.pct}%
                      </span>
                    </div>
                    <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-pw-stone-2">
                      <div className="h-full rounded-full bg-pw-grad" style={{ width: `${c.pct}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Empty>No customers have ordered yet.</Empty>
          )}
        </Card>
      </div>
    </div>
  );
}

function Rate({ pct, part, whole }: { pct: number | null; part: number; whole: number }) {
  return (
    <td className="py-2 pl-3 text-right">
      {pct == null ? (
        <span className="text-pw-ink-3" title="Too soon">
          –
        </span>
      ) : (
        <>
          <span className={cn("font-semibold", pct ? "text-pw-slate" : "text-pw-ink-2")}>{pct}%</span>
          <span className="block text-[11px] text-pw-ink-3">
            {num(part)} of {num(whole)}
          </span>
        </>
      )}
    </td>
  );
}
