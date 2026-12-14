"use client";

import { useState, useTransition } from "react";
import type { Panel } from "@petwealth/domain";
import { setMonth6PanelAction } from "@/app/(app)/v2/membership/actions";

const CHOICES: { panel: Panel; label: string }[] = [
  { panel: "fecal", label: "Fecal" },
  { panel: "oral", label: "Oral" },
  { panel: "respiratory", label: "Respiratory" },
];

/** The month 6 test, as three radio pills. Saves on tap; goes back if the save fails. */
export function Month6Picker({ petId, value }: { petId: string; value: Panel }) {
  const [picked, setPicked] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const pick = (panel: Panel) => {
    if (panel === picked || pending) return;
    const before = picked;
    setPicked(panel);
    setError(null);
    start(async () => {
      const res = await setMonth6PanelAction(petId, panel);
      if (!res.ok) {
        setPicked(before);
        setError(res.error);
      }
    });
  };

  return (
    <div>
      <div role="radiogroup" aria-label="Month 6 test" className="grid grid-cols-3 gap-2">
        {CHOICES.map(({ panel, label }) => {
          const on = panel === picked;
          return (
            <button
              key={panel}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick(panel)}
              className={`min-h-12 rounded-full px-2 text-[15px] font-semibold transition-colors ${
                on
                  ? "bg-[#0E4655] text-white"
                  : "border border-[#19242B]/12 bg-white text-[#19242B] hover:bg-[#F8F2EA]"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
      <p className="mt-2 min-h-5 text-[13px] text-[#4A5565]" aria-live="polite">
        {error ? <span className="text-[#BE123C]">{error}</span> : pending ? "Saving…" : null}
      </p>
    </div>
  );
}
