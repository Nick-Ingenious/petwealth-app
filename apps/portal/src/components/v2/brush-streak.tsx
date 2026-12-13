"use client";

import { useState } from "react";
import { Check, Flame } from "lucide-react";

const GOAL = 30;

/**
 * The brushing streak card on Plan. "Log tonight's brush" adds a day, fills the next dot and
 * swaps the button for a quiet "Logged for tonight" with Undo. Mockup: nothing is saved.
 */
export function BrushStreak({ start = 12 }: { start?: number }) {
  const [logged, setLogged] = useState(false);
  const day = start + (logged ? 1 : 0);
  const left = GOAL - day;

  return (
    <div className="rounded-[28px] bg-white/[0.07] p-5 ring-1 ring-white/10">
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-full bg-[#FFB27A]/20 text-[#FFB27A]">
          <Flame className="size-5" />
        </span>
        <div>
          <p className="text-[18px] font-bold">Day {day} of brushing</p>
          <p className="text-[14px] text-white/70">
            {left} day{left === 1 ? "" : "s"} to the 30-day badge
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-10 gap-1.5" aria-hidden>
        {Array.from({ length: GOAL }, (_, i) => (
          <span key={i} className={`h-2.5 rounded-full transition-colors duration-300 ${i < day ? "bg-[#5FC9C4]" : "bg-white/15"}`} />
        ))}
      </div>
      <div aria-live="polite">
        {logged ? (
          <div className="mt-5 flex min-h-[52px] items-center justify-between gap-3 rounded-full bg-white/10 pl-5 pr-2">
            <span className="flex items-center gap-2 text-[15.5px] font-semibold">
              <Check className="size-4 text-[#5FC9C4]" strokeWidth={3} />
              Logged for tonight
            </span>
            <button
              type="button"
              onClick={() => setLogged(false)}
              className="min-h-11 rounded-full px-4 text-[14.5px] font-semibold text-white/80 underline-offset-4 hover:underline"
            >
              Undo
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setLogged(true)}
            className="mt-5 flex min-h-[52px] w-full items-center justify-center rounded-full bg-white text-[15.5px] font-semibold text-[#0E4655] hover:bg-white/90"
          >
            Log tonight&apos;s brush
          </button>
        )}
      </div>
    </div>
  );
}
