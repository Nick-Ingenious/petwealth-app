"use client";

import { useActionState } from "react";
import { KIT_CLOSE_REASON_META, KIT_CLOSE_REASONS } from "@petwealth/domain";
import { Button, Field, Input, Select } from "@petwealth/ui";
import type { ActionResult } from "@/lib/action";
import { closeOutKitAction } from "./actions";

/**
 * Staff "Close out kit": a final state for a kit that can't be completed
 * (damaged or lost in transit, or no valid result). Not the same as Completed,
 * and the kit leaves the open pipeline. Optionally links the replacement kit.
 */
export function CloseOutForm({ kitCode }: { kitCode: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(
    closeOutKitAction,
    null,
  );
  const fieldError = (name: string) =>
    state && !state.ok ? state.fieldErrors?.[name]?.[0] : undefined;
  const confirmClose = (e: React.FormEvent<HTMLFormElement>) => {
    if (
      !confirm(
        `Close out ${kitCode}? It won't be completed and leaves the open pipeline. This can't be undone.`,
      )
    )
      e.preventDefault();
  };
  return (
    <form action={action} onSubmit={confirmClose} className="space-y-3">
      <input type="hidden" name="kitCode" value={kitCode} />
      <Field label="Reason" htmlFor="close-reason" error={fieldError("reason")}>
        <Select id="close-reason" name="reason" required defaultValue="">
          <option value="" disabled>
            Choose a reason…
          </option>
          {KIT_CLOSE_REASONS.map((r) => (
            <option key={r} value={r}>
              {KIT_CLOSE_REASON_META[r].label}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label="Replacement kit ID"
        htmlFor="close-replacement"
        hint="Optional. The kit sent to the customer instead, even one from stock that isn't in the system yet."
        error={fieldError("replacementKitCode")}
      >
        <Input
          id="close-replacement"
          name="replacementKitCode"
          placeholder="e.g. FFEC-001-725"
          autoComplete="off"
          className="font-mono uppercase"
        />
      </Field>
      <Field
        label="Note"
        htmlFor="close-note"
        hint="Optional, saved to the timeline."
        error={fieldError("note")}
      >
        <Input id="close-note" name="note" maxLength={500} />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending} className="w-full">
        {pending ? "Closing out…" : "Close out kit"}
      </Button>
      {state ? (
        <p role="status" className={state.ok ? "text-sm text-emerald-700" : "text-sm text-red-600"}>
          {state.ok ? state.message : state.error}
        </p>
      ) : null}
    </form>
  );
}
