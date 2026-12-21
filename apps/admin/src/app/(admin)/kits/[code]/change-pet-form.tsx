"use client";

import { useActionState } from "react";
import { Button, Input, Select } from "@petwealth/ui";
import type { ActionResult } from "@/lib/action";
import { changeKitPetAction } from "./actions";

export function ChangePetForm({ kitCode, choices, hasResults }: { kitCode: string; choices: { id: string; name: string; breed: string | null }[]; hasResults: boolean }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(changeKitPetAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="kitCode" value={kitCode} />
      <Select name="petId" aria-label="New pet" required defaultValue="">
        <option value="" disabled>Move to…</option>
        {choices.map((p) => (
          <option key={p.id} value={p.id}>{p.breed ? `${p.name} (${p.breed})` : p.name}</option>
        ))}
      </Select>
      <Input name="note" aria-label="Reason" placeholder="Reason (optional, saved to the audit log)" maxLength={500} />
      {hasResults ? <p className="text-sm text-amber-700">This kit has lab results. They move to the new pet too, so confirm with the customer which tube was which pet.</p> : null}
      <Button type="submit" variant="primary" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Change pet"}
      </Button>
      {state ? (
        <p role="status" className={state.ok ? "text-sm text-emerald-700" : "text-sm text-red-600"}>
          {state.ok ? state.message : state.error}
        </p>
      ) : null}
    </form>
  );
}
