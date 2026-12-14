"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import type { Panel } from "@petwealth/domain";

type Form = { action: string; fields: Record<string, string> };

/**
 * The join button, posting straight to the store's cart. For Essentials it first asks which kit
 * to start with; each choice is its own variant (matched by SKU on the server).
 */
export function MembershipJoin({
  forms,
  choices,
  label,
}: {
  forms: Partial<Record<"complete" | Panel, Form>>;
  /** Essentials only: the kits to pick from, with a line about each. */
  choices?: { panel: Panel; name: string; blurb: string }[];
  label: string;
}) {
  const [pick, setPick] = useState<Panel | null>(null);
  const form = choices ? (pick ? forms[pick] : undefined) : forms.complete;

  return (
    <div>
      {choices ? (
        <fieldset>
          <legend className="text-[19px] font-bold tracking-[-0.01em]">Choose the first kit</legend>
          <p className="mt-1 text-[14.5px] text-[#4A5565]">The same test comes again at month 6, so you can see what&apos;s changed.</p>
          <div className="mt-4 space-y-3">
            {choices.map((c) => {
              const on = pick === c.panel;
              return (
                <label
                  key={c.panel}
                  className={`flex cursor-pointer items-center gap-4 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(25,36,43,0.06)] ring-2 ${on ? "ring-[#0E4655]" : "ring-transparent"}`}
                >
                  <input type="radio" name="first-kit" value={c.panel} checked={on} onChange={() => setPick(c.panel)} className="sr-only" />
                  <span className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-[#0E4655] bg-[#0E4655] text-white" : "border-[#19242B]/25"}`}>
                    {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold">{c.name}</span>
                    <span className="block text-[14px] leading-[20px] text-[#4A5565]">{c.blurb}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <div className="mt-6">
        <form action={form?.action} method="post">
          {form ? Object.entries(form.fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />) : null}
          <button
            type="submit"
            disabled={!form}
            className="flex min-h-[60px] w-full items-center justify-center rounded-full bg-[#0E4655] px-6 text-[17px] font-semibold text-white hover:bg-[#0B3A47] disabled:cursor-not-allowed disabled:bg-[#0E4655]/40"
          >
            {choices && !pick ? "Choose the first kit to continue" : label}
          </button>
        </form>
        <p className="mt-2 text-center text-[12.5px] text-[#4A5565]">You&apos;ll check out securely on petwealth.com.</p>
      </div>
    </div>
  );
}
