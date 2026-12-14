"use client";

import { useState, type ReactNode } from "react";
import type { ProductPeriod, ProductSalesRow, RevenueMonth, RevenueReport } from "@petwealth/api";
import { cn } from "@petwealth/ui";
import { Card, Empty, StatLabel } from "@/components/report-ui";
import { SERIES, money, moneyShort, overUnder, pct } from "./format";

function Toggle<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="inline-flex rounded-full border border-pw-line bg-white p-1 print:hidden"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-full px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors",
            value === o.value ? "bg-pw-slate text-white" : "text-pw-ink-2 hover:text-pw-slate",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ── This month ─────────────────────────────────────────────────────────

const W = 760;
const H = 260;
const PAD = { l: 64, r: 16, t: 24, b: 34 };

/** Round an axis top up to a tidy number. */
function niceTop(v: number) {
  if (v <= 0) return 10_000;
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / p / 0.5) * 0.5 * p;
}

function Gridlines({ top, y }: { top: number; y: (c: number) => number }) {
  return (
    <>
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line
            x1={PAD.l}
            x2={W - PAD.r}
            y1={y(top * f)}
            y2={y(top * f)}
            stroke="#EFE6D6"
            strokeWidth={1.5}
          />
          <text
            x={PAD.l - 10}
            y={y(top * f) + 4}
            textAnchor="end"
            className="fill-pw-ink-3 text-[12px]"
          >
            {moneyShort(top * f)}
          </text>
        </g>
      ))}
    </>
  );
}

