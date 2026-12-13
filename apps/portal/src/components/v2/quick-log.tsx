"use client";

import { useState } from "react";
import { LOG_KINDS, type Pet } from "./data";
import { LoggedBanner, PhotoField, SavedActions, TestOffer, VetPrompt, WhenPicker } from "./log-form";

type Kind = Exclude<(typeof LOG_KINDS)[number], { id: "brush" } | { id: "poop" }>;

/**
 * The short log for everything but poop and brushing: when it happened, a note and an optional
 * photo. Saving shows a summary, a vet prompt where it matters, and the test that looks into it.
 * Mockup: nothing is saved and the photo isn't uploaded.
 */
export function QuickLog({ pet, kind }: { pet: Pet; kind: Kind }) {
  const [day, setDay] = useState<string>("Today");
  const [time, setTime] = useState<string>("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState(false);
  const [saved, setSaved] = useState(false);
  // "Something else" needs a note, or there's nothing to log.
  const needsNote = kind.id === "other";
  const ready = time !== "" && (!needsNote || note.trim() !== "");
  const vet = "vet" in kind ? kind.vet : undefined;

  if (saved) {
    return (
      <div aria-live="polite">
        <LoggedBanner pet={pet} panel={kind.panel} />
        <dl className="mt-4 divide-y divide-[#19242B]/[0.07] rounded-[24px] bg-white px-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
          {[
            ["What", kind.label],
            ["When", `${day}, ${time.toLowerCase()}`],
            ...(note.trim() ? [["Notes", note.trim()]] : []),
            ...(photo ? [["Photo", "1 photo"]] : []),
          ].map(([k, v]) => (
            <div key={k} className="flex gap-4 py-3.5">
              <dt className="w-16 shrink-0 text-[14px] font-semibold text-[#4A5565]">{k}</dt>
              <dd className="text-[15px]">{v}</dd>
            </div>
          ))}
        </dl>
        {vet ? <VetPrompt>{vet}</VetPrompt> : null}
        {kind.panel ? <TestOffer pet={pet} panel={kind.panel} /> : null}
        <SavedActions
          pet={pet}
          onAnother={() => {
            setSaved(false);
            setTime("");
            setNote("");
            setPhoto(false);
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
      <WhenPicker n={1} day={day} setDay={setDay} time={time} setTime={setTime} />

      <label className="mt-7 block">
        <span className="flex items-baseline gap-2 text-[17px] font-bold">
          <span className="text-[#4A5565]">2.</span>
          {needsNote ? "What did you notice?" : "Anything else?"}
        </span>
        <span className="mt-1 block text-[14px] text-[#4A5565]">{needsNote ? "A line is enough." : "Optional. How much, how often, or anything that seemed different."}</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          placeholder={kind.hint}
          className="mt-3 w-full rounded-[20px] border border-[#19242B]/15 bg-white p-4 text-[15.5px] outline-none focus:border-[#0E4655]"
        />
      </label>

      <PhotoField n={3} on={photo} set={setPhoto} />

      <button
        type="submit"
        disabled={!ready}
        className="mt-6 flex min-h-[56px] w-full items-center justify-center rounded-full bg-[#0E4655] text-[16px] font-semibold text-white disabled:opacity-40"
      >
        Save to {pet.name}&apos;s log
      </button>
      {!ready ? (
        <p className="mt-2 text-center text-[13px] text-[#4A5565]">{needsNote ? "Pick a time of day and say what you noticed to save." : "Pick a time of day to save."}</p>
      ) : null}
    </form>
  );
}
