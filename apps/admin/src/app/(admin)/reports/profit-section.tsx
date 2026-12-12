import Link from "next/link";
import type { ProfitReport } from "@petwealth/api";
import { PANEL_LABEL, formatCents, type TestType } from "@petwealth/domain";
import { cn } from "@petwealth/ui";
import { Card, CardTitle, Empty, StatTile } from "@/components/report-ui";

const num = (v: number) => v.toLocaleString("en-US");
const money = (cents: number) => formatCents(Math.round(cents / 100) * 100).replace(/\.00$/, "");
const pct = (v: number | null) => (v == null ? "–" : `${v.toFixed(1).replace(/\.0$/, "")}%`);
const PRODUCT_LABEL = (t: TestType) => (t === "complete" ? "Complete Health Kit" : `${PANEL_LABEL[t]} Kit`);

/** The Profit section of the monthly report. */
export function Profit({ p }: { p: ProfitReport }) {
  const c = p.current;
  if (!c.orders) return <Empty>No orders in {p.period.label} yet.</Empty>;
  const withPending = c.grossProfitCents - c.pendingCents;

  return (
    <div className="flex flex-col gap-4">
      {p.missingCosts.length ? (
        <p className="rounded-[10px] border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] leading-relaxed text-amber-900">
          Some unit costs aren&apos;t set yet, so they count as $0 here.{" "}
          <Link href={"/costs" as never} className="font-semibold underline">
            Add them on the Unit Costs page
          </Link>
          .
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="GROSS PROFIT" value={money(c.grossProfitCents)} note={`${pct(c.grossMarginPct)} of ${money(c.revenueCents)} revenue`} />
        <StatTile label="AD SPEND" value={money(c.adSpendCents)} note={c.cacCents != null ? `${money(c.cacCents)} per new customer` : "No new customers"} />
        <StatTile label="PROFIT AFTER ADS" value={money(c.profitAfterAdsCents)} note={`${pct(c.marginAfterAdsPct)} margin`} />
        <StatTile label="PER ORDER, AFTER ADS" value={c.profitPerOrderCents != null ? money(c.profitPerOrderCents) : "–"} note={`${num(c.orders)} orders`} />
      </div>

      <div className="flex flex-wrap gap-4">
        <Card className="min-w-0 flex-[3_1_520px]">
          <CardTitle>Where the money goes</CardTitle>
          <Waterfall c={c} />
          <p className="mt-3 text-xs leading-relaxed text-pw-ink-3">
            {c.shippingActualPct != null && c.shippingActualPct > 0
              ? `${pct(c.shippingActualPct)} of shipping is what FedEx charged at our account rates; the rest is estimated.`
              : "Shipping is estimated until FedEx prices the packages."}{" "}
            <Link href={"/costs" as never} className="font-medium text-pw-teal hover:underline">
              Unit costs
            </Link>
          </p>
          {c.pendingCents > 0 ? (
            <p className="mt-4 rounded-[10px] bg-pw-card-2 px-3.5 py-2.5 text-xs leading-relaxed text-pw-ink-2">
              Kits not back at the lab yet could add up to <strong className="text-pw-slate">{money(c.pendingCents)}</strong> in return shipping and lab work if
              they all come back. That would leave {money(withPending)} gross profit, a {pct(c.revenueCents ? Math.round((withPending / c.revenueCents) * 1000) / 10 : null)} margin.
            </p>
          ) : null}
        </Card>

        <Card className="min-w-0 flex-[2_1_300px]">
          <CardTitle>A new customer&apos;s first order</CardTitle>
          {c.newCustomers ? (
            <dl className="mt-4 divide-y divide-pw-line-2 text-sm">
              <Row label="New customers" value={num(c.newCustomers)} />
              <Row label="Gross profit on the first order" value={c.firstOrderProfitCents != null ? money(c.firstOrderProfitCents) : "–"} />
              <Row label="Ad spend per new customer (CAC)" value={c.cacCents != null ? `− ${money(c.cacCents)}` : "–"} />
              <Row
                label="Left after paying back the ads"
                value={c.firstOrderAfterCacCents != null ? money(c.firstOrderAfterCacCents) : "–"}
                tone={c.firstOrderAfterCacCents == null ? undefined : c.firstOrderAfterCacCents >= 0 ? "good" : "bad"}
                strong
              />
            </dl>
          ) : (
            <p className="mt-4 text-sm text-pw-ink-2">No new customers in {p.period.label}.</p>
          )}
          <p className="mt-3 text-xs leading-relaxed text-pw-ink-3">
            CAC spreads all Google Ads and Meta spend over every new customer. Per channel, see{" "}
            <Link href={`/acquisition?month=${p.period.month}` as never} className="font-medium text-pw-teal hover:underline">
              Acquisition
            </Link>
            .
          </p>
        </Card>
      </div>

      <Card>
        <CardTitle>Average cost of each line</CardTitle>
        <AverageCosts c={c} />
      </Card>

      <div className="flex flex-wrap gap-4">
        <Card className="min-w-0 flex-[3_1_520px]">
          <CardTitle>By product</CardTitle>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-pw-line text-left text-[10px] font-bold tracking-[0.12em] text-pw-ink-3">
                  <th className="py-2 font-bold">PRODUCT</th>
                  <th className="py-2 text-right font-bold">SOLD</th>
                  <th className="py-2 text-right font-bold">REVENUE</th>
                  <th className="py-2 text-right font-bold">COSTS</th>
                  <th className="py-2 text-right font-bold">GROSS PROFIT</th>
                  <th className="py-2 text-right font-bold">MARGIN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-pw-line-2">
                {p.products.map((r) => (
                  <tr key={r.testType}>
                    <td className="py-2.5">{PRODUCT_LABEL(r.testType)}</td>
                    <td className="py-2.5 text-right">{num(r.units)}</td>
                    <td className="py-2.5 text-right">{money(r.revenueCents)}</td>
                    <td className="py-2.5 text-right">{money(r.costCents)}</td>
                    <td className="py-2.5 text-right font-semibold">{money(r.grossProfitCents)}</td>
                    <td className="py-2.5 text-right">{pct(r.grossMarginPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-pw-ink-3">Card fees are charged per order, so they show in the totals above, not per product.</p>
        </Card>

        <Card className="min-w-0 flex-[2_1_300px]">
          <CardTitle>Direct and wholesale</CardTitle>
          <dl className="mt-4 divide-y divide-pw-line-2 text-sm">
            {c.channels.map((ch) => (
              <div key={ch.key} className="py-2.5">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="font-medium">{ch.label}</dt>
                  <dd className="font-semibold">{money(ch.grossProfitCents)}</dd>
                </div>
                <p className="mt-0.5 text-xs text-pw-ink-3">
                  {ch.orders ? `${num(ch.orders)} orders · ${money(ch.revenueCents)} revenue · ${pct(ch.grossMarginPct)} margin` : "No orders"}
                </p>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <Card>
        <CardTitle>Last six months</CardTitle>
        <Trend p={p} />
      </Card>
    </div>
  );
}

function Row({ label, value, tone, strong }: { label: string; value: string; tone?: "good" | "bad"; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5">
      <dt className={cn(strong ? "font-semibold" : "text-pw-ink-2")}>{label}</dt>
      <dd className={cn("whitespace-nowrap", strong && "font-bold", tone === "good" && "text-pw-good", tone === "bad" && "text-pw-bad")}>{value}</dd>
    </div>
  );
}

/** What each cost line came to on average this month, with what it's spread over. */
function AverageCosts({ c }: { c: ProfitReport["current"] }) {
  return (
    <>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b border-pw-line text-left text-[10px] font-bold tracking-[0.12em] text-pw-ink-3">
              <th className="py-2 font-bold">COST</th>
              <th className="py-2 text-right font-bold">AVERAGE</th>
              <th className="py-2 pl-3 font-bold">PER</th>
              <th className="py-2 pl-6 font-bold">BASED ON</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-pw-line-2">
            {c.averageCosts.map((a) => (
              <tr key={a.key}>
                <td className="py-2.5">{a.label}</td>
                <td className="py-2.5 text-right font-semibold tabular-nums">{a.cents != null ? formatCents(a.cents) : "–"}</td>
                <td className="py-2.5 pl-3 text-pw-ink-2">{a.per}</td>
                <td className="py-2.5 pl-6 text-pw-ink-3">{a.basis}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-pw-ink-3">
        Shipping averages use only what FedEx charged at our account rates. Kits and lab processing come from the{" "}
        <Link href={"/costs" as never} className="font-medium text-pw-teal hover:underline">
          unit costs
        </Link>{" "}
        in effect when each order was placed.
      </p>
    </>
  );
}

/** Revenue down to profit after ads, each line as a bar against revenue. */
function Waterfall({ c }: { c: ProfitReport["current"] }) {
  const lines: { label: string; cents: number; kind: "total" | "cost" | "result" }[] = [
    { label: "Revenue", cents: c.revenueCents, kind: "total" },
    { label: "Kits (landed cost + air freight)", cents: c.productCents, kind: "cost" },
    { label: "Shipping to customers", cents: c.shipToCustomerCents, kind: "cost" },
    { label: "Return shipping", cents: c.returnShipCents, kind: "cost" },
    { label: "Lab processing", cents: c.labCents, kind: "cost" },
    { label: "Card fees (estimated)", cents: c.paymentFeeCents, kind: "cost" },
    { label: "Gross profit", cents: c.grossProfitCents, kind: "result" },
    { label: "Ad spend (Google and Meta)", cents: c.adSpendCents, kind: "cost" },
    { label: "Profit after ads", cents: c.profitAfterAdsCents, kind: "result" },
  ];
  const max = Math.max(1, c.revenueCents);
  return (
    <ul className="mt-4 space-y-2">
      {lines.map((l) => (
        <li key={l.label} className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(3rem,1fr)_5.5rem]", l.kind === "result" && "border-t border-pw-line pt-2")}>
          <span className={cn("sm:truncate", l.kind === "cost" ? "text-pw-ink-2" : "font-semibold")}>{l.label}</span>
          <span className="hidden h-2.5 overflow-hidden rounded-full bg-pw-card-2 sm:block">
            <span
              className={cn("block h-full rounded-full", l.kind === "cost" ? "bg-pw-ink-3/40" : l.cents < 0 ? "bg-pw-bad" : "bg-pw-grad-up")}
              style={{ width: `${Math.min(100, (Math.abs(l.cents) / max) * 100)}%` }}
            />
          </span>
          <span className={cn("text-right", l.kind === "cost" ? "text-pw-ink-2" : "font-semibold", l.kind === "result" && l.cents < 0 && "text-pw-bad")}>
            {l.kind === "cost" ? `− ${money(l.cents)}` : money(l.cents)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Trend({ p }: { p: ProfitReport }) {
  const max = Math.max(1, ...p.trend.map((t) => t.revenueCents));
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-pw-line text-left text-[10px] font-bold tracking-[0.12em] text-pw-ink-3">
            <th className="py-2 font-bold">MONTH</th>
            <th className="py-2 text-right font-bold">REVENUE</th>
            <th className="py-2 text-right font-bold">GROSS PROFIT</th>
            <th className="py-2 text-right font-bold">AD SPEND</th>
            <th className="py-2 pl-6 font-bold">PROFIT AFTER ADS</th>
            <th className="py-2 text-right font-bold">MARGIN</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-pw-line-2">
          {p.trend.map((t) => (
            <tr key={t.month} className={cn(t.month === p.period.month && "font-semibold")}>
              <td className="py-2.5">
                <Link href={`/reports?month=${t.month}#profit` as never} className="hover:text-pw-teal hover:underline">
                  {t.label}
                </Link>
              </td>
              <td className="py-2.5 text-right">{t.revenueCents ? money(t.revenueCents) : "–"}</td>
              <td className="py-2.5 text-right">{t.revenueCents ? money(t.grossProfitCents) : "–"}</td>
              <td className="py-2.5 text-right">{t.adSpendCents ? money(t.adSpendCents) : "–"}</td>
              <td className="py-2.5 pl-6">
                {t.revenueCents || t.adSpendCents ? (
                  <span className="flex items-center gap-2.5">
                    <span className="h-2 w-28 shrink-0 overflow-hidden rounded-full bg-pw-card-2">
                      <span
                        className={cn("block h-full rounded-full", t.profitAfterAdsCents < 0 ? "bg-pw-bad" : "bg-pw-grad-up")}
                        style={{ width: `${Math.min(100, (Math.abs(t.profitAfterAdsCents) / max) * 100)}%` }}
                      />
                    </span>
                    <span className={cn(t.profitAfterAdsCents < 0 && "text-pw-bad")}>{money(t.profitAfterAdsCents)}</span>
                  </span>
                ) : (
                  "–"
                )}
              </td>
              <td className="py-2.5 text-right">{pct(t.marginAfterAdsPct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