export function MonthToDate({ month, daily }: { month: RevenueMonth; daily: number[] }) {
  const [view, setView] = useState<"pace" | "daily">("pace");
  const days = month.daysInMonth;
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const x = (day: number) => PAD.l + (day / days) * iw;
  const diff = month.actualCents - month.planToDateCents;
  const ticks = [1, Math.ceil(days / 2), days];

  let chart: ReactNode;
  if (view === "pace") {
    const cum = daily.reduce<number[]>((a, v) => [...a, (a.at(-1) ?? 0) + v], []);
    const top = niceTop(Math.max(month.planCents, cum.at(-1) ?? 0));
    const y = (c: number) => PAD.t + ih - (c / top) * ih;
    const path = [
      `M ${x(0)} ${y(0)}`,
      ...cum.map((c, i) => `L ${x(i + 1).toFixed(1)} ${y(c).toFixed(1)}`),
    ].join(" ");
    chart = (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full"
        role="img"
        aria-label={`Cumulative net sales for ${month.label} against an even pace to the plan.`}
      >
        <defs>
          <linearGradient id="pw-line" x1="0" x2="1">
            <stop offset="0" stopColor="#0E4655" />
            <stop offset="0.5" stopColor="#5B84D6" />
            <stop offset="1" stopColor="#9C7BE6" />
          </linearGradient>
        </defs>
        <Gridlines top={top} y={y} />
        {month.planCents ? (
          <>
            <line
              x1={x(0)}
              y1={y(0)}
              x2={x(days)}
              y2={y(month.planCents)}
              stroke="#8A7D6A"
              strokeWidth={2}
              strokeDasharray="6 6"
            />
            <text
              x={x(days)}
              y={y(month.planCents) - 9}
              textAnchor="end"
              className="fill-pw-ink-2 text-[12px] font-semibold"
            >
              Plan {money(month.planCents)}
            </text>
          </>
        ) : null}
        <path
          d={path}
          fill="none"
          stroke="url(#pw-line)"
          strokeWidth={3.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {cum.length ? <circle cx={x(cum.length)} cy={y(cum.at(-1)!)} r={5} fill="#9C7BE6" /> : null}
        {ticks.map((d, i) => (
          <text
            key={d}
            x={x(d)}
            y={H - 10}
            textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}
            className="fill-pw-ink-3 text-[12px]"
          >
            {month.short} {d}
          </text>
        ))}
      </svg>
    );
  } else {
    const perDay = month.planCents / days;
    const top = niceTop(Math.max(...daily, perDay));
    const y = (c: number) => PAD.t + ih - (c / top) * ih;
    const bw = (iw / days) * 0.62;
    chart = (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full"
        role="img"
        aria-label={`Net sales per day in ${month.label}.`}
      >
        <defs>
          <linearGradient id="pw-bar" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#5B84D6" />
            <stop offset="1" stopColor="#0E4655" />
          </linearGradient>
          <pattern
            id="pw-hatch"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="6" height="6" fill="#FAF6EE" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="#EFE6D6" strokeWidth="3" />
          </pattern>
        </defs>
        <Gridlines top={top} y={y} />
        {Array.from({ length: days }, (_, i) => {
          const v = daily[i];
          const left = x(i + 0.5) - bw / 2;
          // Days still to come: a light hatched placeholder, not a zero.
          if (v === undefined)
            return (
              <rect
                key={i}
                x={left}
                y={y(top * 0.08)}
                width={bw}
                height={PAD.t + ih - y(top * 0.08)}
                rx={3}
                fill="url(#pw-hatch)"
              />
            );
          return (
            <rect
              key={i}
              x={left}
              y={y(v)}
              width={bw}
              height={Math.max(PAD.t + ih - y(v), v ? 1 : 0)}
              rx={3}
              fill="url(#pw-bar)"
            >
              <title>{`${month.short} ${i + 1}: ${money(v)}`}</title>
            </rect>
          );
        })}
        {month.planCents ? (
          <>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y(perDay)}
              y2={y(perDay)}
              stroke="#8A7D6A"
              strokeWidth={2}
              strokeDasharray="6 6"
            />
            <text
              x={W - PAD.r}
              y={y(perDay) - 9}
              textAnchor="end"
              className="fill-pw-ink-2 text-[12px] font-semibold"
            >
              Plan pace {money(perDay)} a day
            </text>
          </>
        ) : null}
        {ticks.map((d, i) => (
          <text
            key={d}
            x={x(d - 0.5)}
            y={H - 10}
            textAnchor={i === ticks.length - 1 ? "end" : "middle"}
            className="fill-pw-ink-3 text-[12px]"
          >
            {month.short} {d}
          </text>
        ))}
      </svg>
    );
  }

  return (
    <Card>
      <div className="mb-3 flex justify-end">
        <Toggle
          label="This month chart"
          value={view}
          onChange={setView}
          options={[
            { value: "pace", label: "Cumulative sales" },
            { value: "daily", label: "Daily sales" },
          ]}
        />
      </div>
      {chart}
      <div className="mt-4 grid grid-cols-2 gap-4 border-t border-pw-line-2 pt-4 sm:grid-cols-4">
        <div>
          <StatLabel>{month.short.toUpperCase()} NET SALES</StatLabel>
          <p className="mt-1.5 text-[17px] font-bold">{money(month.actualCents)}</p>
        </div>
        <div>
          <StatLabel>
            PLAN TO DATE · {month.daysElapsed} OF {month.daysInMonth} DAYS
          </StatLabel>
          <p className="mt-1.5 text-[17px] font-bold">
            {month.planCents ? money(month.planToDateCents) : "–"}
          </p>
        </div>
        <div>
          <StatLabel>OVER (UNDER)</StatLabel>
          <p
            className={cn(
              "mt-1.5 text-[17px] font-bold",
              month.planCents > 0 && diff < 0 && "text-pw-bad",
            )}
          >
            {month.planCents ? overUnder(diff) : "–"}
          </p>
        </div>
        <div>
          <StatLabel>VS PLAN TO DATE</StatLabel>
          <p className="mt-1.5 text-[17px] font-bold">
            {month.planCents ? `${pct(month.actualCents, month.planToDateCents)}%` : "–"}
          </p>
        </div>
      </div>
    </Card>
  );
}

// ── Products ───────────────────────────────────────────────────────────

const total = (rows: ProductSalesRow[]) => rows.reduce((a, r) => a + r.netCents, 0);

