"use client";

import { useState, useTransition } from "react";
import type { PetLog } from "@petwealth/api";
import { PET_LOG_NOTE_MAX, SHOT_EARLIEST_DAY, SHOT_NAME_MAX, nextShotProblem, shotOptionLabel, shotReminderHint, shotTypesFor } from "@petwealth/domain";
import { addPetLogAction } from "@/app/(app)/v2/plan/actions";
import { DocumentField, type ChosenDocument } from "@/components/document-field";

const labelClass = "text-[14px] font-semibold text-[#4A5565]";
const inputClass =
  "mt-1.5 block h-[52px] w-full min-w-0 appearance-none rounded-[20px] border border-[#19242B]/15 bg-white px-4 text-[16px] text-[#19242B] placeholder:text-[#4A5565]/60 focus:border-[#0E4655] focus:outline-none";

/** The log card's "Shot" form: which shot, when, when the next one is due, a note and its paperwork. */
export function ShotForm({ log, petName, onSaved }: { log: PetLog; petName: string; onSaved: () => void }) {
  const [type, setType] = useState("");
  const [name, setName] = useState("");
  const [day, setDay] = useState(log.today);
  const [next, setNext] = useState("");
  const [note, setNote] = useState("");
  const [doc, setDoc] = useState<ChosenDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const problem = next && day ? nextShotProblem(day, next) : null;
  const ready = type && day && !problem && (type !== "other" || name.trim());

  const save = () =>
    start(async () => {
      setError(null);
      try {
        const res = await addPetLogAction(log.petId, {
          kind: "shot",
          shotType: type,
          day,
          note,
          ...(type === "other" ? { shotName: name } : {}),
          ...(next ? { nextDueOn: next } : {}),
          ...(doc ? { document: doc.dataUrl } : {}),
        });
        if (!res.ok) return setError(res.error);
        onSaved();
      } catch {
        setError("We could not save that. Check your connection and try again.");
      }
    });

  return (
    <form
      className="mt-4 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label className="block">
        <span className={labelClass}>Which shot?</span>
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className={`${inputClass} bg-[url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20fill='none'%20stroke='%234A5565'%20stroke-width='2'%20stroke-linecap='round'%20stroke-linejoin='round'%20viewBox='0%200%2024%2024'%3E%3Cpath%20d='m6%209%206%206%206-6'/%3E%3C/svg%3E")] bg-[length:20px] bg-[position:right_16px_center] bg-no-repeat pr-11`}
        >
          <option value="" disabled>
            Pick a shot
          </option>
          {shotTypesFor(log.species).map((t) => (
            <option key={t.id} value={t.id}>
              {shotOptionLabel(t)}
            </option>
          ))}
        </select>
      </label>
      {type === "other" ? (
        <label className="block">
          <span className={labelClass}>Name of the shot</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={SHOT_NAME_MAX} placeholder="As it's written on the paperwork" className={inputClass} />
        </label>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block min-w-0">
          <span className={labelClass}>Date given</span>
          <input type="date" required value={day} min={SHOT_EARLIEST_DAY} max={log.today} onChange={(e) => setDay(e.target.value)} className={inputClass} />
        </label>
        <label className="block min-w-0">
          <span className={labelClass}>Next shot due (optional)</span>
          <input type="date" value={next} min={day} onChange={(e) => setNext(e.target.value)} aria-describedby="next-shot-hint" className={inputClass} />
        </label>
      </div>
      <p id="next-shot-hint" aria-live="polite" className={`!mt-2 text-[13.5px] leading-5 ${problem ? "text-[#B4440F]" : "text-[#4A5565]"}`}>
        {problem ?? (next ? shotReminderHint(next, log.today) : "Add the date from your vet and we'll remind you a month before.")}
      </p>
      <label className="block">
        <span className={labelClass}>Add a note (optional)</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={PET_LOG_NOTE_MAX}
          rows={2}
          placeholder="Clinic, or how it went"
          className="mt-1.5 block w-full resize-none rounded-[20px] border border-[#19242B]/15 bg-white px-4 py-3 text-[15.5px] leading-[22px] placeholder:text-[#4A5565]/60 focus:border-[#0E4655] focus:outline-none"
        />
      </label>
      <DocumentField value={doc} onChange={setDoc} label="Add paperwork (optional)" />
      <button type="submit" disabled={pending || !ready} className="flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#0E4655] px-5 text-[16px] font-semibold text-white disabled:opacity-40">
        {pending ? "Saving" : `Save to ${petName}'s log`}
      </button>
      {error ? (
        <p role="alert" className="text-[14px] text-[#B4440F]">
          {error}
        </p>
      ) : null}
    </form>
  );
}
