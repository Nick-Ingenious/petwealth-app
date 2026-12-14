import Link from "next/link";
import { can, getRevenueReport, type RevenueMonth, type RevenueReport } from "@petwealth/api";
import type { PlanStatus } from "@petwealth/domain";
import { cn } from "@petwealth/ui";
import { requireStaff } from "@/lib/auth";
import { Card, Eyebrow, Section, StatLabel } from "@/components/report-ui";
import { ExportButton } from "../report-controls";
import { CHANNEL_COLOR, STATUS, money, moneyShort, overUnder, pct } from "./format";
import { MonthToDate, ProductSales } from "./revenue-client";

export const metadata = { title: "Revenue" };

const TABS = [
  ["overview", "Overview"],
  ["months", "Month by month"],
  ["this-month", "This month"],
  ["channels", "Channels"],
  ["products", "Products"],
] as const;

export default async function RevenuePage() {
  const staff = await requireStaff("dashboard.view");
  const r = await getRevenueReport(staff);
  const canEditPlan = can(staff, "acquisition.view");
  const monthName = r.current.month.label.split(" ")[0];

  return (
    <div className="rounded-[20px] border border-pw-line bg-pw-stone text-pw-slate tabular-nums print:rounded-none print:border-0">
      <header className="z-[5] rounded-t-[20px] border-b border-pw-line bg-pw-stone/95 px-5 pt-5 backdrop-blur sm:sticky sm:top-16 sm:px-10 print:static">
        <div className="flex flex-wrap items-center justify-between gap-3.5">
          <div className="flex items-center gap-3.5">
            <img
              src="/brand/logo-dark.svg"
              alt="Petwealth"
              className="hidden h-[22px] w-auto print:block"
            />
            <span className="text-sm font-semibold text-pw-ink-2">Reports · Revenue</span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-full border border-pw-line bg-white px-4 py-2 text-[13px] font-semibold">
              Sales through {r.throughLabel}
            </span>
            {canEditPlan ? (
              <Link
                href={"/reports/revenue/plan" as never}
                className="rounded-full border border-pw-line bg-white px-4 py-2 text-[13px] font-semibold hover:border-pw-teal print:hidden"
              >
                Revenue plan
              </Link>
            ) : null}
            <ExportButton />
          </div>
        </div>
        <nav
          aria-label="Report sections"
          className="mt-3 flex gap-6 overflow-x-auto [scrollbar-width:none] print:hidden"
        >
          {TABS.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="shrink-0 border-b-2 border-transparent pt-2.5 pb-3 text-sm font-medium text-pw-ink-2 hover:border-pw-teal hover:text-pw-slate"
            >
              {label}
            </a>
          ))}
        </nav>
      </header>

      <div className="flex flex-col gap-[46px] px-5 pt-10 pb-14 sm:px-10">
        <section id="overview" className="flex scroll-mt-6 flex-col gap-5 sm:scroll-mt-48">
          {!r.hasPlan ? <NoPlan canEdit={canEditPlan} /> : null}
          <Hero r={r} />
        </section>

        <Section
          id="months"
          title="Month by month"
          sub="Net sales against each month's plan. The month in progress is measured against its plan to date, prorated by days."
        >
          <div className="-mx-1 flex snap-x gap-3.5 overflow-x-auto px-1 pb-2">
            {r.months
              .filter((m) => m.state !== "future")
              .reverse()
              .map((m) => (
                <MonthPanel key={m.key} m={m} />
              ))}
          </div>
        </Section>

        <Section
          id="this-month"
          title={`${monthName} so far`}
          sub={
            r.current.month.planCents
              ? `${r.current.month.short} 1-${r.current.month.daysElapsed}, against the ${money(r.current.month.planCents)} ${monthName} plan.`
              : `${r.current.month.short} 1-${r.current.month.daysElapsed}. No plan for ${monthName} yet.`
          }
        >
          <MonthToDate month={r.current.month} daily={r.current.daily} />
        </Section>

        <Section
          id="channels"
          title="Channel sales"
          sub={`${r.periodLabel}. Plan to date is each month's target, prorated for the month in progress.`}
        >
          <ChannelTable r={r} />
        </Section>

        <Section
          id="products"
          title="Product sales"
          sub="Direct-to-consumer kits. An order's net sales are shared across its kits by list price, so discounts land on the kits they applied to."
        >
          <ProductSales periods={r.products.periods} weekly={r.products.weekly} />
        </Section>

        <p className="text-xs leading-relaxed text-pw-ink-3">
          Net sales are order totals less tax and shipping, after discounts, for orders not
          cancelled or fully refunded. Partial refunds are not taken off. Shopify orders tagged
          Wholesale (Faire) count as independents; wholesale orders entered in admin count towards
          their company&apos;s channel.
        </p>
      </div>
    </div>
  );
}

