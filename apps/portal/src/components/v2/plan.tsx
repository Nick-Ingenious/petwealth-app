"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Check, Trash2 } from "lucide-react";
import type { AppV2Plan } from "@petwealth/api";
import { PET_LOG_NOTE_MAX, PET_SYMPTOMS, dayLabel, relativeDay, weekdayLetter } from "@petwealth/domain";
import { addPetLogAction, checkPlanItemAction, deletePetLogAction, setBrushedAction } from "@/app/(app)/v2/plan/actions";

/**
 * The interactive parts of the v2 Plan screen. Each change shows straight away and is saved by a
 * server action, which refreshes the page from the server (so the timeline and stats follow).
 */

export const MINT = "#5FC9C4";

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="mt-3 text-[14px] text-[#FFB27A]">
      {error}
    </p>
  ) : null;
}

function Tick({ on, size = 28 }: { on: boolean; size?: number }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full transition-colors ${on ? "text-[#19242B]" : "border-2 border-white/35"}`}
      style={{ width: size, height: size, background: on ? MINT : undefined }}
    >
      {on ? <Check className="size-4" strokeWidth={3} /> : null}
    </span>
  );
}

// ── Action plan ────────────────────────────────────────────────────────

export function ActionPlan({ petId, petName, items }: { petId: string; petName: string; items: AppV2Plan["items"] }) {
  const [shown, setShown] = useOptimistic(items, (cur, { key, done }: { key: string; done: boolean }) => cur.map((i) => (i.key === key ? { ...i, done } : i)));
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const done = shown.filter((i) => i.done).length;

  const toggle = (key: string, next: boolean) =>
    start(async () => {
      setError(null);
      setShown({ key, done: next });
      const res = await checkPlanItemAction(petId, key, next);
      if (!res.ok) setError(res.error);
    });

  return (
    <section className="rounded-[28px] bg-white/[0.06] p-5 ring-1 ring-white/10 lg:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[19px] font-bold">{petName}&apos;s action plan</h2>
        {shown.length ? (
          <p className="shrink-0 text-[14px] text-white/70">
            {done} of {shown.length} done
          </p>
        ) : null}
      </div>
      {shown.length ? (
        <ul className="mt-2">
          {shown.map((i, n) => (
            <li key={i.key} className={n ? "border-t border-white/[0.08]" : ""}>
              <button type="button" role="checkbox" aria-checked={i.done} onClick={() => toggle(i.key, !i.done)} className="flex min-h-[56px] w-full items-start gap-3.5 py-3.5 text-left">
                <Tick on={i.done} />
                <span className="flex-1 pt-0.5">
                  <span className={`block text-[15.5px] font-semibold leading-[22px] ${i.done ? "text-white/55 line-through" : ""}`}>{i.title}</span>
                  {i.body && !i.done ? <span className="mt-0.5 block text-[14px] leading-[21px] text-white/70">{i.body}</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[15px] leading-[23px] text-white/75">Nothing to act on right now. When a result shows something to look at, the next steps show up here.</p>
      )}
      <ErrorLine error={error} />
    </section>
  );
}

// ── Brushing streak ────────────────────────────────────────────────────

export function BrushCard({ petId, petName, brush, today }: { petId: string; petName: string; brush: AppV2Plan["brush"]; today: string }) {
  const [week, setWeek] = useOptimistic(brush.week, (cur, { day, brushed }: { day: string; brushed: boolean }) => cur.map((d) => (d.day === day ? { ...d, brushed } : d)));
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Today's tap moves the number straight away; other days follow when the server answers.
  const brushedToday = week.some((d) => d.day === today && d.brushed);
  const current = brushedToday === brush.brushedToday ? brush.current : brushedToday ? brush.current + 1 : Math.max(0, brush.current - 1);

  const toggle = (day: string, next: boolean) =>
    start(async () => {
      setError(null);
      setWeek({ day, brushed: next });
      const res = await setBrushedAction(petId, day, next);
      if (!res.ok) setError(res.error);
    });

  return (
    <section className="rounded-[28px] bg-white/[0.06] p-5 ring-1 ring-white/10 lg:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[19px] font-bold">Brushing streak</h2>
        {brush.best > 1 ? <p className="shrink-0 text-[14px] text-white/70">Best: {brush.best} days</p> : null}
      </div>
      <p className="mt-3 text-[40px] font-bold leading-none tracking-[-0.02em]" aria-live="polite">
        {current}
        <span className="ml-2 text-[17px] font-semibold tracking-normal text-white/75">{current === 1 ? "day in a row" : "days in a row"}</span>
      </p>
      <ol className="mt-5 grid grid-cols-7 gap-1" aria-label="The last 7 days">
        {week.map((d) => (
          <li key={d.day} className="flex flex-col items-center gap-1.5">
            <span className={`text-[12px] font-semibold ${d.day === today ? "text-white" : "text-white/60"}`}>{weekdayLetter(d.day)}</span>
            <button
              type="button"
              aria-pressed={d.brushed}
              aria-label={`${dayLabel(d.day)}: ${d.brushed ? "brushed" : "not brushed"}`}
              onClick={() => toggle(d.day, !d.brushed)}
              className={`flex size-10 items-center justify-center rounded-full transition-colors sm:size-11 ${d.brushed ? "text-[#19242B]" : d.day === today ? "border-2 border-dashed border-white/60" : "border-2 border-white/20"}`}
              style={{ background: d.brushed ? MINT : undefined }}
            >
              {d.brushed ? <Check className="size-4" strokeWidth={3} /> : null}
            </button>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={() => toggle(today, !brushedToday)}
        aria-pressed={brushedToday}
        className={`mt-5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-5 text-[16px] font-semibold ${brushedToday ? "bg-white/10 text-white" : "bg-white text-[#0E4655]"}`}
      >
        {brushedToday ? (
          <>
            <Check className="size-4" strokeWidth={3} /> Brushed today
          </>
        ) : (
          `Log today's brush for ${petName}`
        )}
      </button>
      <p className="mt-3 text-center text-[13px] text-white/60">Forgot a day? Tap it above.</p>
      <ErrorLine error={error} />
    </section>
  );
}

