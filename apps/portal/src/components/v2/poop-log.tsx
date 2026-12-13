"use client";

import { useState } from "react";
import { POOP_ATE, POOP_DAY, POOP_LOOK, POOP_TIME, poopNeedsVet, type Pet } from "./data";
import { Chip, LoggedBanner, Question, SavedActions, TestOffer, VetPrompt, toggle } from "./log-form";

/**
 * Log an irregular poop: what it looked like, when it happened and what they ate. Saving shows a
 * summary, a vet prompt for signs worth a vet's eye, and the fecal test. Mockup: nothing is saved.
 */
export function PoopLog({ pet }: { pet: Pet }) {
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
        <LoggedBanner pet={pet} panel="fecal" />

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
          <VetPrompt>
            <span className="font-bold">Worth a vet&apos;s eye.</span> Blood, worms or straining can need a check, especially if it happens again or{" "}
            {pet.name} seems unwell.
          </VetPrompt>
        ) : null}

        <TestOffer pet={pet} panel="fecal" />

        <SavedActions
          pet={pet}
          onAnother={() => {
            setSaved(false);
            setLook([]);
            setTime("");
            setAte([]);
            setNotes("");
          }}
        />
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
