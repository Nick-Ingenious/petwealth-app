"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { COSTED_ITEMS, UNIT_COST_COMPONENT_LABEL, componentsForItem, type UnitCostComponent } from "@petwealth/domain";
import { Button, Field, Input, Select } from "@petwealth/ui";
import type { ActionResult } from "@/lib/action";
import { addUnitCostAction, deleteUnitCostAction, updateUnitCostAction } from "./actions";
import { ITEM_LABEL } from "./shared";

function Result({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  return (
    <p role="status" className={state.ok ? "text-[13px] text-pw-ink-2" : "text-[13px] font-semibold text-pw-bad"}>
      {state.ok ? state.message : state.error}
    </p>
  );
}

/**
 * Add a cost that applies from a date on. Earlier orders keep the cost they had.
 *
 * The Cost list only offers what applies to the chosen item. The form submits
 * without React's automatic reset: that reset put the Item list back to its
 * first entry while the Cost list still showed the previous item's costs, so
 * staff could pick a cost the server then refused. The item and cost stay
 * chosen after saving, and only the amount clears.
 */
export function AddCostForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(addUnitCostAction, null);
  const [item, setItem] = useState(COSTED_ITEMS[0]!.item as string);
  const components = componentsForItem(item);
  const [component, setComponent] = useState<UnitCostComponent>(components[0]!);
  const [amount, setAmount] = useState("");
  const errors = state && !state.ok ? state.fieldErrors : undefined;

  const chooseItem = (next: string) => {
    setItem(next);
    const allowed = componentsForItem(next);
    if (!allowed.includes(component)) setComponent(allowed[0]!);
  };

  useEffect(() => {
    if (state?.ok) setAmount("");
  }, [state]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.4fr_0.8fr_0.9fr_auto] lg:items-end"
    >
      <Field label="Item" htmlFor="cost-item" error={errors?.item?.[0]}>
        <Select id="cost-item" name="item" value={item} onChange={(e) => chooseItem(e.target.value)}>
          {COSTED_ITEMS.map((c) => (
            <option key={c.item} value={c.item}>
              {ITEM_LABEL[c.item]}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label="Cost"
        htmlFor="cost-component"
        error={errors?.component?.[0]}
        hint={item === "complete" && component === "lab_processing" ? "What the lab charges for the whole kit, all three tests." : undefined}
      >
        <Select id="cost-component" name="component" value={component} onChange={(e) => setComponent(e.target.value as UnitCostComponent)}>
          {components.map((c) => (
            <option key={c} value={c}>
              {UNIT_COST_COMPONENT_LABEL[c]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Amount ($)" htmlFor="cost-amount" error={errors?.amount?.[0]}>
        <Input id="cost-amount" name="amount" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </Field>
      <Field label="Applies from" htmlFor="cost-from" error={errors?.effectiveFrom?.[0]}>
        <Input id="cost-from" name="effectiveFrom" type="date" defaultValue={today} required />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Add cost"}
      </Button>
      <div className="sm:col-span-2 lg:col-span-5">
        <Result state={state} />
      </div>
    </form>
  );
}

export function DeleteCostButton({ id, label }: { id: string; label: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(deleteUnitCostAction, null);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(`Delete ${label}? Orders it covered will use the cost before it.`)) e.preventDefault();
      }}
      className="inline-flex items-center gap-2"
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className="text-xs font-medium text-pw-ink-3 hover:text-pw-bad hover:underline disabled:opacity-50">
        {pending ? "Deleting…" : "Delete"}
      </button>
      {state && !state.ok ? <span className="text-xs font-semibold text-pw-bad">{state.error}</span> : null}
    </form>
  );
}

/**
 * Edit and Delete for one cost on file. Edit corrects the amount or date in
 * place (every order it covers is recosted); a price change from a date on is
 * a new cost instead, added above.
 */
export function CostActions({ id, cents, effectiveFrom, label }: { id: string; cents: number; effectiveFrom: string; label: string }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(updateUnitCostAction, null);
  const errors = state && !state.ok ? state.fieldErrors : undefined;

  useEffect(() => {
    if (state?.ok) setEditing(false);
  }, [state]);

  if (!editing) {
    return (
      <span className="inline-flex items-center gap-3">
        <button type="button" onClick={() => setEditing(true)} className="text-xs font-medium text-pw-ink-3 hover:text-pw-teal hover:underline">
          Edit
        </button>
        <DeleteCostButton id={id} label={label} />
      </span>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex w-full flex-wrap items-center justify-end gap-2 pt-1"
    >
      <input type="hidden" name="id" value={id} />
      <label className="sr-only" htmlFor={`edit-amount-${id}`}>
        Amount ($)
      </label>
      <Input
        id={`edit-amount-${id}`}
        name="amount"
        inputMode="decimal"
        defaultValue={(cents / 100).toFixed(2)}
        aria-invalid={!!errors?.amount}
        className="h-8 w-24 text-sm tabular-nums"
        required
        autoFocus
      />
      <label className="sr-only" htmlFor={`edit-from-${id}`}>
        Applies from
      </label>
      <Input id={`edit-from-${id}`} name="effectiveFrom" type="date" defaultValue={effectiveFrom} aria-invalid={!!errors?.effectiveFrom} className="h-8 w-40 text-sm" required />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
      <button type="button" onClick={() => setEditing(false)} className="text-xs font-medium text-pw-ink-3 hover:underline">
        Cancel
      </button>
      {state && !state.ok ? <span className="basis-full text-right text-xs font-semibold text-pw-bad">{errors?.amount?.[0] ?? errors?.effectiveFrom?.[0] ?? state.error}</span> : null}
    </form>
  );
}
