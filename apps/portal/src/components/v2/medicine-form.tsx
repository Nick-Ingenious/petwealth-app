"use client";

import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import type { PetLog } from "@petwealth/api";
import { MEDICINE_DOSE_MAX, MEDICINE_EVERY_MAX, MEDICINE_NAME_MAX, MEDICINE_TIMES_MAX, MEDICINE_UNITS, PET_LOG_NOTE_MAX, SHOT_EARLIEST_DAY, clockIn, medicineReminderHint, scheduleProblem, type MedicineUnit } from "@petwealth/domain";
import { addMedicineAction, addPetLogAction, stopMedicineAction, updateMedicineAction } from "@/app/(app)/v2/plan/actions";
import { chip } from "./chip";

type Medicine = PetLog["medicines"][number];

const labelClass = "text-[14px] font-semibold text-[#4A5565]";
const boxClass = "h-[52px] min-w-0 appearance-none rounded-[20px] border border-[#19242B]/15 bg-white px-4 text-[16px] text-[#19242B] placeholder:text-[#4A5565]/60 focus:border-[#0E4655] focus:outline-none";
const inputClass = `mt-1.5 block w-full ${boxClass}`;

/**
 * The log card's "Medicine" form: something given once, or a medicine that repeats. With `medicine`
 * it changes that one's schedule instead, and can stop it.
 */
