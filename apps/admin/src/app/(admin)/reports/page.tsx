import type { ReactNode } from "react";
import Link from "next/link";
import { Plus_Jakarta_Sans } from "next/font/google";
import { getMonthlyReport, type AttentionTone, type MonthlyReport } from "@petwealth/api";
import { PANEL_LABEL, formatCents, type Panel } from "@petwealth/domain";
import { cn } from "@petwealth/ui";
import { requireStaff } from "@/lib/auth";
import { ExportButton, MonthPicker } from "./report-controls";

export const metadata = { title: "Monthly report" };

/** Brand body face for the report (the rest of the admin still uses Inter). */
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap" });

// ── Formatting ─────────────────────────────────────────────────────────
const num = (v: number) => v.toLocaleString("en-US");
const money = (cents: number) => formatCents(Math.round(cents / 100) * 100).replace(/\.00$/, "");
const moneyShort = (cents: number) => (cents >= 100_000 ? `$${(cents / 100_000).toFixed(1)}k` : money(cents));
const signed = (pct: number) => (pct > 0 ? `+${pct}%` : `${pct}%`);
/** "31 hours" under two days, then "4.6 days". */
const duration = (hours: number | null) =>
  hours == null ? null : hours < 48 ? `${Math.round(hours)} hours` : `${(hours / 24).toFixed(1)} days`;
const pctOf = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0);
/** "yet" only while the month is still running. */
const yet = (r: MonthlyReport) => (r.period.isPartial ? " yet" : "");

