"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, MessageCircle, TriangleAlert } from "lucide-react";
import { PAWP_URL, POOP_ATE, POOP_DAY, POOP_LOOK, POOP_TIME, poopNeedsVet } from "./data";

interface PetLite {
  id: string;
  name: string;
  pron: "her" | "his";
  /** Targets on this pet's fecal test, e.g. 28 for a dog. */
  fecalCount: number;
}

/** Pill-shaped toggle used for every choice on the form. */
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[14.5px] font-semibold transition-colors ${
        on ? "border-[#0E4655] bg-[#0E4655] text-white" : "border-[#19242B]/15 bg-white text-[#19242B] hover:border-[#19242B]/35"
      }`}
    >
      {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
      {children}
    </button>
  );
}

function Question({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="mt-7">
      <legend className="flex items-baseline gap-2 text-[17px] font-bold">
        <span className="text-[#4A5565]">{n}.</span>
        {title}
      </legend>
      {hint ? <p className="mt-1 text-[14px] text-[#4A5565]">{hint}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/**
 * Log an irregular poop: what it looked like, when it happened and what they ate. Saving shows a
 * summary, a vet prompt for signs worth a vet's eye, and the fecal test. Mockup: nothing is saved.
 */
export function PoopLog({ pet }: { pet: PetLite }) {
  const [look, setLook] = useState<string[]>([]);
  const [day, setDay] = useState<string>("Today");
  const [time, setTime] = useState<string>("");
  const [ate, setAte] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState(false);
  const ready = look.length > 0 && time !== "";

  if (saved) {
    const vet = poopNeedsVet(look);
    const lookText = POOP_LOOK.filter((l) => look.includes(l.id)).map((l) => l.label).join(", ");
    const ateText = POOP_ATE.filter((a) => ate.includes(a.id)).map((a) => a.label).join(", ");
    return (
      <div aria-live="polite">
        <div className="mt-6 flex items-start gap-3 rounded-[24px] bg-[#2FA866]/12 p-4 text-[#155C36]">
          <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#2FA866] text-white">
            <Check className="size-3.5" strokeWidth={3} />
          </span>
          <p className="text-[15px] leading-[22px]">
            <span className="font-semibold">Logged for {pet.name}.</span> It&apos;s kept with {pet.pron} results, so you and {pet.pron} vet can spot patterns.
          </p>
        </div>

        <dl className="mt-4 divide-y divide-[#19242B]/[0.07] rounded-[24px] bg-white px-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
          {[
            ["When", `${day}, ${time.toLowerCase()}`],
            ["Looked", lookText],
            ["Ate", ateText || "Not sure"],
            ...(notes.trim() ? [["Notes", notes.trim()]] : []),
          ].map(([k, v]) => (
            <div key={k} className="flex gap-4 py-3.5">
              <dt className="w-16 shrink-0 text-[14px] font-semibold text-[#4A5565]">{k}</dt>
              <dd className="text-[15px]">{v}</dd>
            </div>
          ))}
        </dl>

        {vet ? (
          <div className="mt-4 rounded-[24px] bg-[#FDF6E3] p-5">
            <p className="flex items-start gap-2.5 text-[15px] leading-[22px] text-[#8A4B0F]">
              <TriangleAlert className="mt-0.5 size-5 shrink-0" />
              <span>
                <span className="font-bold">Worth a vet&apos;s eye.</span> Blood, worms or straining can need a check, especially if it happens again or{" "}
                {pet.name} seems unwell.
              </span>
            </p>
            <a
              href={PAWP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#CAB3FF] text-[15px] font-semibold text-[#19242B] hover:bg-[#B89FFF]"
            >
              <MessageCircle className="size-4" />
              Talk with a vet now
            </a>
            <p className="mt-2 text-center text-[12.5px] text-[#4A5565]">Licensed vets available 24/7. Powered by Pawp.</p>
          </div>
        ) : null}

        <Link
          href={`/v2/shop/fecal?pet=${pet.id}` as never}
          className="mt-4 block rounded-[24px] bg-white p-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]"
        >
          <span className="block text-[16px] font-bold">If it keeps happening, test for the cause</span>
          <span className="mt-1 block text-[14.5px] leading-[21px] text-[#4A5565]">
            A fecal test screens for {pet.fecalCount} targets, including common parasites and bacteria.
          </span>
        </Link>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Link
            href={`/v2/plan${pet.id === "kaia" ? "" : `?pet=${pet.id}`}` as never}
            className="flex min-h-[52px] items-center justify-center rounded-full bg-[#0E4655] text-[15.5px] font-semibold text-white"
          >
            Done
          </Link>
          <button
            type="button"
            onClick={() => {
              setSaved(false);
              setLook([]);
              setTime("");
              setAte([]);
              setNotes("");
            }}
            className="flex min-h-[52px] items-center justify-center rounded-full border border-[#19242B]/15 bg-white text-[15.5px] font-semibold"
          >
            Log another
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) setSaved(true);
      }}
    >
      <Question n={1} title="What did it look like?" hint="Pick all that apply.">
        {POOP_LOOK.map((l) => (
          <Chip key={l.id} on={look.includes(l.id)} onClick={() => setLook(toggle(look, l.id))}>
            {l.label}
          </Chip>
        ))}
      </Question>

      <Question n={2} title="When did it happen?">
        {POOP_DAY.map((d) => (
          <Chip key={d} on={day === d} onClick={() => setDay(d)}>
            {d}
          </Chip>
        ))}
        <span className="basis-full" />
        {POOP_TIME.map((t) => (
          <Chip key={t} on={time === t} onClick={() => setTime(t)}>
            {t}
          </Chip>
        ))}
      </Question>

      <Question n={3} title={`What did ${pet.name} eat in the day before?`} hint="Pick all that apply. A change in food is a common cause.">
        {POOP_ATE.map((a) => (
          <Chip key={a.id} on={ate.includes(a.id)} onClick={() => setAte(toggle(ate, a.id))}>
            {a.label}
          </Chip>
        ))}
      </Question>

      <label className="mt-7 block">
        <span className="block text-[17px] font-bold">Anything else?</span>
        <span className="mt-1 block text-[14px] text-[#4A5565]">Optional. What they ate, how much, or anything that seemed different.</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Switched to a new kibble on Monday"
          className="mt-3 w-full rounded-[20px] border border-[#19242B]/15 bg-white p-4 text-[15.5px] outline-none focus:border-[#0E4655]"
        />
      </label>

      <button
        type="submit"
        disabled={!ready}
        className="mt-6 flex min-h-[56px] w-full items-center justify-center rounded-full bg-[#0E4655] text-[16px] font-semibold text-white disabled:opacity-40"
      >
        Save to {pet.name}&apos;s log
      </button>
      {!ready ? <p className="mt-2 text-center text-[13px] text-[#4A5565]">Pick what it looked like and the time of day to save.</p> : null}
    </form>
  );
}
