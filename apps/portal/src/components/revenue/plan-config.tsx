"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, Plus } from "lucide-react";
import { cn } from "@petwealth/ui";
import { MEMBERSHIP, MOCK_PETS, PANEL_NAME, type Plan, type TestPanel } from "./data";
import { Ph } from "./ui";

const PANELS: TestPanel[] = ["fecal", "oral", "respiratory"];

/** Who the membership is for, which test (Essential), and the monthly summary. */
export function PlanConfig({ plan, initialTest }: { plan: Plan; initialTest?: TestPanel }) {
  const [pets, setPets] = useState<string[]>(plan.multiPet ? ["luna", "bear"] : ["luna"]);
  const [test, setTest] = useState<TestPanel>(initialTest ?? "fecal");

  function toggle(id: string) {
    if (!plan.multiPet) return setPets([id]);
    setPets((cur) => (cur.includes(id) ? cur.filter((p) => p !== id) : cur.length >= 4 ? cur : [...cur, id]));
  }

  const chosen = MOCK_PETS.filter((p) => pets.includes(p.id));
  const tooFew = plan.multiPet && chosen.length < 2;
  const checkout = `/plans/${plan.id}/checkout?pets=${pets.join(",")}${plan.kit === "single" ? `&test=${test}` : ""}`;

  return (
    <div className="space-y-4">
      <section className="rounded-[24px] bg-white p-5 shadow-[0_6px_14px_rgba(15,23,41,0.04)]">
        <h2 className="text-[17px] font-semibold text-[#19242B]">{plan.multiPet ? "Which pets?" : "Which pet is it for?"}</h2>
        {plan.multiPet ? <p className="mt-1 text-[13.5px] text-[#4A5565]">Choose 2 to 4 pets. Dogs and cats can share a membership.</p> : null}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {MOCK_PETS.map((p) => {
            const on = pets.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(p.id)}
                className={cn("flex h-16 items-center gap-3 rounded-2xl border px-3 text-left", on ? "border-[#19242B] bg-[#F2ECFF]" : "border-[#E7DFD4] bg-white")}
              >
                <span
                  className={cn("grid size-10 shrink-0 place-items-center rounded-full text-[15px] font-bold", p.species === "cat" ? "bg-[#FBF1DF] text-[#8A6321]" : "bg-[#E2D5FF] text-[#5B3FA8]")}
                  aria-hidden
                >
                  {p.name[0]}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-[#19242B]">{p.name}</span>
                  <span className="block text-[12.5px] capitalize text-[#6F6A64]">{p.species}</span>
                </span>
                {on ? (
                  <span className="grid size-5 place-items-center rounded-full bg-[#19242B]" aria-hidden>
                    <Check className="size-3 text-white" strokeWidth={3} />
                  </span>
                ) : null}
              </button>
            );
          })}
          <Link href={"/pets/new?returnTo=%2Fplans" as never} className="flex h-16 items-center justify-center gap-2 rounded-2xl border border-dashed border-[#D1D3D5] text-[14px] font-semibold text-[#19242B]">
            <Plus className="size-4" aria-hidden /> Add a pet
          </Link>
        </div>
      </section>

      {plan.kit === "single" ? (
        <section className="rounded-[24px] bg-white p-5 shadow-[0_6px_14px_rgba(15,23,41,0.04)]">
          <h2 className="text-[17px] font-semibold text-[#19242B]">What should we watch?</h2>
          <p className="mt-1 text-[13.5px] text-[#4A5565]">Pick the area you most want to watch. You can switch between checks.</p>
          <div role="radiogroup" aria-label="Test" className="mt-4 grid grid-cols-3 gap-2.5">
            {PANELS.map((p) => {
              const on = test === p;
              return (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setTest(p)}
                  className={cn("rounded-2xl border px-3 py-4 text-center", on ? "border-[#19242B] bg-[#19242B] text-white" : "border-[#E7DFD4] bg-white text-[#19242B]")}
                >
                  <span className="block text-[15px] font-semibold">{PANEL_NAME[p]}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="rounded-[24px] bg-[#19242B] p-5 text-white">
        <h2 className="text-[17px] font-semibold">Your membership</h2>
        <ul className="mt-3 space-y-2 text-[14px]">
          {chosen.map((p) => (
            <li key={p.id} className="flex justify-between gap-3">
              <span className="text-white/80">
                {plan.name} membership for {p.name}
              </span>
              <span className="whitespace-nowrap">
                <Ph /> {MEMBERSHIP.billing}
              </span>
            </li>
          ))}
          <li className="flex justify-between gap-3">
            <span className="text-white/80">
              {plan.kit === "single" ? `${PANEL_NAME[test]} health check` : "Full health check"} {plan.every}
            </span>
            <span>Included</span>
          </li>
          <li className="flex justify-between gap-3">
            <span className="text-white/80">Timeline, care plan and vet support</span>
            <span>Included</span>
          </li>
          <li className="flex justify-between gap-3">
            <span className="text-white/80">Shipping and prepaid return label</span>
            <span>Free</span>
          </li>
        </ul>
        <div className="mt-3 flex items-end justify-between border-t border-white/15 pt-3">
          <span className="text-[14px] text-white/80">Total, {MEMBERSHIP.billing}</span>
          <span className="text-[22px] font-semibold">
            <Ph />
          </span>
        </div>
        <p className="mt-2 text-[13px] text-[#CAB3FF]">
          Save <Ph /> a year compared with testing on your own.
        </p>
        {tooFew ? (
          <span className="mt-5 flex h-12 items-center justify-center rounded-full bg-white/20 text-[15px] font-semibold text-white/70">Choose at least 2 pets</span>
        ) : (
          <Link href={checkout as never} className="mt-5 flex h-12 items-center justify-center gap-2 rounded-full bg-[#CAB3FF] text-[15px] font-semibold text-[#19242B]">
            Continue <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
        <p className="mt-3 text-center text-[12px] text-white/60">{MEMBERSHIP.cancelAnytime}</p>
      </section>
    </div>
  );
}
