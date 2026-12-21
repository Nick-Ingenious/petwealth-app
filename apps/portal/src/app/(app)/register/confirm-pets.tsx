"use client";

import { useEffect, useRef } from "react";
import { Lightbulb } from "lucide-react";
import { PANEL_LABEL, repeatedPets, type Panel } from "@petwealth/domain";

export interface ConfirmKit {
  code: string;
  panel?: Panel;
  petId: string;
  petName: string;
}

/** Last look before registering: which pet each kit is for. A result reported for the wrong pet can mislead a vet. */
export function ConfirmPets({ kits, onConfirm, onBack }: { kits: ConfirmKit[]; onConfirm: () => void; onBack: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const repeated = repeatedPets(kits).map((id) => kits.find((k) => k.petId === id)!.petName);
  const one = kits.length === 1 ? kits[0]! : null;
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onBack();
      }}
      aria-labelledby="confirm-pets-title"
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl bg-white p-6 text-ink shadow-xl backdrop:bg-ink/50"
    >
      <h2 id="confirm-pets-title" className="text-balance break-words text-2xl font-semibold">
        {one ? `Is this kit for ${one.petName}?` : "Is each kit for the right pet?"}
      </h2>
      <p className="mt-2 text-zinc-600">Check the ID on each tube. Results go to the pet you choose here.</p>
      <ul className="mt-5 space-y-2">
        {kits.map((k) => (
          <li key={k.code} className="rounded-2xl border border-zinc-200 px-4 py-3">
            <p className="break-words text-xl font-semibold">{k.petName}</p>
            <p className="text-zinc-500">
              <span className="whitespace-nowrap font-mono">{k.code}</span>
              {k.panel ? ` · ${PANEL_LABEL[k.panel]}` : ""}
            </p>
          </li>
        ))}
      </ul>
      {repeated.length ? (
        <div className="mt-4 flex gap-3 rounded-2xl bg-sun-50 p-4 text-zinc-700">
          <Lightbulb className="mt-0.5 size-5 shrink-0 text-amber-500" aria-hidden />
          <p>{repeated.join(" and ")} {repeated.length === 1 ? "has" : "each have"} more than one kit for the same test. If one is for another pet, go back and change it.</p>
        </div>
      ) : null}
      <button type="button" onClick={onConfirm} className="mt-6 flex min-h-14 w-full items-center justify-center rounded-full bg-ink px-5 text-lg font-semibold text-white">
        {one ? "Yes, register kit" : `Yes, register ${kits.length} kits`}
      </button>
      <button type="button" onClick={onBack} className="mt-3 flex min-h-14 w-full items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-lg font-semibold">
        Go back
      </button>
    </dialog>
  );
}
