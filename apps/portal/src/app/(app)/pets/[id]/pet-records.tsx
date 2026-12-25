"use client";

import { useState, useTransition } from "react";
import { ChevronDown, FileText, Image as ImageIcon, Plus, Trash2 } from "lucide-react";
import type { PetRecord } from "@petwealth/api";
import { PET_RECORDS_MAX, PET_RECORD_KINDS, PET_RECORD_KIND_LABEL, PET_RECORD_TITLE_MAX, type PetRecordKind } from "@petwealth/domain";
import { DocumentField, type ChosenDocument } from "@/components/document-field";
import { LilacButton, fieldClass } from "@/components/fields";
import { addPetRecordAction, deletePetRecordAction } from "./actions";

const added = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

/** The pet's paperwork: certifications, shot records and anything else worth keeping. Private to the owner. */
export function PetRecords({ petId, petName, records }: { petId: string; petName: string; records: PetRecord[] }) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const remove = (r: PetRecord) => {
    const kept = r.onLog ? " The shot stays on the log." : "";
    if (!window.confirm(`Delete ${r.title}?${kept} This cannot be undone.`)) return;
    start(async () => {
      setError(null);
      const res = await deletePetRecordAction(petId, r.id);
      if (!res.ok) setError(res.error);
    });
  };

  return (
    <section className="mt-10 border-t border-zinc-200 pt-8">
      <h2 className="text-2xl font-semibold">Records</h2>
      <p className="mt-1 text-zinc-500">Keep {petName}&apos;s certifications, shot records and other paperwork in one place. Only you can open them.</p>

      {records.length ? (
        <ul className="mt-4 divide-y divide-zinc-200 border-y border-zinc-200">
          {records.map((r) => {
            const Icon = r.mimeType === "application/pdf" ? FileText : ImageIcon;
            const kind = PET_RECORD_KIND_LABEL[r.kind];
            return (
              <li key={r.id} className="flex items-center gap-2">
                <a href={r.url} target="_blank" rel="noreferrer" className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 hover:underline">
                  <Icon className="size-6 shrink-0 text-zinc-500" aria-hidden />
                  <span className="min-w-0">
                    <span className="block break-words font-semibold">{r.title}</span>
                    <span className="block text-sm text-zinc-500">
                      {r.title === kind ? "" : `${kind} · `}Added {added.format(new Date(r.createdAt))}
                    </span>
                  </span>
                </a>
                <button type="button" disabled={pending} aria-label={`Delete ${r.title}`} onClick={() => remove(r)} className="grid size-11 shrink-0 place-items-center rounded-full text-[#BE123C] hover:bg-zinc-100 disabled:opacity-50">
                  <Trash2 className="size-5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      ) : null}

      {adding ? (
        <AddRecord petId={petId} onDone={() => setAdding(false)} />
      ) : records.length < PET_RECORDS_MAX ? (
        <button type="button" onClick={() => setAdding(true)} className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full border border-zinc-300 bg-white text-lg font-semibold hover:border-zinc-400">
          <Plus className="size-5" aria-hidden /> Add a record
        </button>
      ) : (
        <p className="mt-4 text-sm text-zinc-500">You can keep {PET_RECORDS_MAX} records per pet. Delete one you no longer need to add another.</p>
      )}
    </section>
  );
}

function AddRecord({ petId, onDone }: { petId: string; onDone: () => void }) {
  const [kind, setKind] = useState<PetRecordKind>("certification");
  const [title, setTitle] = useState("");
  const [doc, setDoc] = useState<ChosenDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      if (!doc) return;
      setError(null);
      try {
        const res = await addPetRecordAction(petId, { kind, title, document: doc.dataUrl });
        if (!res.ok) return setError(res.error);
        onDone();
      } catch {
        setError("We could not save that. Check your connection and try again.");
      }
    });

  return (
    <form
      className="mt-5 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label className="block">
        <span className="mb-1 block text-sm text-zinc-500">What is it?</span>
        <span className="relative block">
          <select value={kind} onChange={(e) => setKind(e.target.value as PetRecordKind)} className={`${fieldClass} appearance-none pr-12`}>
            {PET_RECORD_KINDS.map((k) => (
              <option key={k} value={k}>
                {PET_RECORD_KIND_LABEL[k]}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-zinc-500" aria-hidden />
        </span>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm text-zinc-500">Name (optional)</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={PET_RECORD_TITLE_MAX} placeholder="Therapy dog certificate" className={fieldClass} />
      </label>
      <DocumentField value={doc} onChange={setDoc} label="Choose a file" />
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
      <LilacButton type="submit" disabled={pending || !doc}>
        {pending ? "Saving…" : "Save record"}
      </LilacButton>
      <button type="button" onClick={onDone} disabled={pending} className="h-11 w-full text-base font-semibold text-zinc-500">
        Cancel
      </button>
    </form>
  );
}