const PANEL_DOT: Record<Panel, string> = { fecal: "bg-pw-teal", oral: "bg-[#19368B]", respiratory: "bg-[#563D88]" };
const TONE: Record<AttentionTone, { label: string; className: string }> = {
  nudge: { label: "NUDGE", className: "bg-pw-line-2 text-pw-ink-2" },
  check: { label: "CHECK", className: "bg-[#F6E7C4] text-[#6B5212]" },
  escalated: { label: "ESCALATED", className: "bg-[#F5DCE4] text-[#8A2E4D]" },
  ready: { label: "READY", className: "bg-[#DCEFE6] text-[#1F5A43]" },
  retry: { label: "RETRY", className: "bg-[#F5DCE4] text-[#8A2E4D]" },
};
const STEP_VERB: Record<string, string> = {
  shipped: "shipped",
  activated: "activated",
  received: "reached the lab",
  released: "released",
};

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const staff = await requireStaff("dashboard.view");
  const sp = await searchParams;
  const r = await getMonthlyReport(staff, { month: typeof sp.month === "string" ? sp.month : undefined });
  const when = r.period.isPartial ? "this month." : `in ${r.period.monthLabel.split(" ")[0]}.`;

  return (
    <div className={cn(jakarta.className, "rounded-[20px] border border-pw-line bg-pw-stone text-pw-slate tabular-nums print:rounded-none print:border-0")}>
      <ReportHeader r={r} />

      <div className="flex flex-col gap-[46px] px-5 pt-10 pb-14 sm:px-10">
        <section id="overview" className="flex scroll-mt-6 sm:scroll-mt-48 flex-wrap items-end gap-7">
          <div className="min-w-0 flex-[999_1_440px]">
            <Eyebrow className="mb-3.5">MONTHLY REPORT · {r.period.label.toUpperCase()}</Eyebrow>
            <h1 className="font-display text-[clamp(36px,5.25vw,56px)] leading-[1.04] font-normal tracking-[-0.03em]">
              {r.headline.pets ? `${num(r.headline.pets)} ${r.headline.pets === 1 ? "pet" : "pets"} got answers ` : `No results released${yet(r)} `}
              <span className="text-pw-teal">{when}</span>
            </h1>
            <HeadlineSummary r={r} />
          </div>
          <div className="grid flex-[1_1_400px] grid-cols-2 gap-3">
            <StatTile label="REVENUE" value={money(r.kpis.revenueCents.value)} change={r.kpis.revenueCents.changePct} vs={r.period.prevLabel} />
            <StatTile label="ORDERS" value={num(r.kpis.orders.value)} change={r.kpis.orders.changePct} vs={r.period.prevLabel} />
            <StatTile label="KITS ORDERED" value={num(r.kpis.kits.value)} change={r.kpis.kits.changePct} vs={r.period.prevLabel} />
            <StatTile label="NEW CUSTOMERS" value={num(r.kpis.newCustomers.value)} change={r.kpis.newCustomers.changePct} vs={r.period.prevLabel} />
          </div>
        </section>

        <Section
          id="journey"
          title="The kit journey"
          sub={`Kits from orders placed ${r.period.label}, and how far each has got so far. Each rate is a share of the step before.${r.period.isPartial ? " Recent orders are still on their way, so later steps fill in as the month goes on." : ""}`}
        >
          <Journey r={r} />
        </Section>

        <Section id="demand" title="Demand" sub={`Revenue excludes refunded orders. The same days of ${r.period.prevMonthLabel} sit faded behind each week.`}>
          <Demand r={r} />
        </Section>

        <Section id="lab" title="Lab" sub="Turnaround runs from the kit arriving at the lab to its result reaching the pet parent.">
          <Lab r={r} />
        </Section>

        <Section id="results" title="What results show" sub="Released results by health status, per test. A kit counts once, at its latest result.">
          <Outcomes r={r} />
        </Section>

        <Section id="attention" title="Needs a look" sub="Stuck right now, whichever month is showing. Each opens the matching list.">
          <Attention r={r} />
        </Section>

        <p className="text-xs text-pw-ink-3">
          Every number comes from the same tables as the list pages · Months run in UTC · Updated{" "}
          {new Date(r.generatedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" })} UTC
        </p>
      </div>
    </div>
  );
}

// ── Header ─────────────────────────────────────────────────────────────
const TABS = [
  ["overview", "Overview"],
  ["journey", "Kit journey"],
  ["demand", "Demand"],
  ["lab", "Lab"],
  ["results", "Results"],
  ["attention", "Needs a look"],
] as const;

function ReportHeader({ r }: { r: MonthlyReport }) {
  return (
    <header className="z-[5] rounded-t-[20px] border-b border-pw-line bg-pw-stone/95 px-5 pt-5 backdrop-blur sm:sticky sm:top-16 sm:px-10 print:static">
      <div className="flex flex-wrap items-center justify-between gap-3.5">
        <div className="flex items-center gap-3.5">
          {/* The sidebar carries the logo on screen; the printed report carries its own. */}
          <img src="/brand/logo-dark.svg" alt="Petwealth" className="hidden h-[22px] w-auto print:block" />
          <span className="text-sm font-semibold text-pw-ink-2">Reports · Monthly report</span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 print:hidden">
          <MonthPicker value={r.period.month} months={r.months} />
          <ExportButton />
        </div>
      </div>
      <nav aria-label="Report sections" className="mt-3 flex gap-6 overflow-x-auto [scrollbar-width:none] print:hidden">
        {TABS.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="shrink-0 border-b-2 border-transparent pt-2.5 pb-3 text-sm font-medium text-pw-ink-2 hover:border-pw-teal hover:text-pw-slate">
            {label}
          </a>
        ))}
      </nav>
    </header>
  );
}

function HeadlineSummary({ r }: { r: MonthlyReport }) {
  const parts: string[] = [];
  const { results, resultsChangePct } = r.headline;
  if (results) {
    const change =
      resultsChangePct == null
        ? ""
        : resultsChangePct === 0
          ? `, level with ${r.period.prevLabel}`
          : `, ${resultsChangePct > 0 ? "up" : "down"} ${Math.abs(resultsChangePct)}% on ${r.period.prevLabel}`;
    parts.push(`${num(results)} ${results === 1 ? "result" : "results"} released to pet parents${change}.`);
  }
  if (r.lab.medianHours != null) {
    parts.push(`Median lab turnaround was ${duration(r.lab.medianHours)}${r.lab.onTimePct != null ? `, and ${r.lab.onTimePct}% landed inside 48 hours` : ""}.`);
  }
  if (!parts.length) parts.push("Results show up here as the lab releases them.");
  return <p className="mt-4 max-w-[540px] text-[15px] leading-relaxed text-pw-ink-2">{parts.join(" ")}</p>;
}

