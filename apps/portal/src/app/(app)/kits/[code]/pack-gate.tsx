"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Locked, Step } from "./steps";

const storageKey = (code: string) => `pw-packed:${code}`;

/**
 * Steps 3 and 4 while the kit is waiting to ship. Packing is a check the
 * customer does on their own (there's no server status for it), so step 4's
 * FedEx code opens after they say the mailer is packed, and that choice is
 * remembered on this device. Elsewhere they tap it once more.
 */
export function PackGate({ code, pack, ship }: { code: string; pack: React.ReactNode; ship: React.ReactNode }) {
  const [packed, setPacked] = useState(false);
  const justPacked = useRef(false);
  const shipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(storageKey(code)) === "1") setPacked(true);
    } catch {
      // Storage blocked (private mode): the button still works for this visit.
    }
  }, [code]);

  useEffect(() => {
    if (!packed || !justPacked.current) return;
    justPacked.current = false;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    shipRef.current?.closest("li")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [packed]);

  const mark = (value: boolean) => {
    try {
      if (value) localStorage.setItem(storageKey(code), "1");
      else localStorage.removeItem(storageKey(code));
    } catch {
      // See above.
    }
    justPacked.current = value;
    setPacked(value);
  };

  return (
    <>
      <Step n={3} title="Pack the mailer" state={packed ? "done" : "current"}>
        {packed ? (
          <p className="text-lg text-zinc-500">
            Packed ·{" "}
            <button type="button" onClick={() => mark(false)} className="underline underline-offset-2">
              Show steps again
            </button>
          </p>
        ) : (
          <div className="space-y-4">
            {pack}
            <div className="rounded-3xl bg-lilac-100 p-4 sm:p-5">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-violet-700">Next step</p>
              <p className="mt-1.5 text-lg leading-snug text-ink">Is the bubble mailer sealed? We&apos;ll show your FedEx code for the drop-off.</p>
              <button
                type="button"
                onClick={() => mark(true)}
                className="mt-4 flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full bg-ink px-5 py-3 text-base leading-tight font-semibold text-white sm:text-lg"
              >
                <span className="text-balance">I&apos;ve packed the mailer</span>
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-lilac-300 text-ink">
                  <ArrowRight className="size-4" aria-hidden />
                </span>
              </button>
              <p className="mt-2.5 text-center text-sm text-zinc-600">Up next: show your FedEx code at the counter</p>
            </div>
          </div>
        )}
      </Step>
      <Step n={4} title="Ship to the lab" state={packed ? "current" : "todo"}>
        <div ref={shipRef}>{packed ? ship : <Locked>Your FedEx code appears here</Locked>}</div>
      </Step>
    </>
  );
}
