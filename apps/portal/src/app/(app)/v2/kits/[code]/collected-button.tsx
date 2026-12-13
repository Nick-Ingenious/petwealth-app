"use client";

import { useState, useTransition } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { sampleCollectedAction } from "../../../kits/[code]/actions";

/** "I've collected {pet}'s sample": the same action as the live kit page, in the v2 pill. */
export function CollectedButton({ code, petName }: { code: string; petName: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        aria-busy={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await sampleCollectedAction(code);
            if (!r.ok) setError(r.error);
          })
        }
        className="flex min-h-[64px] w-full items-center gap-3 rounded-full bg-[#0E4655] py-2 pl-6 pr-2 text-left text-[16px] font-semibold text-white disabled:opacity-75"
      >
        <span className="flex-1">{pending ? "Saving…" : `I've collected ${petName}'s sample`}</span>
        <span className="flex size-12 items-center justify-center rounded-full bg-white text-[#0E4655]">
          {pending ? <LoaderCircle className="size-5 animate-spin" /> : <ArrowRight className="size-5" />}
        </span>
      </button>
      {error ? (
        <p role="alert" className="mt-2 text-[14px] text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
