"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import {
  PANEL_LABEL,
  PANELS,
  SPECIES,
  SPECIES_LABEL,
  formatCents,
  type Panel,
  type Species,
} from "@petwealth/domain";
import { Button, Field, Input, Select } from "@petwealth/ui";
import type { ActionResult } from "@/lib/action";
import { createWholesaleOrderAction, updateWholesaleOrderAction } from "../actions";
import { NEW_ACCOUNT, qtyField } from "../shared";

const toNumber = (v: string) => {
  const n = Number(v.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** A recorded order, to edit it. */
export interface WholesaleOrderValues {
  id: string;
  accountId: string;
  orderDate: string;
  totalCents: number;
  kits: { species: Species; panel: Panel; quantity: number }[];
  note: string | null;
}

export function WholesaleOrderForm({
  accounts,
  today,
  order,
}: {
  accounts: { id: string; name: string }[];
  today: string;
  order?: WholesaleOrderValues;
}) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(
    order ? updateWholesaleOrderAction : createWholesaleOrderAction,
    null,
  );
  const [account, setAccount] = useState(order?.accountId ?? (accounts.length ? "" : NEW_ACCOUNT));
  const [qty, setQty] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (order?.kits ?? []).map((k) => [qtyField(k.species, k.panel), String(k.quantity)]),
    ),
  );
  const [total, setTotal] = useState(order ? (order.totalCents / 100).toFixed(2) : "");
  const [newName, setNewName] = useState("");
  const [date, setDate] = useState(order?.orderDate ?? today);
  const [note, setNote] = useState(order?.note ?? "");
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const kits = Object.values(qty).reduce((sum, v) => sum + Math.floor(toNumber(v)), 0);
  const perKit =
    kits && toNumber(total) ? formatCents(Math.round((toNumber(total) * 100) / kits)) : null;

  return (
    <form
      // `action` covers a submit before the page has hydrated. Once it has, onSubmit dispatches by hand
      // so a failed save doesn't reset the form (React's automatic reset clears the controlled company select).
      action={action}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-6"
    >
      {order ? <input type="hidden" name="id" value={order.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company" htmlFor="ws-account" error={errors?.accountId?.[0]}>
          <Select
            id="ws-account"
            name="accountId"
            value={account}
            onChange={(e) => setAccount(e.target.value)}
            required
          >
            {accounts.length ? (
              <option value="" disabled>
                Choose a company
              </option>
            ) : null}
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
            <option value={NEW_ACCOUNT}>Add a new company…</option>
          </Select>
        </Field>
        {account === NEW_ACCOUNT ? (
          <Field
            label="New company name"
            htmlFor="ws-new-account"
            error={errors?.newAccountName?.[0]}
            hint="Added to the list for next time."
          >
            <Input
              id="ws-new-account"
              name="newAccountName"
              placeholder="e.g. Chewy"
              maxLength={120}
              required
              autoFocus={accounts.length > 0}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </Field>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Order date"
          htmlFor="ws-date"
          error={errors?.orderDate?.[0]}
          hint="Revenue counts in this date's month."
        >
          <Input
            id="ws-date"
            name="orderDate"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            max={today}
            required
          />
        </Field>
        <Field
          label="Order total ($)"
          htmlFor="ws-total"
          error={errors?.total?.[0]}
          hint="What the company is paying for the whole order."
        >
          <Input
            id="ws-total"
            name="total"
            inputMode="decimal"
            placeholder="0.00"
            value={total}
            onChange={(e) => setTotal(e.target.value)}
            required
          />
        </Field>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-ink">Kits</legend>
        <p className="mt-0.5 text-sm text-ink-subtle">
          How many of each. Leave a box empty for none.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm">
            <thead>
              <tr className="text-left text-ink-muted">
                <th className="pb-2 font-medium">
                  <span className="sr-only">Species</span>
                </th>
                {PANELS.map((p) => (
                  <th key={p} className="pb-2 pl-3 font-medium">
                    {PANEL_LABEL[p]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SPECIES.map((sp) => (
                <tr key={sp}>
                  <th scope="row" className="py-1.5 pr-3 text-left font-medium text-ink">
                    {SPECIES_LABEL[sp].adjective}
                  </th>
                  {PANELS.map((p) => {
                    const name = qtyField(sp, p);
                    return (
                      <td key={p} className="py-1.5 pl-3">
                        <Input
                          name={name}
                          aria-label={`${SPECIES_LABEL[sp].adjective} ${PANEL_LABEL[p]} kits`}
                          inputMode="numeric"
                          pattern="[0-9,]*"
                          placeholder="0"
                          value={qty[name] ?? ""}
                          onChange={(e) => setQty((q) => ({ ...q, [name]: e.target.value }))}
                          className="tabular-nums"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-sm text-ink-muted tabular-nums" aria-live="polite">
          {kits
            ? `${kits.toLocaleString()} ${kits === 1 ? "kit" : "kits"}${perKit ? ` · ${perKit} per kit` : ""}`
            : "No kits yet"}
        </p>
        {errors?.items?.[0] ? (
          <p className="mt-1 text-sm text-red-600" role="alert">
            {errors.items[0]}
          </p>
        ) : null}
      </fieldset>

      <Field
        label="Note (optional)"
        htmlFor="ws-note"
        error={errors?.note?.[0]}
        hint="A PO number or anything worth keeping with the order."
      >
        <textarea
          id="ws-note"
          name="note"
          rows={2}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink shadow-xs placeholder:text-ink-subtle focus:border-brand-400 focus:ring-3 focus:ring-brand-100 focus:outline-none"
        />
      </Field>

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : order ? "Save changes" : "Record order"}
        </Button>
        {order ? (
          <Link
            href={`/wholesale/${order.id}` as never}
            className="text-sm font-medium text-ink-muted hover:text-ink hover:underline"
          >
            Cancel
          </Link>
        ) : null}
        {state && !state.ok ? (
          <p role="alert" className="text-sm font-semibold text-red-600">
            {state.error}
          </p>
        ) : null}
      </div>
    </form>
  );
}
