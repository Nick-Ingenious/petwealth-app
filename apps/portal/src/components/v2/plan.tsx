"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, Camera, Check, FileText, Loader2, Trash2, X } from "lucide-react";
import type { AppV2Plan, PetLog } from "@petwealth/api";
import { BRUSH_LABEL, PET_LOG_NOTE_MAX, PET_SYMPTOMS, logEntryType, logFilters, nextShotLine, petPhotoSchema, relativeDay } from "@petwealth/domain";
import { addPetLogAction, giveDoseAction, checkPlanItemAction, deletePetLogAction } from "@/app/(app)/v2/plan/actions";
import { resizePhoto } from "@/lib/resize-photo";
import { chip } from "./chip";
import { MedicineForm } from "./medicine-form";
import { ShotForm } from "./shot-form";

/**
 * The interactive parts of the v2 Plan screen (the log card is on Home too). Each change shows
 * straight away and is saved by a server action, which refreshes the page from the server (so the
 * timeline and stats follow).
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

// ── Log ────────────────────────────────────────────────────────────────

/** The pet's full log, behind "See all" on the log card. */
const logHref = (petId: string) => `/v2/plan/log?pet=${petId}` as never;

/**
 * "Log for Kaia", the same card on Plan and Home: "Brushed teeth" and the symptoms
 * open a note, a photo and a save button, and "Shot" and "Medicine" their own forms. Brushing goes on the log once a day. A medicine
 * that's due shows here too, to mark as given. Plan lists the newest few entries (`full`) and Home the latest
 * one; both link to the full log, so a long log never pushes the rest of the screen down.
 * The full log uses it too, with `onAdded`, just to add entries.
 */
