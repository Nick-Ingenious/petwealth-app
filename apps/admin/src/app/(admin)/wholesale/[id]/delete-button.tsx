"use client";

import { useActionState } from "react";
import type { ActionResult } from "@/lib/action";
import { deleteWholesaleOrderAction } from "../actions";

/** For an order entered by mistake. The activity log keeps a record of it. */
export function DeleteWholesaleOrderButton({ id, label }: { id: string; label: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(deleteWholesaleOrderAction, null);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(`Delete ${label}? Its revenue and kits come off the Dashboard and Reports.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className="text-sm font-medium text-ink-muted hover:text-red-600 hover:underline disabled:opacity-50">
        {pending ? "Deleting…" : "Delete this order"}
      </button>
      {state && !state.ok ? <p className="mt-1 text-sm font-semibold text-red-600">{state.error}</p> : null}
    </form>
  );
}