function VsPrior({ cur, prev }: { cur: number; prev: number | undefined }) {
  if (!prev) return <span className="text-pw-ink-3">–</span>;
  const p = Math.round(((cur - prev) / prev) * 100);
  return (
    <b className={p >= 0 ? "text-pw-good" : "text-pw-bad"}>
      {p >= 0 ? `+${p}%` : `−${Math.abs(p)}%`}
    </b>
  );
}

export function ProductSales({
  periods,
  weekly,
}: {
  periods: ProductPeriod[];
  weekly: RevenueReport["products"]["weekly"];
}) {
  const [key, setKey] = useState(periods[0]!.key);
  const p = periods.find((x) => x.key === key) ?? periods[0]!;
  const tot = total(p.rows);
  const cat = total(p.rows.filter((r) => r.species === "cat"));
  const dog = tot - cat;
  const max = Math.max(...p.rows.map((r) => r.netCents), 1);
  const prev = new Map((p.prevRows ?? []).map((r) => [r.product, r.netCents]));
  const units = p.rows.reduce((a, r) => a + r.units, 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex justify-end">
        <Toggle
          label="Product sales period"
          value={key}
          onChange={setKey}
          options={periods.map((x) => ({ value: x.key, label: x.label }))}
        />
      </div>

      <Card>
        <p className="text-[13px] font-bold tracking-[0.055em] uppercase">Cat vs dog</p>
        {tot ? (
          <>
            <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-pw-line-2">
              <div style={{ width: `${(cat / tot) * 100}%`, background: "#5B84D6" }} />
              <div style={{ width: `${(dog / tot) * 100}%`, background: "#C9A24B" }} />
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-[3px] bg-[#5B84D6]" />
                Cat <b>{money(cat)}</b> · {pct(cat, tot)}%
              </span>
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-[3px] bg-[#C9A24B]" />
                Dog <b>{money(dog)}</b> · {pct(dog, tot)}%
              </span>
            </div>
          </>
        ) : (
          <Empty>No kit sales in {p.label}.</Empty>
        )}
      </Card>

      {tot ? (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="border-b border-pw-line">
              <tr className="text-[10px] font-bold tracking-[0.12em] text-pw-ink-3">
                <th className="py-2.5 pr-3 pl-[22px] text-left">PRODUCT</th>
                <th className="px-3 py-2.5 text-right">UNITS</th>
                <th className="px-3 py-2.5 text-right">NET SALES</th>
                <th className="px-3 py-2.5 text-right">SHARE</th>
                {p.prevLabel ? (
                  <th className="py-2.5 pr-[22px] pl-3 text-right whitespace-nowrap">
                    VS {p.prevLabel.toUpperCase()}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {p.rows.map((r) => (
                <tr key={r.product} className="border-t border-pw-line-2">
                  <td className="py-3 pr-3 pl-[22px] font-semibold">{r.product}</td>
                  <td className="px-3 py-3 text-right">{r.units.toLocaleString("en-US")}</td>
                  <td className="px-3 py-3 text-right font-bold">{money(r.netCents)}</td>
                  <td className="px-3 py-3 text-right">
                    <span className="inline-flex items-center gap-2.5">
                      {((r.netCents / tot) * 100).toFixed(1)}%
                      <span
                        aria-hidden
                        className="h-1.5 w-16 overflow-hidden rounded-full bg-pw-line-2"
                      >
                        <span
                          className="block h-full rounded-full bg-pw-grad"
                          style={{ width: `${(r.netCents / max) * 100}%` }}
                        />
                      </span>
                    </span>
                  </td>
                  {p.prevLabel ? (
                    <td className="py-3 pr-[22px] pl-3 text-right">
                      <VsPrior cur={r.netCents} prev={prev.get(r.product)} />
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-pw-line font-bold">
              <tr>
                <td className="py-3 pr-3 pl-[22px]">Total</td>
                <td className="px-3 py-3 text-right">{units.toLocaleString("en-US")}</td>
                <td className="px-3 py-3 text-right">{money(tot)}</td>
                <td className="px-3 py-3 text-right">100%</td>
                {p.prevLabel ? (
                  <td className="py-3 pr-[22px] pl-3 text-right">
                    <VsPrior cur={tot} prev={p.prevRows ? total(p.prevRows) : undefined} />
                  </td>
                ) : null}
              </tr>
            </tfoot>
          </table>
        </Card>
      ) : null}

      <WeeklyUnits weekly={weekly} />
    </div>
  );
}

function WeeklyUnits({ weekly }: { weekly: RevenueReport["products"]["weekly"] }) {
  const { weeks } = weekly;
  // The five best sellers keep the chart readable; the table above has every kit.
  const series = weekly.series.slice(0, 5);
  const W2 = 1000;
  const H2 = 300;
  const L = 48;
  const R = 230;
  const T = 16;
  const B = 34;
  const iw = W2 - L - R;
  const ih = H2 - T - B;
  const top = Math.max(4, Math.ceil(Math.max(...series.flatMap((s) => s.units), 0) / 4) * 4);
  const x = (i: number) => L + (i / Math.max(weeks.length - 1, 1)) * iw;
  const y = (v: number) => T + ih - (v / top) * ih;
  // Direct labels at the line ends, nudged apart so they don't overlap and kept inside the chart.
  const GAP = 17;
  const ends = series
    .map((s, i) => ({ s, color: SERIES[i % SERIES.length]!, ey: y(s.units.at(-1) ?? 0), ly: 0 }))
    .sort((a, b) => a.ey - b.ey);
  ends.forEach((e, i) => (e.ly = Math.max(e.ey + 4, i ? ends[i - 1]!.ly + GAP : T + 4)));
  for (let i = ends.length - 1; i >= 0; i--)
    ends[i]!.ly = Math.min(ends[i]!.ly, i === ends.length - 1 ? T + ih + 4 : ends[i + 1]!.ly - GAP);
  return (
    <Card>
      <p className="text-[13px] font-bold tracking-[0.055em] uppercase">Units sold per week</p>
      <p className="mt-1 text-xs text-pw-ink-3">
        The five best-selling kits over the last {weeks.length} whole weeks, Monday to Sunday,
        labelled by the Monday they start.
      </p>
      {series.length ? (
        <svg
          viewBox={`0 0 ${W2} ${H2}`}
          className="mt-3 block h-auto w-full"
          role="img"
          aria-label={`Direct-to-consumer kits sold per week by product, weeks of ${weeks[0]} to ${weeks.at(-1)}.`}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line
                x1={L}
                x2={W2 - R}
                y1={y(top * f)}
                y2={y(top * f)}
                stroke="#EFE6D6"
                strokeWidth={1.5}
              />
              <text
                x={L - 10}
                y={y(top * f) + 4}
                textAnchor="end"
                className="fill-pw-ink-3 text-[13px]"
              >
                {Math.round(top * f)}
              </text>
            </g>
          ))}
          {ends.map(({ s, color, ly }) => (
            <g key={s.product}>
              <path
                d={s.units
                  .map((v, i) => `${i ? "L" : "M"} ${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
                  .join(" ")}
                fill="none"
                stroke={color}
                strokeWidth={3}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <circle cx={x(weeks.length - 1)} cy={y(s.units.at(-1) ?? 0)} r={4.5} fill={color} />
              <text x={W2 - R + 14} y={ly} className="text-[13px] font-semibold" fill={color}>
                {s.product.replace(" Health Kit", "")}
              </text>
            </g>
          ))}
          {weeks.map((w, i) => (
            <text
              key={w}
              x={x(i)}
              y={H2 - 10}
              textAnchor="middle"
              className="fill-pw-ink-3 text-[13px]"
            >
              {w}
            </text>
          ))}
        </svg>
      ) : (
        <Empty>No kit sales in the last {weeks.length} weeks.</Empty>
      )}
    </Card>
  );
}
