"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import { LOG_KINDS, logText, logsFor, type Pet } from "./data";

const chip =
  "flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[14.5px] font-semibold transition-colors border-[#19242B]/15 bg-white text-[#19242B] hover:border-[#19242B]/35";

/**
 * One-tap log chips. "Brushed teeth" logs straight away and adds a day to the streak; the rest open
 * their log form. Set `brush` to false to leave brushing out (the Health log page), and `compact`
 * to show the three most common with a "More" chip (Home).
 */
export function LogChips({ pet, brush = true, compact = false, streak = 12 }: { pet: Pet; brush?: boolean; compact?: boolean; streak?: number }) {
  const [brushed, setBrushed] = useState(false);
  // Compact (Home): the three most common, then "More" opens the rest in place.
  const [all, setAll] = useState(!compact);
  const kinds = LOG_KINDS.filter((k) => k.id !== "brush");
  const shown = all ? kinds : kinds.slice(0, 3);
  return (
    <div className="flex flex-wrap gap-2" aria-live="polite">
      {brush ? (
        <button
          type="button"
          aria-pressed={brushed}
          onClick={() => setBrushed(!brushed)}
          className={brushed ? "flex min-h-11 items-center gap-1.5 rounded-full border border-[#0E4655] bg-[#0E4655] px-4 text-[14.5px] font-semibold text-white" : chip}
        >
          {brushed ? (
            <>
              <Check className="size-3.5" strokeWidth={3} />
              Brushed today · Day {streak + 1}
            </>
          ) : (
            "Brushed teeth"
          )}
        </button>
      ) : null}
      {shown.map((k) => (
        <Link key={k.id} href={`/v2/log/${k.id}?pet=${pet.id}` as never} className={chip}>
          {k.label}
        </Link>
      ))}
      {all ? null : (
        <button type="button" onClick={() => setAll(true)} aria-expanded={false} className={chip + " text-[#0E4655]"}>
          More
          <ChevronDown className="size-4" />
        </button>
      )}
    </div>
  );
}

/** Home: log something for the pet in one tap, with the latest entry and a way into the full log. */
export function LogCard({ pet, className = "" }: { pet: Pet; className?: string }) {
  const entries = logsFor(pet.id);
  const latest = entries[0] ? logText(entries[0]) : null;
  return (
    <section className={"rounded-[28px] bg-white p-5 text-[#19242B] shadow-[0_8px_24px_rgba(25,36,43,0.06)] " + className}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[19px] font-bold">Log for {pet.name}</h2>
        {entries.length ? (
          <Link href={`/v2/log?pet=${pet.id}` as never} className="text-[14.5px] font-semibold text-[#0E4655]">
            See all
          </Link>
        ) : null}
      </div>
      <p className="mt-1 text-[14.5px] leading-[21px] text-[#4A5565]">Noticed something? Log it so you and {pet.pron} vet can spot patterns.</p>
      <div className="mt-4">
        <LogChips pet={pet} compact />
      </div>
      {latest ? (
        <Link href={`/v2/log?pet=${pet.id}` as never} className="mt-4 flex items-center gap-3 border-t border-[#19242B]/[0.07] pt-4">
          <span className="flex-1 text-[14.5px]">
            <span className="text-[#4A5565]">Latest: </span>
            <span className="font-semibold">{latest.title}</span>
            <span className="text-[#4A5565]"> · {latest.when}</span>
          </span>
          <span className="text-[13.5px] text-[#4A5565]">{entries.length} logged</span>
          <ArrowRight className="size-4 text-[#4A5565]" />
        </Link>
      ) : null}
    </section>
  );
}