function NoPlan({ canEdit }: { canEdit: boolean }) {
  return (
    <Card className="border-[#E9C977] bg-[#FBF3DF]">
      <p className="text-sm text-[#6B5212]">
        <b>No revenue plan yet.</b> Sales show below, but there&apos;s nothing to measure them
        against until monthly targets are added
        {canEdit ? (
          <>
            {" "}
            on the{" "}
            <Link href={"/reports/revenue/plan" as never} className="font-semibold underline">
              Revenue plan
            </Link>{" "}
            page
          </>
        ) : null}
        .
      </p>
    </Card>
  );
}

function StatusPill({ status }: { status: PlanStatus }) {
  const s = STATUS[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-[0.04em] whitespace-nowrap",
        s.bg,
        s.text,
      )}
    >
      <span aria-hidden className={cn("size-1.5 rounded-full", s.dot)} />
      {s.label.toUpperCase()}
    </span>
  );
}

// ── Hero ───────────────────────────────────────────────────────────────
function Hero({ r }: { r: RevenueReport }) {
  const { totals } = r;
  const diff = totals.actualCents - totals.planToDateCents;
  const max = Math.max(...r.months.map((m) => Math.max(m.planCents, m.actualCents)), 1);
  const scale = Math.max(totals.planCents, totals.actualCents, 1);
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap gap-8 px-[22px] pt-6 pb-5 sm:px-7">
        <div className="min-w-0 flex-[1_1_320px]">
          <Eyebrow>SALES TO DATE</Eyebrow>
          <p className="mt-1 text-[13px] text-pw-ink-2">{r.periodLabel}</p>
          <p className="mt-3 font-display text-[clamp(32px,5.25vw,52px)] leading-none font-normal tracking-[-0.03em]">
            {money(totals.actualCents)}
          </p>
          <div className="mt-6 grid grid-cols-3 gap-4">
            <div>
              <StatLabel>{r.planSpanLabel.toUpperCase()} PLAN</StatLabel>
              <p className="mt-1.5 text-[17px] font-bold">
                {r.hasPlan ? moneyShort(totals.planCents) : "–"}
              </p>
            </div>
            <div>
              <StatLabel>PLAN TO DATE</StatLabel>
              <p className="mt-1.5 text-[17px] font-bold">
                {r.hasPlan ? money(totals.planToDateCents) : "–"}
              </p>
            </div>
            <div>
              <StatLabel>OVER (UNDER)</StatLabel>
              <p
                className={cn(
                  "mt-1.5 text-[17px] font-bold",
                  r.hasPlan && diff < 0 && "text-pw-bad",
                )}
              >
                {r.hasPlan ? overUnder(diff) : "–"}
              </p>
            </div>
          </div>
        </div>

        <figure className="flex min-w-0 flex-[1_1_380px] flex-col">
          <figcaption className="flex justify-end gap-4 text-xs text-pw-ink-2">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-[3px] bg-pw-grad-up opacity-35" />
              Plan
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-[3px] bg-pw-grad-up" />
              Actual
            </span>
          </figcaption>
          <div
            className="mt-3 flex h-[170px] items-end gap-2 sm:gap-3"
            role="img"
            aria-label={`Monthly net sales against plan, ${r.planSpanLabel}.`}
          >
            {r.months.map((m) => (
              <div key={m.key} className="flex h-full min-w-0 flex-1 flex-col items-center gap-2">
                <div className="flex w-full flex-1 items-end justify-center gap-1">
                  <div
                    className="w-[42%] max-w-6 rounded-t-[5px] bg-pw-grad-up opacity-35"
                    style={{ height: `${(m.planCents / max) * 100}%` }}
                    title={`${m.short} plan ${money(m.planCents)}`}
                  />
                  {m.state === "future" ? (
                    <div
                      className="w-[42%] max-w-6 rounded-t-[5px] border border-dashed border-pw-line bg-[repeating-linear-gradient(135deg,#EFE6D6_0_4px,transparent_4px_8px)]"
                      style={{ height: `${Math.max((m.planCents / max) * 100, 8)}%` }}
                      title={`${m.short}: not started`}
                    />
                  ) : (
                    <div
                      className="w-[42%] max-w-6 rounded-t-[5px] bg-pw-grad-up"
                      style={{
                        height: `${Math.max((m.actualCents / max) * 100, m.actualCents ? 1 : 0)}%`,
                      }}
                      title={`${m.short} actual ${money(m.actualCents)}`}
                    />
                  )}
                </div>
                <span
                  className={cn("text-xs", m.state === "current" ? "font-bold" : "text-pw-ink-3")}
                >
                  {m.short}
                </span>
              </div>
            ))}
          </div>
        </figure>
      </div>

      {r.hasPlan ? (
        <div className="border-t border-pw-line bg-pw-card-2 px-[22px] py-4 sm:px-7">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="text-[13px] font-bold tracking-[0.055em] uppercase">Tracking on plan</p>
            <p className="text-xs text-pw-ink-2">
              {pct(totals.actualCents, totals.planCents)}% of the {r.planSpanLabel} plan ·{" "}
              {pct(totals.actualCents, totals.planToDateCents)}% of plan to date
            </p>
          </div>
          <div className="relative mt-3 h-3 rounded-full bg-pw-line-2">
            <div
              className="h-full rounded-full bg-pw-grad"
              style={{ width: `${Math.min((totals.actualCents / scale) * 100, 100)}%` }}
            />
            <div
              aria-hidden
              className="absolute -top-1 h-5 w-0.5 rounded bg-pw-slate"
              style={{ left: `${Math.min((totals.planToDateCents / scale) * 100, 100)}%` }}
              title={`Plan to date ${money(totals.planToDateCents)}`}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-pw-ink-3">
            <span>$0</span>
            <span>Marker: plan to date</span>
            <span>{moneyShort(totals.planCents)}</span>
          </div>
        </div>
      ) : null}
    </Card>
  );
}