// ── Log ────────────────────────────────────────────────────────────────

const chip = (on: boolean) =>
  `flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[14.5px] font-semibold transition-colors ${
    on ? "border-[#0E4655] bg-[#0E4655] text-white" : "border-[#19242B]/15 bg-white text-[#19242B] hover:border-[#19242B]/35"
  }`;

export function LogCard({ petId, petName, logs, today }: { petId: string; petName: string; logs: AppV2Plan["logs"]; today: string }) {
  const [symptom, setSymptom] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const [shown, remove] = useOptimistic(logs, (cur, id: string) => cur.filter((l) => l.id !== id));

  const save = () =>
    start(async () => {
      setError(null);
      setSaved(false);
      const res = await addPetLogAction(petId, symptom ? { kind: "symptom", symptom, note } : { kind: "note", note });
      if (!res.ok) return setError(res.error);
      setSymptom(null);
      setNote("");
      setSaved(true);
    });

  const del = (id: string) =>
    start(async () => {
      remove(id);
      const res = await deletePetLogAction(id);
      if (!res.ok) setError(res.error);
    });

  return (
    <section className="rounded-[28px] bg-white p-5 text-[#19242B] shadow-[0_8px_24px_rgba(25,36,43,0.06)] lg:p-6">
      <h2 className="text-[19px] font-bold">Log for {petName}</h2>
      <p className="mt-1 text-[14.5px] leading-[21px] text-[#4A5565]">Noticed something? Log it so you and your vet can spot patterns.</p>
      <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="What did you notice?">
        {PET_SYMPTOMS.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={symptom === s.id} onClick={() => setSymptom(symptom === s.id ? null : s.id)} className={chip(symptom === s.id)}>
            {symptom === s.id ? <Check className="size-3.5" strokeWidth={3} /> : null}
            {s.label}
          </button>
        ))}
      </div>
      <label className="mt-4 block">
        <span className="text-[14px] font-semibold text-[#4A5565]">{symptom ? "Add a note (optional)" : "Or write a note"}</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={PET_LOG_NOTE_MAX}
          rows={2}
          placeholder={symptom ? "Once, about an hour after dinner" : "Switched to a softer brush"}
          className="mt-1.5 block w-full resize-none rounded-[20px] border border-[#19242B]/15 bg-white px-4 py-3 text-[15.5px] leading-[22px] placeholder:text-[#4A5565]/60 focus:border-[#0E4655] focus:outline-none"
        />
      </label>
      <button
        type="button"
        onClick={save}
        disabled={pending || (!symptom && !note.trim())}
        className="mt-4 flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#0E4655] px-5 text-[16px] font-semibold text-white disabled:opacity-40"
      >
        Save to {petName}&apos;s log
      </button>
      {error ? (
        <p role="alert" className="mt-3 text-[14px] text-[#B4440F]">
          {error}
        </p>
      ) : saved ? (
        <p role="status" className="mt-3 text-[14px] font-semibold text-[#155C36]">
          Saved to {petName}&apos;s log.
        </p>
      ) : null}

      {shown.length ? (
        <ul className="mt-5 border-t border-[#19242B]/[0.07]">
          {shown.map((l) => (
            <li key={l.id} className="flex items-start gap-3 border-b border-[#19242B]/[0.07] py-3 last:border-b-0">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px]">
                  <span className="font-semibold">{l.label}</span>
                  <span className="text-[#4A5565]"> · {relativeDay(l.day, today)}</span>
                </span>
                {l.note ? <span className="mt-0.5 block break-words text-[14px] leading-[21px] text-[#4A5565]">{l.note}</span> : null}
              </span>
              <button
                type="button"
                onClick={() => del(l.id)}
                aria-label={`Remove ${l.label}, ${relativeDay(l.day, today)}`}
                className="flex size-11 shrink-0 items-center justify-center rounded-full text-[#4A5565] hover:bg-[#19242B]/5"
              >
                <Trash2 className="size-[18px]" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