// ── Building blocks ────────────────────────────────────────────────────
function Section({ id, title, sub, children }: { id: string; title: string; sub: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 sm:scroll-mt-48 border-t border-pw-line pt-10 print:break-inside-avoid">
      <h2 className="font-display text-2xl font-normal tracking-[-0.02em]">{title}</h2>
      <p className="mt-1.5 mb-5 max-w-3xl text-[13px] leading-relaxed text-pw-ink-2">{sub}</p>
      {children}
    </section>
  );
}

function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-[14px] border border-pw-line bg-white px-[22px] py-5", className)}>{children}</div>;
}

function Eyebrow({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn("text-[11px] font-bold tracking-[0.14em] text-pw-ink-3", className)}>{children}</p>;
}

function CardTitle({ children }: { children: ReactNode }) {
  return <p className="text-[13px] font-bold tracking-[0.055em] uppercase">{children}</p>;
}

function StatLabel({ children }: { children: ReactNode }) {
  return <p className="text-[10px] font-bold tracking-[0.12em] text-pw-ink-3">{children}</p>;
}

/** Keeps "Oct 1-28" on one line. */
const NoWrap = ({ children }: { children: ReactNode }) => <span className="whitespace-nowrap">{children}</span>;

function StatTile({ label, value, change, vs, note }: { label: string; value: string; change?: number | null; vs?: string; note?: ReactNode }) {
  return (
    <div className="rounded-[14px] border border-pw-line bg-white px-[18px] py-4">
      <StatLabel>{label}</StatLabel>
      <p className="mt-2 text-[22px] font-bold tracking-[-0.01em]">{value}</p>
      {vs !== undefined ? (
        <p className="mt-1 text-xs">
          {change == null ? (
            <span className="text-pw-ink-3">
              Nothing to compare in <NoWrap>{vs}</NoWrap>
            </span>
          ) : (
            <>
              <span className={cn("font-semibold", change >= 0 ? "text-pw-good" : "text-pw-bad")}>{signed(change)}</span>{" "}
              <span className="text-pw-ink-3">
                vs <NoWrap>{vs}</NoWrap>
              </span>
            </>
          )}
        </p>
      ) : null}
      {note ? <p className="mt-1 text-xs text-pw-ink-2">{note}</p> : null}
    </div>
  );
}