// ── Month panels ───────────────────────────────────────────────────────
function MonthPanel({ m }: { m: RevenueMonth }) {
  const partial = m.state === "current" && m.daysElapsed < m.daysInMonth;
  const target = m.planToDateCents;
  const top = Math.max(m.planCents, m.actualCents, 1);
  const fill =
    m.status === "ahead"
      ? "bg-pw-good"
      : m.status === "close"
        ? "bg-pw-warn"
        : m.status === "behind"
          ? "bg-pw-bad"
          : "bg-pw-blue";
  return (
    <Card className={cn("w-[300px] shrink-0 snap-start", partial && "border-pw-teal/40")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-normal tracking-[-0.02em]">{m.label}</h3>
          {partial ? (
            <p className="mt-0.5 text-xs text-pw-ink-3">
              Month to date · {m.short} 1-{m.daysElapsed}
            </p>
          ) : null}
        </div>
        <StatusPill status={m.status} />
      </div>
      <p className="mt-4 text-[22px] font-bold tracking-[-0.01em]">{money(m.actualCents)}</p>
      <p className="mt-0.5 text-xs text-pw-ink-2">
        {target > 0 ? (
          <>
            vs {money(target)} {partial ? "plan to date" : "plan"} ·{" "}
            <b>{pct(m.actualCents, target)}%</b>
          </>
        ) : (
          "No plan for this month"
        )}
      </p>
      <div className="relative mt-3 h-2 rounded-full bg-pw-line-2">
        <div
          className={cn("h-full rounded-full", fill)}
          style={{ width: `${Math.min((m.actualCents / top) * 100, 100)}%` }}
        />
        {target > 0 ? (
          <div
            aria-hidden
            className="absolute -top-1 h-4 w-0.5 rounded bg-pw-slate"
            style={{ left: `${Math.min((target / top) * 100, 100)}%` }}
          />
        ) : null}
      </div>
      <p className="mt-1.5 h-4 text-right text-[11px] text-pw-ink-3">
        {m.planCents ? `Full month plan ${money(m.planCents)}` : ""}
      </p>
      <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-pw-line-2 pt-3">
        <div>
          <dt className="text-[10px] font-bold tracking-[0.12em] text-pw-ink-3">DTC</dt>
          <dd className="mt-1 text-sm font-semibold">{money(m.dtcCents)}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-bold tracking-[0.12em] text-pw-ink-3">WHOLESALE</dt>
          <dd className="mt-1 text-sm font-semibold">{money(m.wholesaleCents)}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-bold tracking-[0.12em] text-pw-ink-3">ORDERS</dt>
          <dd className="mt-1 text-sm font-semibold">{m.orders.toLocaleString("en-US")}</dd>
        </div>
      </dl>
    </Card>
  );
}

// ── Channels ───────────────────────────────────────────────────────────
function ChannelTable({ r }: { r: RevenueReport }) {
  const totalActual = r.channels.reduce((a, c) => a + c.actualCents, 0);
  const groups = [
    {
      key: "dtc",
      label: "Direct to consumer",
      rows: r.channels.filter((c) => c.segment === "dtc"),
    },
    {
      key: "wholesale",
      label: "Wholesale",
      rows: r.channels.filter((c) => c.segment === "wholesale"),
    },
  ].filter((g) => g.rows.length);
  const th =
    "px-3 py-2.5 text-right text-[10px] font-bold tracking-[0.12em] text-pw-ink-3 whitespace-nowrap";
  const td = "px-3 py-3 text-right whitespace-nowrap";
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="border-b border-pw-line">
          <tr>
            <th className={cn(th, "pl-[22px] text-left")}>CHANNEL</th>
            <th className={th}>ORDERS</th>
            <th className={th}>NET SALES</th>
            <th className={th}>SHARE</th>
            <th className={th}>PLAN TO DATE</th>
            <th className={th}>VS PLAN</th>
            <th className={cn(th, "pr-[22px]")}>{r.planSpanLabel.toUpperCase()} PLAN</th>
          </tr>
        </thead>
        {groups.map((g) => (
          <tbody key={g.key} className="border-b border-pw-line-2 last:border-b-0">
            <tr>
              <td
                colSpan={7}
                className="bg-pw-card-2 px-[22px] py-2 text-xs font-bold text-pw-ink-2"
              >
                {g.label}
              </td>
            </tr>
            {g.rows.map((c) => (
              <tr key={c.channel} className="border-t border-pw-line-2">
                <td className="min-w-[230px] py-3 pr-3 pl-[22px]">
                  <span className="flex items-center gap-2.5">
                    <span
                      aria-hidden
                      className="size-2.5 shrink-0 rounded-[3px]"
                      style={{ background: CHANNEL_COLOR[c.channel] }}
                    />
                    <span>
                      <span className="font-semibold">{c.label}</span>
                      <span className="block text-xs text-pw-ink-3">{c.note}</span>
                    </span>
                  </span>
                </td>
                <td className={td}>{c.orders.toLocaleString("en-US")}</td>
                <td className={cn(td, "font-bold")}>{money(c.actualCents)}</td>
                <td className={cn(td, "text-pw-ink-2")}>{pct(c.actualCents, totalActual) ?? 0}%</td>
                <td className={td}>{c.planToDateCents ? money(c.planToDateCents) : "–"}</td>
                <td className={td}>
                  {c.planToDateCents ? (
                    <StatusPill status={c.status} />
                  ) : (
                    <span className="text-pw-ink-3">–</span>
                  )}
                </td>
                <td className={cn(td, "pr-[22px]")}>{c.planCents ? money(c.planCents) : "–"}</td>
              </tr>
            ))}
          </tbody>
        ))}
        <tfoot className="border-t border-pw-line font-bold">
          <tr>
            <td className="py-3 pr-3 pl-[22px]">Total</td>
            <td className={td}>{r.totals.orders.toLocaleString("en-US")}</td>
            <td className={td}>{money(r.totals.actualCents)}</td>
            <td className={td}>100%</td>
            <td className={td}>{r.hasPlan ? money(r.totals.planToDateCents) : "–"}</td>
            <td className={td}>{r.hasPlan ? <StatusPill status={r.totals.status} /> : "–"}</td>
            <td className={cn(td, "pr-[22px]")}>{r.hasPlan ? money(r.totals.planCents) : "–"}</td>
          </tr>
        </tfoot>
      </table>
    </Card>
  );
}