export function LogCard({ log, petName, full = false, onAdded }: { log: PetLog; petName: string; full?: boolean; onAdded?: () => void }) {
  // On the full log page the entries have their own card below, so this one only adds to them.
  const addOnly = Boolean(onAdded);
  const { petId, today } = log;
  const brushed = log.brush.brushedToday;
  const [entries, remove] = useOptimistic(log.entries, (cur, id: string) => cur.filter((l) => l.id !== id));
  // What the note and photo below are for: "brush" or a symptom.
  const [picked, setPicked] = useState<string | null>(null);
  const [form, setForm] = useState<"shot" | "medicine" | null>(null);
  const [more, setMore] = useState(full);
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const symptoms = more ? PET_SYMPTOMS : PET_SYMPTOMS.slice(0, 3);
  const latest = entries[0];
  // Deleting here takes the entry off the total straight away too.
  const total = log.count - (log.entries.length - entries.length);
  const shown = entries.length;

  const added = (message = `Saved to ${petName}'s log.`) => {
    setSaved(message);
    onAdded?.();
  };

  const pick = (id: string) => {
    setError(null);
    setSaved(null);
    setForm(null);
    setPicked(picked === id ? null : id);
  };
  const brush = () => {
    if (!brushed) return pick("brush");
    setError(null);
    setForm(null);
    setPicked(null);
    setSaved(`Today's brushing is already in ${petName}'s log.`);
  };

  const save = () =>
    start(async () => {
      if (!picked) return;
      setError(null);
      setSaved(null);
      const res = await addPetLogAction(petId, { ...(picked === "brush" ? { kind: "brush" } : { kind: "symptom", symptom: picked }), note, ...(photo ? { photo } : {}) });
      if (!res.ok) return setError(res.error);
      setPicked(null);
      setNote("");
      setPhoto(null);
      added();
    });

  const del = (id: string) =>
    start(async () => {
      remove(id);
      const res = await deletePetLogAction(id);
      if (!res.ok) setError(res.error);
    });

  return (
    <section className="rounded-[28px] bg-white p-5 text-[#19242B] shadow-[0_8px_24px_rgba(25,36,43,0.06)] lg:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[19px] font-bold">{addOnly ? "Add to the log" : `Log for ${petName}`}</h2>
        {!full && !addOnly && (log.count || log.medicines.length) ? (
          <Link href={logHref(petId)} className="shrink-0 text-[14.5px] font-semibold text-[#0E4655] underline-offset-4 hover:underline">
            See all
          </Link>
        ) : null}
      </div>
      <p className="mt-1 text-[14.5px] leading-[21px] text-[#4A5565]">Noticed something? Log it so you and your vet can spot patterns.</p>

      <DueMedicines log={log} onGiven={added} />

      <div className="mt-4 flex flex-wrap gap-2" aria-live="polite">
        <button type="button" aria-pressed={brushed || picked === "brush"} onClick={brush} className={chip(brushed || picked === "brush")}>
          {brushed || picked === "brush" ? <Check className="size-3.5" strokeWidth={3} /> : null}
          {brushed ? `Brushed today · Day ${log.brush.current}` : BRUSH_LABEL}
        </button>
        {(["shot", "medicine"] as const).map((f) => (
          <button key={f} type="button" aria-pressed={form === f} onClick={() => (setSaved(null), setPicked(null), setForm(form === f ? null : f))} className={chip(form === f)}>
            {form === f ? <Check className="size-3.5" strokeWidth={3} /> : null}
            {f === "shot" ? "Shot" : "Medicine"}
          </button>
        ))}
        {symptoms.map((s) => (
          <button key={s.id} type="button" aria-pressed={picked === s.id} onClick={() => pick(s.id)} className={chip(picked === s.id)}>
            {picked === s.id ? <Check className="size-3.5" strokeWidth={3} /> : null}
            {s.label}
          </button>
        ))}
        {more ? null : (
          <button type="button" onClick={() => setMore(true)} className={chip(false)}>
            More
          </button>
        )}
      </div>

      {form === "shot" ? <ShotForm log={log} petName={petName} onSaved={() => (setForm(null), added())} /> : null}
      {form === "medicine" ? <MedicineForm log={log} petName={petName} onSaved={(message) => (setForm(null), added(message))} /> : null}
      {picked ? (
        <>
          <label className="mt-4 block">
            <span className="text-[14px] font-semibold text-[#4A5565]">Add a note (optional)</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={PET_LOG_NOTE_MAX}
              rows={2}
              placeholder={picked === "brush" ? "Tried the chicken toothpaste" : "Once, about an hour after dinner"}
              className="mt-1.5 block w-full resize-none rounded-[20px] border border-[#19242B]/15 bg-white px-4 py-3 text-[15.5px] leading-[22px] placeholder:text-[#4A5565]/60 focus:border-[#0E4655] focus:outline-none"
            />
          </label>
          <PhotoField photo={photo} onChange={setPhoto} />
          <button
            type="button"
            onClick={save}
            disabled={pending}
            className="mt-4 flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#0E4655] px-5 text-[16px] font-semibold text-white disabled:opacity-40"
          >
            Save to {petName}&apos;s log
          </button>
        </>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-[14px] text-[#B4440F]">
          {error}
        </p>
      ) : saved ? (
        <p role="status" className="mt-3 text-[14px] font-semibold text-[#155C36]">
          {saved}
        </p>
      ) : null}

      {!addOnly && log.medicines.length ? (
        <Link href={logHref(petId)} className="mt-4 flex min-h-11 items-center gap-2 border-t border-[#19242B]/[0.07] pt-3 text-[14.5px] font-semibold text-[#0E4655] underline-offset-4 hover:underline">
          {log.medicines.length === 1 ? "1 medicine" : `${log.medicines.length} medicines`} on a schedule <ArrowRight className="size-4" />
        </Link>
      ) : null}
      {full && entries.length ? (
        <ul className="mt-5 border-t border-[#19242B]/[0.07]">
          {entries.map((l) => (
            <EntryRow key={l.id} entry={l} when={relativeDay(l.day, today)} today={today} onRemove={() => del(l.id)} />
          ))}
        </ul>
      ) : null}
      {full && shown < total ? (
        <Link
          href={logHref(petId)}
          className="mt-1 flex min-h-11 items-center gap-2 border-t border-[#19242B]/[0.07] pt-3 text-[14.5px] font-semibold text-[#0E4655] underline-offset-4 hover:underline"
        >
          See all {total} entries <ArrowRight className="size-4" />
        </Link>
      ) : null}
      {!full && !addOnly && latest ? (
        <Link href={logHref(petId)} className="mt-4 flex items-center gap-3 border-t border-[#19242B]/[0.07] pt-4 text-[14.5px]">
          <span className="min-w-0 flex-1">
            <span className="text-[#4A5565]">Latest: </span>
            <span className="font-semibold">{latest.label}</span>
            <span className="text-[#4A5565]"> · {relativeDay(latest.day, today)}</span>
          </span>
          <span className="shrink-0 text-[13.5px] text-[#4A5565]">{total} logged</span>
          <ArrowRight className="size-4 shrink-0 text-[#4A5565]" />
        </Link>
      ) : null}
    </section>
  );
}

/** "Mark as given" for one dose, which puts it on the log. */
function GivenButton({ medicine: m, onGiven, onError }: { medicine: PetLog["medicines"][number]; onGiven: (message: string) => void; onError: (error: string | null) => void }) {
  const [pending, start] = useTransition();
  if (!m.mark) return null;
  const mark = m.mark;
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`Mark ${m.name} as given`}
      onClick={() =>
        start(async () => {
          onError(null);
          const res = await giveDoseAction(m.id, mark);
          if (res.ok) onGiven(`${m.name} is marked as given.`);
          else onError(res.error);
        })
      }
      className={`shrink-0 disabled:opacity-40 ${chip(Boolean(m.due))}`}
    >
      {pending ? "Saving" : "Mark as given"}
    </button>
  );
}

