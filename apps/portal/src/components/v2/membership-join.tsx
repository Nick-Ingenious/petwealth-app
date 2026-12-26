"use client";

import { useState } from "react";
import type { Panel } from "@petwealth/domain";
import { CheckoutFields } from "./ui";

type Form = { action: string; fields: Record<string, string> };

/**
 * The join button, posting straight to the store's cart. On phones it is pinned to the bottom of
 * the screen, so joining never takes a scroll; the renewal terms stay next to it. For Essentials it
 * first asks which kit to start with; each choice is its own variant (matched by SKU on the server).
 */
export function MembershipJoin({
  forms,
  choices,
  label,
  terms,
}: {
  forms: Partial<Record<"complete" | Panel, Form>>;
  /** Essentials only: the kits to pick from, with a line about each. */
  choices?: { panel: Panel; label: string; name: string; blurb: string }[];
  label: string;
  terms: string;
}) {
  const [pick, setPick] = useState<Panel | null>(null);
  const form = choices ? (pick ? forms[pick] : undefined) : forms.complete;
  const picked = choices?.find((c) => c.panel === pick);

  return (
    <>
      {choices ? (
        <fieldset className="mt-5">
          <legend className="text-[17px] font-bold tracking-[-0.01em]">Choose the first kit</legend>
          <div className="mt-2 flex gap-2">
            {choices.map((c) => (
              <label
                key={c.panel}
                className={`relative flex min-h-12 grow cursor-pointer items-center justify-center rounded-full border px-3 text-[15px] font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#0E4655] ${pick === c.panel ? "border-[#0E4655] bg-[#0E4655] text-white" : "border-[#19242B]/15 bg-white text-[#19242B]"}`}
              >
                <input type="radio" name="first-kit" value={c.panel} aria-label={c.name} checked={pick === c.panel} onChange={() => setPick(c.panel)} className="sr-only" />
                {c.label}
              </label>
            ))}
          </div>
          <p className="mt-2 text-[14px] leading-[20px] text-[#4A5565]">{picked?.blurb ?? "The same test comes again at month 6, so you can see what's changed."}</p>
        </fieldset>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#19242B]/[0.07] bg-white px-5 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 lg:static lg:mt-4 lg:border-0 lg:bg-transparent lg:p-0">
        <form action="/checkout" method="get" className="mx-auto max-w-[440px] lg:max-w-none">
          {form ? <CheckoutFields fields={form.fields} /> : null}
          <button
            type="submit"
            disabled={!form}
            className="flex min-h-14 w-full items-center justify-center rounded-full bg-[#0E4655] px-6 text-[17px] font-semibold text-white hover:bg-[#0B3A47] disabled:cursor-not-allowed disabled:bg-[#0E4655]/40"
          >
            {choices && !pick ? "Choose the first kit to continue" : label}
          </button>
          <p className="mt-2 text-center text-[12.5px] leading-[17px] text-[#4A5565]">{terms} You&apos;ll check out securely on petwealth.com.</p>
        </form>
      </div>
    </>
  );
}
