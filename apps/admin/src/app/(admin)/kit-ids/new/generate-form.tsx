"use client";

import { useActionState, useState } from "react";
import { KIT_BATCH_MAX, PANEL_LABEL, PANELS, SPECIES, SPECIES_LABEL, kitDisplayName, type Panel, type Species } from "@petwealth/domain";
import { Button, Field, Input, Select } from "@petwealth/ui";
import type { ActionResult } from "@/lib/action";
import { generateKitBatchAction } from "./actions";

type NextCodes = Record<`${Species}:${Panel}`, string>;

/** `CFEC-500-010` + 4 → `CFEC-500-013` (the last code, assuming none are skipped). */
function lastOf(first: string, quantity: number): string {
  const serial = Number(first.slice(5).replace("-", "")) + quantity - 1;
  const six = String(serial).padStart(6, "0");
  return `${first.slice(0, 4)}-${six.slice(0, 3)}-${six.slice(3)}`;
}

export function GenerateForm({ next }: { next: NextCodes }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(generateKitBatchAction, null);
  const [species, setSpecies] = useState<Species | "">("");
  const [panel, setPanel] = useState<Panel | "">("");
  const [quantity, setQuantity] = useState("");
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k]?.[0] : undefined);

  const qty = Number(quantity);
  const validQty = Number.isInteger(qty) && qty >= 1 && qty <= KIT_BATCH_MAX;
  const first = species && panel ? next[`${species}:${panel}`] : null;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Species" htmlFor="species" error={err("species")}>
          <Select id="species" name="species" required value={species} onChange={(e) => setSpecies(e.target.value as Species)}>
            <option value="" disabled>Choose…</option>
            {SPECIES.map((s) => <option key={s} value={s}>{SPECIES_LABEL[s].adjective} ({SPECIES_LABEL[s].noun.toLowerCase()})</option>)}
          </Select>
        </Field>
        <Field label="Test" htmlFor="panel" error={err("panel")}>
          <Select id="panel" name="panel" required value={panel} onChange={(e) => setPanel(e.target.value as Panel)}>
            <option value="" disabled>Choose…</option>
            {PANELS.map((p) => <option key={p} value={p}>{PANEL_LABEL[p]}</option>)}
          </Select>
        </Field>
        <Field label="How many kits" htmlFor="quantity" error={err("quantity")} hint={`Up to ${KIT_BATCH_MAX.toLocaleString("en-US")} per batch.`}>
          <Input id="quantity" name="quantity" type="number" inputMode="numeric" min={1} max={KIT_BATCH_MAX} step={1} required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </Field>
        <Field label="Lot number (optional)" htmlFor="lotNumber" error={err("lotNumber")}>
          <Input id="lotNumber" name="lotNumber" maxLength={40} autoComplete="off" />
        </Field>
        <Field label="Manufacturing date (optional)" htmlFor="mfgDate" error={err("mfgDate")} hint="Expiry on the files is one year later.">
          <Input id="mfgDate" name="mfgDate" type="date" max={today} />
        </Field>
        <Field label="Notes (optional)" htmlFor="notes" error={err("notes")}>
          <Input id="notes" name="notes" maxLength={500} placeholder="e.g. PO number or manufacturer" />
        </Field>
      </div>

      <div className="rounded-xl border border-line bg-canvas px-4 py-3 text-sm" aria-live="polite">
        {species && panel && first && validQty ? (
          <p>
            Creates <strong className="tabular-nums">{qty.toLocaleString("en-US")}</strong> {kitDisplayName(species, panel)} IDs,{" "}
            <span className="font-mono">{first}</span>
            {qty > 1 ? <> to <span className="font-mono">{lastOf(first, qty)}</span></> : null}.
          </p>
        ) : (
          <p className="text-ink-muted">Choose a species, test and quantity to see the IDs this batch will use.</p>
        )}
      </div>

      {state && !state.ok ? <p role="alert" className="text-sm text-red-600">{state.error}</p> : null}
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? "Generating…" : "Generate kit IDs"}
      </Button>
    </form>
  );
}