/** Doses whose time has come. */
function DueMedicines({ log, onGiven }: { log: PetLog; onGiven: (message: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const due = log.medicines.filter((m) => m.due);
  if (!due.length && !error) return null;
  return (
    <div className="mt-4 rounded-[20px] bg-[#E9DFFF] px-4 py-1">
      <ul>
        {due.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-[#19242B]/[0.07] py-3 last:border-b-0">
            <span className="min-w-0">
              <span className="block break-words text-[15px] font-semibold">{m.name}</span>
              <span className="mt-0.5 block break-words text-[14px] leading-[21px] text-[#4A5565]">
                {m.dose ? `${m.dose}, due` : "Due"} {m.due}
              </span>
            </span>
            <GivenButton medicine={m} onGiven={onGiven} onError={setError} />
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="py-3 text-[14px] text-[#B4440F]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The pet's medicines on a schedule, on the full log: what's next, and a way to change or stop each. */
function MedicineSchedules({ log }: { log: PetLog & { petName: string } }) {
  const [open, setOpen] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const done = (message: string) => {
    setOpen(null);
    setSaved(message);
  };
  if (!log.medicines.length && !saved) return null;
  return (
    <section className="rounded-[28px] bg-white p-5 text-[#19242B] shadow-[0_8px_24px_rgba(25,36,43,0.06)] lg:p-6">
      <h2 className="text-[19px] font-bold">Medicine schedules</h2>
      <ul className="mt-2">
        {log.medicines.map((m) => (
          <li key={m.id} className="border-b border-[#19242B]/[0.07] py-3 last:border-b-0">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <span className="min-w-0">
                <span className="block break-words text-[15px]">
                  <span className="font-semibold">{m.name}</span>
                  {m.dose ? <span className="text-[#4A5565]"> · {m.dose}</span> : null}
                </span>
                <span className="mt-0.5 block text-[14px] leading-[21px] text-[#4A5565]">{m.line}</span>
                {m.next ? <span className="block text-[14px] font-semibold leading-[21px] text-[#0E4655]">Next {m.next}</span> : null}
              </span>
              <span className="flex items-center gap-2">
                {m.due ? null : <GivenButton medicine={m} onGiven={done} onError={setError} />}
                <button type="button" aria-expanded={open === m.id} aria-label={`Change ${m.name}`} onClick={() => (setSaved(null), setOpen(open === m.id ? null : m.id))} className={chip(false)}>
                  Change
                </button>
              </span>
            </div>
            {open === m.id ? <MedicineForm log={log} petName={log.petName} medicine={m} onSaved={done} onCancel={() => setOpen(null)} /> : null}
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="mt-2 text-[14px] text-[#B4440F]">
          {error}
        </p>
      ) : saved ? (
        <p role="status" className="mt-2 text-[14px] font-semibold text-[#155C36]">
          {saved}
        </p>
      ) : null}
    </section>
  );
}

/** Big enough for a vet to make out the detail, small enough to upload in a moment. */
const PHOTO_SIDE = 1200;

/** Take or choose one photo for the entry. It's held here and saved with the entry. */
function PhotoField({ photo, onChange }: { photo: string | null; onChange: (dataUrl: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setFailed(false);
    setWorking(true);
    try {
      let dataUrl = await resizePhoto(file, PHOTO_SIDE, 0.75);
      // A very detailed picture can still be over the limit: go smaller rather than fail.
      if (!petPhotoSchema.safeParse(dataUrl).success) dataUrl = await resizePhoto(file, PHOTO_SIDE / 2, 0.7);
      onChange(dataUrl);
    } catch {
      setFailed(true);
    } finally {
      setWorking(false);
    }
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          e.target.value = ""; // so the same photo can be picked again
        }}
      />
      {photo ? (
        <div className="mt-3 flex items-center gap-3 rounded-[20px] border border-[#19242B]/15 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Your photo" className="size-14 rounded-[14px] object-cover" />
          <span className="flex-1 text-[14.5px] font-semibold">Photo added</span>
          <button type="button" aria-label="Remove photo" onClick={() => onChange(null)} className="flex size-11 items-center justify-center rounded-full text-[#4A5565] hover:bg-[#19242B]/5">
            <X className="size-5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={working}
          onClick={() => input.current?.click()}
          className="mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[20px] border border-dashed border-[#19242B]/30 text-[14.5px] font-semibold hover:border-[#19242B]/50"
        >
          {working ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
          {working ? "Adding photo" : "Add a photo (optional)"}
        </button>
      )}
      {failed ? (
        <p role="alert" className="mt-2 text-[14px] text-[#B4440F]">
          We could not add that photo. Try another one.
        </p>
      ) : null}
    </>
  );
}

function EntryRow({ entry: l, when, today, onRemove }: { entry: PetLog["entries"][number]; when: string; today: string; onRemove: () => void }) {
  const next = l.shot ? nextShotLine(l.shot.nextDueOn, today, l.shot.replaced) : null;
  // A shot takes its reminder and paperwork with it, so it's worth a second tap.
  const ask = `Remove ${l.label}?${l.document ? " Its paperwork is deleted too." : ""} This cannot be undone.`;
  return (
    <li className="flex items-start gap-3 border-b border-[#19242B]/[0.07] py-3 last:border-b-0">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px]">
          <span className="font-semibold">{l.label}</span>
          {when ? <span className="text-[#4A5565]"> · {when}</span> : null}
        </span>
        {next ? <span className="mt-0.5 block text-[14px] font-semibold leading-[21px] text-[#0E4655]">{next}</span> : null}
        {l.medicine?.dose ? <span className="mt-0.5 block break-words text-[14px] leading-[21px] text-[#4A5565]">{l.medicine.dose}</span> : null}
        {l.note ? <span className="mt-0.5 block break-words text-[14px] leading-[21px] text-[#4A5565]">{l.note}</span> : null}
        {l.photoUrl ? (
          <a href={l.photoUrl} target="_blank" rel="noreferrer" aria-label={`Open the photo for ${l.label}`} className="mt-2 block size-[72px] overflow-hidden rounded-[14px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={l.photoUrl} alt="" className="size-full object-cover" />
          </a>
        ) : null}
        {l.document ? (
          <a href={l.document.url} target="_blank" rel="noreferrer" aria-label={`Open the paperwork for ${l.label}`} className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-semibold text-[#0E4655] underline-offset-4 hover:underline">
            <FileText className="size-4" aria-hidden /> Open paperwork
          </a>
        ) : null}
      </span>
      <button
        type="button"
        onClick={() => (!l.shot || window.confirm(ask)) && onRemove()}
        aria-label={`Remove ${l.label}${when ? `, ${when}` : ""}`}
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-[#4A5565] hover:bg-[#19242B]/5"
      >
        <Trash2 className="size-[18px]" />
      </button>
    </li>
  );
}

/** Every entry in the pet's log, newest first, under a heading per day, with a filter by type. Entries can be added and removed here too. */
export function LogHistory({ log }: { log: PetLog & { petName: string } }) {
  const [entries, remove] = useOptimistic(log.entries, (cur, id: string) => cur.filter((l) => l.id !== id));
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  const del = (id: string) =>
    start(async () => {
      setError(null);
      remove(id);
      const res = await deletePetLogAction(id);
      if (!res.ok) setError(res.error);
    });

  const [filter, setFilter] = useState<string | null>(null);
  const filters = logFilters(entries);
  // Once the last entry of the chosen type is removed, everything shows again.
  const type = filters.some((f) => f.id === filter) ? filter : null;

  const days: { day: string; items: PetLog["entries"] }[] = [];
  for (const e of type ? entries.filter((x) => logEntryType(x) === type) : entries) {
    const last = days.at(-1);
    if (last?.day === e.day) last.items.push(e);
    else days.push({ day: e.day, items: [e] });
  }

  return (
    <div className="mt-6 space-y-4">
      {/* Back to "All" after a save, so the new entry is never hidden by the filter. */}
      <LogCard log={log} petName={log.petName} onAdded={() => setFilter(null)} />
      <MedicineSchedules log={log} />
      <section className="rounded-[28px] bg-white p-5 text-[#19242B] shadow-[0_8px_24px_rgba(25,36,43,0.06)] lg:p-6">
        {error ? (
          <p role="alert" className="mb-3 text-[14px] text-[#B4440F]">
            {error}
          </p>
        ) : null}
        {filters.length > 1 ? (
          <div role="group" aria-label="Filter by type" className="mb-5 flex flex-wrap gap-2">
            {[{ id: null, label: "All", count: entries.length }, ...filters].map((f) => (
              <button key={f.id ?? "all"} type="button" aria-pressed={type === f.id} onClick={() => setFilter(f.id)} className={chip(type === f.id)}>
                {f.label}
                <span className={type === f.id ? "text-white/75" : "text-[#4A5565]"}>{f.count}</span>
              </button>
            ))}
          </div>
        ) : null}
        {days.length ? (
          days.map((d, n) => (
            <div key={d.day} className={n ? "mt-5" : ""}>
              <h2 className="text-[12.5px] font-bold uppercase tracking-[0.12em] text-[#4A5565]">{relativeDay(d.day, log.today)}</h2>
              <ul className="mt-1 border-t border-[#19242B]/[0.07]">
                {d.items.map((l) => (
                  <EntryRow key={l.id} entry={l} when="" today={log.today} onRemove={() => del(l.id)} />
                ))}
              </ul>
            </div>
          ))
        ) : (
          <p className="text-[15px] text-[#4A5565]">Nothing logged yet. Brushing, shots, medicine, symptoms and notes you log show up here.</p>
        )}
      </section>
    </div>
  );
}