function Swatch({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={cn("size-2.5 rounded-[3px]", className)} />
      {label}
    </span>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-pw-ink-2">{children}</p>;
}

// ── Kit journey ────────────────────────────────────────────────────────
function Journey({ r }: { r: MonthlyReport }) {
  const { steps, biggestDrop, medianOrderToResultHours } = r.journey;
  const max = steps[0]?.n ?? 0;
  if (!max) return <Card><Empty>No orders placed in {r.period.label}{yet(r)}.</Empty></Card>;
  return (
    <Card className="px-[22px] py-6">
      <ol className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        {steps.map((st, i) => (
          <li key={st.key} className="flex flex-col gap-3">
            <span className="text-xs font-bold tracking-[0.06em] text-pw-ink-3">
              {i + 1} · {st.label.toUpperCase()}
            </span>
            <div aria-hidden className="flex h-[150px] items-end overflow-hidden rounded-[10px] bg-pw-card-2 sm:h-[170px]">
              <div
                className="w-full rounded-t-[10px] bg-pw-grad-up"
                style={{ height: `${Math.max(pctOf(st.n, max), st.n ? 2 : 0)}%`, opacity: 0.55 + 0.45 * (i / (steps.length - 1)) }}
              />
            </div>
            <p className="text-[26px] font-bold tracking-[-0.02em]">{num(st.n)}</p>
            <p className="-mt-1.5 text-[12.5px] leading-snug text-pw-ink-2">
              {i === 0 ? (
                <>kits in {num(r.kpis.orders.value)} orders</>
              ) : (
                <>
                  <strong className="text-pw-slate">{st.ratePct ?? 0}%</strong> {STEP_VERB[st.key]}
                  {st.medianHours != null ? ` · median ${duration(st.medianHours)}` : ""}
                </>
              )}
            </p>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap gap-x-7 gap-y-2.5 border-t border-pw-line-2 pt-4 text-[13px] text-pw-ink-2">
        {biggestDrop ? (
          <span>
            <strong className="text-pw-slate">Biggest drop:</strong> {biggestDrop.from.toLowerCase()} to {biggestDrop.to.toLowerCase()}, {num(biggestDrop.lost)} kits
          </span>
        ) : null}
        {medianOrderToResultHours != null ? (
          <span>
            <strong className="text-pw-slate">Order to answer:</strong> median {duration(medianOrderToResultHours)} end to end
          </span>
        ) : null}
      </div>
    </Card>
  );
}

// ── Demand ─────────────────────────────────────────────────────────────
function Demand({ r }: { r: MonthlyReport }) {
  const max = Math.max(1, ...r.weeks.flatMap((w) => [w.revenueCents, w.prevRevenueCents ?? 0]));
  const cols = { gridTemplateColumns: `repeat(${r.weeks.length}, minmax(0, 1fr))` };
  return (
    <div className="flex flex-wrap gap-4">
      <Card className="min-w-0 flex-[2_1_520px]">
        <div className="flex flex-wrap items-baseline justify-between gap-2.5">
          <CardTitle>Revenue by week</CardTitle>
          <div className="flex gap-4 text-xs text-pw-ink-2">
            <Swatch className="bg-pw-grad" label={r.period.monthLabel.split(" ")[0]!} />
            <Swatch className="bg-pw-blue/35" label={r.period.prevMonthLabel} />
          </div>
        </div>
        <p className="mt-2.5 text-[28px] font-bold tracking-[-0.02em]">
          {money(r.kpis.revenueCents.value)}{" "}
          {r.kpis.revenueCents.changePct != null ? (
            <span className={cn("text-[13px] font-semibold", r.kpis.revenueCents.changePct >= 0 ? "text-pw-good" : "text-pw-bad")}>
              {signed(r.kpis.revenueCents.changePct)} vs {r.period.prevLabel}
            </span>
          ) : null}
        </p>
        <div className="mt-4 grid items-end gap-3 border-b border-pw-line sm:gap-[18px]" style={cols}>
          {r.weeks.map((w) => (
            <div key={w.label} className="flex flex-col items-center gap-1.5">
              <span className="text-xs font-bold">{moneyShort(w.revenueCents)}</span>
              <div aria-hidden className="relative h-[160px] w-full max-w-[92px]">
                {w.prevRevenueCents != null ? (
                  <div className="absolute bottom-0 left-0 w-[72%] rounded-t-[8px] bg-pw-blue/35" style={{ height: `${pctOf(w.prevRevenueCents, max)}%` }} />
                ) : null}
                <div className="absolute right-0 bottom-0 w-[72%] rounded-t-[8px] bg-pw-grad" style={{ height: `${pctOf(w.revenueCents, max)}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 grid gap-3 sm:gap-[18px]" style={cols}>
          {r.weeks.map((w) => (
            <span key={w.label} className="text-center text-xs text-pw-ink-3">
              {w.label}
              {w.isPartial ? <span className="block">so far</span> : null}
            </span>
          ))}
        </div>
      </Card>

      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
        <Card>
          <CardTitle>Where orders come from</CardTitle>
          {r.channels.length ? (
            <ul className="mt-3.5 flex flex-col gap-3">
              {r.channels.map((c) => (
                <li key={c.source}>
                  <div className="flex justify-between gap-3 text-[13px]">
                    <span className="font-semibold">{c.label}</span>
                    <span className="text-pw-ink-2">
                      {money(c.revenueCents)} · {c.sharePct}%
                    </span>
                  </div>
                  <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-pw-stone-2">
                    <div className="h-full rounded-full bg-pw-grad" style={{ width: `${c.sharePct}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No orders{yet(r)}.</Empty>
          )}
        </Card>
        <Card>
          <CardTitle>Kits ordered by test</CardTitle>
          <table className="mt-3 w-full text-[13px]">
            <thead>
              <tr className="text-left">
                <th className="pb-2 font-normal"><StatLabel>TEST</StatLabel></th>
                <th className="pb-2 text-right font-normal"><StatLabel>DOG</StatLabel></th>
                <th className="pb-2 pl-5 text-right font-normal"><StatLabel>CAT</StatLabel></th>
              </tr>
            </thead>
            <tbody>
              {r.kitsByTest.map((t) => (
                <tr key={t.panel}>
                  <td className="py-1">
                    <span className="flex items-center gap-2 font-semibold">
                      <span aria-hidden className={cn("size-2 rounded-full", PANEL_DOT[t.panel])} />
                      {PANEL_LABEL[t.panel]}
                    </span>
                  </td>
                  <td className="py-1 text-right">{num(t.dog)}</td>
                  <td className="py-1 pl-5 text-right">{num(t.cat)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}

// ── Lab ────────────────────────────────────────────────────────────────
function Lab({ r }: { r: MonthlyReport }) {
  const { lab } = r;
  const max = Math.max(1, ...lab.bins.map((b) => b.n));
  return (
    <div className="flex flex-wrap gap-4">
      <Card className="min-w-0 flex-[2_1_520px]">
        <CardTitle>Turnaround, {num(lab.timed)} released results</CardTitle>
        {lab.timed ? (
          <>
            <div className="mt-5 grid grid-cols-6 items-end gap-2 border-b border-pw-line sm:gap-3">
              {lab.bins.map((b) => (
                <div key={b.label} className="flex flex-col items-center gap-1.5">
                  <span className="text-xs font-bold">{num(b.n)}</span>
                  <div aria-hidden className="flex h-[130px] w-full items-end">
                    <div
                      className={cn("w-full rounded-t-[8px]", b.onTime ? "bg-pw-grad-up" : "bg-pw-warn")}
                      style={{ height: `${Math.max(pctOf(b.n, max), b.n ? 4 : 0)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-6 gap-2 sm:gap-3">
              {lab.bins.map((b) => (
                <span key={b.label} className="text-center text-[11px] whitespace-nowrap text-pw-ink-3 sm:text-xs">
                  {b.label}
                </span>
              ))}
            </div>
            <div className="mt-3.5 flex flex-wrap gap-4 text-xs text-pw-ink-2">
              <Swatch className="bg-pw-teal" label="Inside the 48 hour promise" />
              <Swatch className="bg-pw-warn" label="Over 48 hours" />
            </div>
          </>
        ) : (
          <Empty>No results released in {r.period.label}{yet(r)}.</Empty>
        )}
      </Card>
      <div className="grid min-w-0 flex-[1_1_300px] grid-cols-2 content-start gap-3">
        <StatTile
          label="MEDIAN TURNAROUND"
          value={duration(lab.medianHours) ?? `None${yet(r)}`}
          note={
            lab.prevMedianHours == null ? (
              <>
                Nothing to compare in <NoWrap>{r.period.prevLabel}</NoWrap>
              </>
            ) : (
              <>
                {duration(lab.prevMedianHours)} in <NoWrap>{r.period.prevLabel}</NoWrap>
              </>
            )
          }
        />
        <StatTile
          label="INSIDE 48 HOURS"
          value={lab.onTimePct == null ? `None${yet(r)}` : `${lab.onTimePct}%`}
          note={`${num(lab.onTimeN)} of ${num(lab.timed)} results`}
        />
        <StatTile
          label="RERUN RATE"
          value={lab.rerunRatePct == null ? `None${yet(r)}` : `${lab.rerunRatePct}%`}
          note={`${num(lab.reruns)} reruns, ${num(lab.receivedAtLab)} kits received`}
        />
        <StatTile label="LAB FILES RELEASED" value={num(lab.batchesReleased)} note="Uploads fully released" />
      </div>
    </div>
  );
}

// ── What results show ──────────────────────────────────────────────────
function Outcomes({ r }: { r: MonthlyReport }) {
  if (!r.lab.released) return <Card><Empty>No results released in {r.period.label}{yet(r)}.</Empty></Card>;
  return (
    <Card className="p-[22px]">
      <ul className="flex flex-col gap-[18px]">
        {r.outcomes.map((o) => {
          const segs = [
            { key: "clean", n: o.clean, className: "bg-pw-good text-white" },
            { key: "attn", n: o.needsAttention, className: "bg-pw-attn text-pw-slate" },
            { key: "crit", n: o.critical, className: "bg-pw-bad text-white" },
          ];
          return (
            <li key={o.panel} className="grid grid-cols-[minmax(96px,150px)_minmax(0,1fr)] items-center gap-4">
              <div>
                <p className="text-sm font-bold">{PANEL_LABEL[o.panel]}</p>
                <p className="mt-0.5 text-xs text-pw-ink-2">
                  {num(o.n)} {o.n === 1 ? "result" : "results"}
                </p>
              </div>
              {o.n ? (
                <div className="flex h-[34px] overflow-hidden rounded-[8px] bg-pw-line-2 text-xs font-bold">
                  {segs.map((sg) => {
                    const pct = pctOf(sg.n, o.n);
                    return pct ? (
                      <div key={sg.key} className={cn("flex items-center justify-center overflow-hidden whitespace-nowrap", sg.className)} style={{ width: `${pct}%` }}>
                        {pct >= 7 ? `${Math.round(pct)}%` : ""}
                      </div>
                    ) : null;
                  })}
                </div>
              ) : (
                <p className="text-xs text-pw-ink-3">No results this period</p>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-[18px] flex flex-wrap gap-4 text-xs text-pw-ink-2">
        <Swatch className="bg-pw-good" label="Clean" />
        <Swatch className="bg-pw-attn" label="Needs attention" />
        <Swatch className="bg-pw-bad" label="Critical" />
      </div>
    </Card>
  );
}

// ── Needs a look ───────────────────────────────────────────────────────
function Attention({ r }: { r: MonthlyReport }) {
  if (!r.attention.length) return <Card><Empty>Nothing is stuck right now.</Empty></Card>;
  return (
    <ul className="overflow-hidden rounded-[14px] border border-pw-line bg-white">
      {r.attention.map((a) => (
        <li key={a.key} className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-pw-line-2 px-[22px] py-4 last:border-b-0">
          <span className="min-w-14 text-[22px] font-bold tracking-[-0.01em]">{num(a.n)}</span>
          <div className="min-w-0 flex-[1_1_260px]">
            <p className="text-sm font-semibold">{a.title}</p>
            <p className="mt-0.5 text-[12.5px] text-pw-ink-2">{a.detail}</p>
          </div>
          <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold tracking-[0.04em]", TONE[a.tone].className)}>{TONE[a.tone].label}</span>
          {a.href ? (
            <Link
              href={a.href as never}
              className="inline-flex min-h-10 items-center rounded-full border border-pw-line px-3.5 text-[13px] font-semibold text-pw-slate hover:border-pw-teal print:hidden"
            >
              {a.cta}
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
