"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { sampleCollectedAction } from "./actions";

/** Set by the button so step 3 scrolls into view only right after a tap, not on later visits. */
let justCollected: string | null = null;

/** Rendered inside step 3 while it's the current step: scrolls there once after the sample is marked collected. */
export function ScrollToHere({ code }: { code: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (justCollected !== code) return;
    justCollected = null;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.closest("li")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [code]);
  return <span ref={ref} hidden />;
}

/**
 * The end of the collect step: one clear way forward. Sits flush at the bottom
 * of the instructions card (its parent pads by p-4 / sm:p-5, hence the matching
 * negative margins). After saving, the page re-renders with step 3 open and
 * <ScrollToHere> on it brings it into view.
 */
export function CollectedButton({ code, petName }: { code: string; petName: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="-mx-4 -mb-4 rounded-b-3xl bg-lilac-100 p-4 sm:-mx-5 sm:-mb-5 sm:p-5">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-violet-700">Next step</p>
      <p className="mt-1.5 text-lg leading-snug text-ink">
        Is the tube sealed in its bag? Let us know and we&apos;ll show you how to pack the mailer.
      </p>
      <button
        type="button"
        disabled={pending}
        aria-busy={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            // Set before saving: the re-rendered page can mount step 3 before this call returns.
            justCollected = code;
            const r = await sampleCollectedAction(code);
            if (!r.ok) {
              justCollected = null;
              setError(r.error);
            }
          })
        }
        className="mt-4 flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full bg-ink px-5 py-3 text-base leading-tight font-semibold text-white disabled:opacity-75 sm:text-lg"
      >
        {pending ? (
          <>
            <LoaderCircle className="size-5 animate-spin" aria-hidden /> Saving…
          </>
        ) : (
          <>
            <span className="text-balance">I&apos;ve collected {petName}&apos;s sample</span>
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-lilac-300 text-ink">
              <ArrowRight className="size-4" aria-hidden />
            </span>
          </>
        )}
      </button>
      {error ? <p role="alert" className="mt-2 text-sm text-red-600">{error}</p> : null}
      <p className="mt-2.5 text-center text-sm text-zinc-600">Up next: pack the mailer, then ship it with FedEx</p>
    </div>
  );
}