export function MedicineForm({ log, petName, medicine, onSaved, onCancel }: { log: PetLog; petName: string; medicine?: Medicine; onSaved: (message: string) => void; onCancel?: () => void }) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = clockIn(timeZone, new Date()).day;
  const latest = today < log.today ? today : log.today;
  const was = medicine?.schedule;
  const [repeats, setRepeats] = useState(Boolean(medicine));
  const [name, setName] = useState(medicine?.name ?? "");
  const [dose, setDose] = useState(medicine?.dose ?? "");
  const [day, setDay] = useState(latest);
  const [note, setNote] = useState("");
  const [every, setEvery] = useState(String(was?.every ?? 1));
  const [unit, setUnit] = useState<MedicineUnit>(was?.unit ?? "day");
  const [times, setTimes] = useState(was?.times ?? ["08:00"]);
  const [startsOn, setStartsOn] = useState(was?.startsOn ?? today);
  const [endsOn, setEndsOn] = useState(was?.endsOn ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const schedule = { every: Number(every), unit, times, startsOn, endsOn: endsOn || null, timeZone };
  const problem = repeats ? scheduleProblem(schedule) : null;
  const ready = name.trim() && !problem && (repeats || day);

  const send = (call: () => Promise<{ ok: true } | { ok: false; error: string }>, message: string) =>
    start(async () => {
      setError(null);
      try {
        const res = await call();
        if (!res.ok) return setError(res.error);
        onSaved(message);
      } catch {
        setError("We could not save that. Check your connection and try again.");
      }
    });

  const save = () => {
    if (!repeats) return send(() => addPetLogAction(log.petId, { kind: "medicine", medicineName: name, dose, day, note }), `Saved to ${petName}'s log.`);
    const input = { name, dose, ...schedule };
    return medicine ? send(() => updateMedicineAction(medicine.id, input), `${name.trim()} is updated.`) : send(() => addMedicineAction(log.petId, input), `${name.trim()} is on a schedule.`);
  };

  return (
    <form
      className="mt-4 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block min-w-0">
          <span className={labelClass}>Name of the medicine</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={MEDICINE_NAME_MAX} placeholder="As it's written on the label" className={inputClass} />
        </label>
        <label className="block min-w-0">
          <span className={labelClass}>Dose (optional)</span>
          <input value={dose} onChange={(e) => setDose(e.target.value)} maxLength={MEDICINE_DOSE_MAX} placeholder="As your vet or the label says" className={inputClass} />
        </label>
      </div>
      {medicine ? null : (
        <div role="group" aria-label="How often" className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!repeats} onClick={() => setRepeats(false)} className={chip(!repeats)}>
            Given once
          </button>
          <button type="button" aria-pressed={repeats} onClick={() => setRepeats(true)} className={chip(repeats)}>
            Repeats
          </button>
        </div>
      )}
      {repeats ? (
        <>
          <fieldset>
            <legend className={labelClass}>Every</legend>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <input type="number" inputMode="numeric" min={1} max={MEDICINE_EVERY_MAX} value={every} onChange={(e) => setEvery(e.target.value)} aria-label="How many" className={`w-[76px] ${boxClass}`} />
              {MEDICINE_UNITS.map((u) => (
                <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)} className={chip(unit === u)}>
                  {every === "1" ? u : `${u}s`}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className={labelClass}>{times.length > 1 ? "Times" : "Time"}</legend>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {times.map((t, i) => (
                <span key={i} className="flex items-center">
                  <input type="time" required value={t} onChange={(e) => setTimes(times.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Time ${i + 1}`} className={`w-[140px] ${boxClass}`} />
                  {times.length > 1 ? (
                    <button type="button" aria-label={`Remove time ${i + 1}`} onClick={() => setTimes(times.filter((_, j) => j !== i))} className="flex size-11 items-center justify-center rounded-full text-[#4A5565] hover:bg-[#19242B]/5">
                      <X className="size-5" />
                    </button>
                  ) : null}
                </span>
              ))}
              {times.length < MEDICINE_TIMES_MAX ? (
                <button type="button" onClick={() => setTimes([...times, times.includes("20:00") ? "" : "20:00"])} className={chip(false)}>
                  <Plus className="size-4" /> Add a time
                </button>
              ) : null}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block min-w-0">
              <span className={labelClass}>First day</span>
              <input type="date" required value={startsOn} min={SHOT_EARLIEST_DAY} onChange={(e) => setStartsOn(e.target.value)} className={inputClass} />
            </label>
            <label className="block min-w-0">
              <span className={labelClass}>Last day (optional)</span>
              <input type="date" value={endsOn} min={startsOn} onChange={(e) => setEndsOn(e.target.value)} className={inputClass} />
            </label>
          </div>
          <p aria-live="polite" className={`!mt-2 text-[13.5px] leading-5 ${problem ? "text-[#B4440F]" : "text-[#4A5565]"}`}>
            {problem ?? medicineReminderHint({ every: schedule.every, unit })}
          </p>
        </>
      ) : (
        <>
          <label className="block sm:max-w-[50%]">
            <span className={labelClass}>Date given</span>
            <input type="date" required value={day} min={SHOT_EARLIEST_DAY} max={latest} onChange={(e) => setDay(e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className={labelClass}>Add a note (optional)</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={PET_LOG_NOTE_MAX}
              rows={2}
              placeholder="What it was for, or how it went"
              className="mt-1.5 block w-full resize-none rounded-[20px] border border-[#19242B]/15 bg-white px-4 py-3 text-[15.5px] leading-[22px] placeholder:text-[#4A5565]/60 focus:border-[#0E4655] focus:outline-none"
            />
          </label>
        </>
      )}
      <button type="submit" disabled={pending || !ready} className="flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#0E4655] px-5 text-[16px] font-semibold text-white disabled:opacity-40">
        {pending ? "Saving" : medicine ? "Save changes" : repeats ? "Save schedule" : `Save to ${petName}'s log`}
      </button>
      {medicine ? (
        <div className="!mt-2 flex flex-wrap justify-between gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => window.confirm(`Stop ${medicine.name}? There won't be any more reminders. Doses already on the log stay.`) && send(() => stopMedicineAction(medicine.id), `${medicine.name} is stopped.`)}
            className="min-h-11 rounded-full px-3 text-[15px] font-semibold text-[#B4440F] hover:bg-[#B4440F]/5"
          >
            Stop this medicine
          </button>
          <button type="button" onClick={onCancel} className="min-h-11 rounded-full px-3 text-[15px] font-semibold text-[#0E4655] hover:bg-[#19242B]/5">
            Cancel
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-[14px] text-[#B4440F]">
          {error}
        </p>
      ) : null}
    </form>
  );
}
