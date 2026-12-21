"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import type { Species } from "@petwealth/domain";
import { cn } from "@petwealth/ui";
import { changePetAction } from "./actions";

interface Choice {
  id: string;
  name: string;
  breed: string | null;
}

/**
 * "Wrong pet?" on a registered kit, on the live and v2 kit pages. Only rendered while the customer
 * can still change it. Coming back from Add Pet (`newPetId`) it opens with that pet picked, unsaved.
 */
export function ChangePet({ code, species, petId, choices, newPetId, returnTo }: { code: string; species: Species; petId: string; choices: Choice[]; newPetId?: string; returnTo: string }) {
  const added = newPetId && newPetId !== petId && choices.some((c) => c.id === newPetId) ? newPetId : null;
  const [open, setOpen] = useState(Boolean(added));
  const [picked, setPicked] = useState(added ?? petId);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-2 min-h-11 text-base font-semibold text-ink underline underline-offset-4">
        Wrong pet? Change it
      </button>
    );
  }
  const save = () =>
    start(async () => {
      setError(null);
      const r = await changePetAction(code, picked);
      if (r.ok) setOpen(false);
      else setError(r.error);
    });
  return (
    <fieldset className="mt-4 rounded-3xl border border-zinc-200 bg-white p-5" disabled={pending}>
      <legend className="float-left mb-3 w-full text-xl font-semibold text-ink">Who is this kit for?</legend>
      <div className="clear-left space-y-2">
        {choices.map((c) => (
          <label
            key={c.id}
            className={cn("flex cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3 has-focus-visible:ring-4 has-focus-visible:ring-lilac-100", picked === c.id ? "border-indigo-500 bg-indigo-50/60" : "border-zinc-100")}
          >
            <input type="radio" name={`change-pet-${code}`} className="size-5 shrink-0 accent-indigo-500" checked={picked === c.id} onChange={() => setPicked(c.id)} />
            <span className="min-w-0">
              <span className="block break-words text-lg font-semibold text-ink">{c.name}</span>
              {c.breed ? <span className="text-zinc-500">{c.breed}</span> : null}
            </span>
          </label>
        ))}
      </div>
      <Link href={`/pets/new?species=${species}&returnTo=${encodeURIComponent(returnTo)}` as never} className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-full border border-zinc-200 text-base font-semibold text-ink">
        <Plus className="size-5" aria-hidden /> Add another pet
      </Link>
      {error ? <p role="alert" className="mt-3 text-sm text-red-600">{error}</p> : null}
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" onClick={save} disabled={picked === petId} className="min-h-12 flex-1 rounded-full bg-ink px-5 text-base font-semibold text-white disabled:opacity-50">
          {pending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={() => {
            setPicked(petId);
            setError(null);
            setOpen(false);
          }}
          className="min-h-12 flex-1 rounded-full border border-zinc-200 px-5 text-base font-semibold text-ink"
        >
          Cancel
        </button>
      </div>
    </fieldset>
  );
}
