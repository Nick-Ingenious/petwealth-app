"use client";

import { useActionState, useState } from "react";
import { SALES_CHANNELS, SALES_CHANNEL_INFO, type SalesChannel } from "@petwealth/domain";
import { cn } from "@petwealth/ui";
import type { ActionResult } from "@/lib/action";
import { savePlanMonthAction, setAccountChannelAction } from "./actions";

const asDollars = (cents: number) => (cents ? String(cents / 100) : "");
const toCents = (v: string) => Math.round(Number(v.replace(/[$,\s]/g, "") || 0) * 100);
const dollars = (cents: number) =>
  `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/** One month of targets. Inputs belong to the row's form through the `form` attribute, so the grid can stay a table. */
export function PlanMonthRow({
  month,
  label,
  cents,
  canEdit,
}: {
  month: string;
  label: string;
  cents: Record<SalesChannel, number>;
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(
    savePlanMonthAction,
    null,
  );
  const [values, setValues] = useState(
    () =>
      Object.fromEntries(SALES_CHANNELS.map((c) => [c, asDollars(cents[c])])) as Record<
        SalesChannel,
        string
      >,
  );
  const formId = `plan-${month}`;
  const total = SALES_CHANNELS.reduce((a, c) => a + toCents(values[c]), 0);
  const dirty = SALES_CHANNELS.some((c) => toCents(values[c]) !== cents[c]);
  return (
    <tr className="border-t border-pw-line-2">
      <th scope="row" className="py-2 pr-3 pl-[22px] text-left font-semibold whitespace-nowrap">
        {label}
      </th>
      {SALES_CHANNELS.map((c) => (
        <td key={c} className="px-1.5 py-2">
          {canEdit ? (
            <label className="relative block">
              <span className="sr-only">
                {label} {SALES_CHANNEL_INFO[c].label} target
              </span>
              <span
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-pw-ink-3"
              >
                $
              </span>
              <input
                form={formId}
                name={c}
                inputMode="decimal"
                placeholder="0"
                value={values[c]}
                onChange={(e) => setValues((v) => ({ ...v, [c]: e.target.value }))}
                className="h-9 w-full min-w-[92px] rounded-lg border border-pw-line bg-white pr-2 pl-5 text-right text-sm tabular-nums focus:border-pw-teal focus:outline-none"
              />
            </label>
          ) : (
            <span className="block text-right">{cents[c] ? dollars(cents[c]) : "–"}</span>
          )}
        </td>
      ))}
      <td className="px-3 py-2 text-right font-bold whitespace-nowrap">
        {total ? dollars(total) : "–"}
      </td>
      {canEdit ? (
        <td className="py-2 pr-[22px] pl-2">
          <form id={formId} action={action} className="flex items-center gap-2">
            <input type="hidden" name="month" value={month} />
            <button
              type="submit"
              disabled={pending || !dirty}
              className="h-9 rounded-full bg-pw-slate px-4 text-[13px] font-semibold text-white hover:bg-pw-teal disabled:cursor-not-allowed disabled:opacity-40"
            >
              {pending ? "Saving…" : "Save"}
            </button>
            {state ? (
              <span
                role="status"
                className={cn(
                  "text-xs whitespace-nowrap",
                  state.ok ? "text-pw-ink-2" : "font-semibold text-pw-bad",
                )}
              >
                {state.ok ? state.message : state.error}
              </span>
            ) : null}
          </form>
        </td>
      ) : null}
    </tr>
  );
}

export function AccountChannelSelect({
  id,
  name,
  channel,
  canEdit,
}: {
  id: string;
  name: string;
  channel: SalesChannel;
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(
    setAccountChannelAction,
    null,
  );
  if (!canEdit) return <span>{SALES_CHANNEL_INFO[channel].label}</span>;
  return (
    <form action={action} className="flex items-center gap-2.5">
      <input type="hidden" name="id" value={id} />
      <label className="sr-only" htmlFor={`ch-${id}`}>
        Channel for {name}
      </label>
      <select
        id={`ch-${id}`}
        name="channel"
        defaultValue={channel}
        disabled={pending}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="h-9 rounded-lg border border-pw-line bg-white px-2.5 text-sm"
      >
        {SALES_CHANNELS.filter((c) => SALES_CHANNEL_INFO[c].segment === "wholesale").map((c) => (
          <option key={c} value={c}>
            {SALES_CHANNEL_INFO[c].label}
          </option>
        ))}
      </select>
      {state ? (
        <span className={cn("text-xs", state.ok ? "text-pw-ink-2" : "font-semibold text-pw-bad")}>
          {state.ok ? state.message : state.error}
        </span>
      ) : null}
    </form>
  );
}
