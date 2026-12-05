"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarClock, CalendarX, ChevronRight, CreditCard, Gift, Package, RefreshCcw, X } from "lucide-react";
import { cn } from "@petwealth/ui";
import { addMonths, fmtDate, kitLabel, type MockPet, type Plan } from "./data";
import { Chip, Ph } from "./ui";

interface Props {
  plan: Plan;
  pets: MockPet[];
  next: string;
  started: string;
  card: string;
  history: { date: string; label: string; status: string }[];
  welcome: boolean;
}

const REASONS = ["It costs too much", "I don't need to test this often", "My pet's results have been clear", "I'll order kits one at a time", "Something else"];

/** "My subscription": next shipment, skip, change plan, payment, cancel. All state is local to the mockup. */
export function SubscriptionManager({ plan, pets, next, started, card, history, welcome }: Props) {
  const [nextDate, setNextDate] = useState(new Date(next));
  const [skipped, setSkipped] = useState(false);
  const [canceled, setCanceled] = useState(false);
  const [dialog, setDialog] = useState<"skip" | "cancel" | null>(null);
  const [reason, setReason] = useState<string | null>(null);

  const row = "flex h-16 w-full items-center gap-3 rounded-2xl bg-white px-4 text-left shadow-[0_6px_14px_rgba(15,23,41,0.04)]";

  return (
    <div className="space-y-4">
      {welcome ? (
        <section className="rounded-[20px] bg-[#DCFCE7] p-4 text-[#065F46]">
          <p className="text-[15px] font-semibold">You&apos;re all set.</p>
          <p className="text-[13.5px]">Your first kit is being prepared. We&apos;ll let you know when it ships.</p>
        </section>
      ) : null}

      <section className="overflow-hidden rounded-[24px] p-6 text-white" style={{ background: "linear-gradient(180deg, #19242B 0%, #143E4A 100%)" }}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-white/60">{plan.name}</p>
          <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-bold", canceled ? "bg-white/15 text-white/80" : "bg-[#CAB3FF] text-[#19242B]")}>
            {canceled ? "Canceled" : "Active"}
          </span>
        </div>
        {canceled ? (
          <>
            <h2 className="mt-3 font-display text-[30px] leading-[36px] tracking-[-0.03em]">Your plan is canceled.</h2>
            <p className="mt-2 text-[14px] text-white/75">No more kits will ship. Anything already shipped still comes with its prepaid return label and results in the app.</p>
            <Link href={"/plans" as never} className="mt-5 flex h-12 items-center justify-center rounded-full bg-[#CAB3FF] text-[15px] font-semibold text-[#19242B]">
              Restart a plan
            </Link>
          </>
        ) : (
          <>
            <p className="mt-4 text-[13px] text-white/70">{welcome ? "Your next kit ships" : "Next kit ships"}</p>
            <p className="font-display text-[34px] leading-[40px] tracking-[-0.03em]">{fmtDate(nextDate)}</p>
            {skipped ? <p className="mt-1 text-[13px] text-[#CAB3FF]">You skipped a shipment. The one after that ships as usual.</p> : null}
            <ul className="mt-4 space-y-1.5 text-[14px] text-white/80">
              {pets.map((p) => (
                <li key={p.id} className="flex items-center gap-2">
                  <Package className="size-4 shrink-0" aria-hidden /> {kitLabel(plan, p.species)} for {p.name}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3 text-[14px]">
              <span className="text-white/70">{plan.cadence}</span>
              <span className="font-semibold">
                <Ph /> per shipment
              </span>
            </div>
          </>
        )}
      </section>

      {!canceled ? (
        <>
          {!welcome ? (
            <section className="flex items-center gap-3 rounded-[20px] bg-[#EFEAFE] p-4">
              <Gift className="size-5 shrink-0 text-[#5B3FA8]" aria-hidden />
              <p className="flex-1 text-[14px] text-[#19242B]">
                <span className="font-semibold">20% referral reward</span> applies to your next shipment.
              </p>
            </section>
          ) : null}

          <div className="space-y-2">
            <button type="button" className={row} onClick={() => setDialog("skip")}>
              <CalendarClock className="size-5 text-[#19242B]" aria-hidden />
              <span className="flex-1">
                <span className="block text-[15px] font-semibold text-[#19242B]">Skip next shipment</span>
                <span className="block text-[12.5px] text-[#6F6A64]">Push it back one cycle, nothing to pay</span>
              </span>
              <ChevronRight className="size-5 text-[#6F6963]" aria-hidden />
            </button>
            <Link href={`/plans?current=${plan.id}` as never} className={row}>
              <RefreshCcw className="size-5 text-[#19242B]" aria-hidden />
              <span className="flex-1">
                <span className="block text-[15px] font-semibold text-[#19242B]">Change plan</span>
                <span className="block text-[12.5px] text-[#6F6A64]">Switch tests, timing or pets</span>
              </span>
              <ChevronRight className="size-5 text-[#6F6963]" aria-hidden />
            </Link>
            <span className={row}>
              <CreditCard className="size-5 text-[#19242B]" aria-hidden />
              <span className="flex-1">
                <span className="block text-[15px] font-semibold text-[#19242B]">Payment method</span>
                <span className="block text-[12.5px] text-[#6F6A64]">{card}. Opens Stripe&apos;s billing page</span>
              </span>
              <ChevronRight className="size-5 text-[#6F6963]" aria-hidden />
            </span>
          </div>
        </>
      ) : null}

      <section>
        <h2 className="mb-3 mt-2 text-[14.5px] font-bold text-[#19242B]">Shipments</h2>
        {history.length ? (
          <ul className="space-y-2">
            {history.map((h) => (
              <li key={h.date} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_6px_14px_rgba(15,23,41,0.04)]">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-[#101828]">{h.label}</span>
                  <span className="block text-[13px] text-[#4A5565]">
                    {h.status === "Results ready" ? "Shipped" : "Ordered"} {fmtDate(new Date(h.date))}
                  </span>
                </span>
                <Chip tone={h.status === "Results ready" ? "green" : "amber"}>{h.status}</Chip>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl bg-white p-4 text-[14px] text-[#4A5565]">Your first kit will show here once it ships.</p>
        )}
        <p className="mt-3 text-[12.5px] text-[#6F6A64]">Member since {fmtDate(new Date(started))}</p>
      </section>

      {!canceled ? (
        <button type="button" onClick={() => setDialog("cancel")} className="w-full py-3 text-center text-[14px] font-medium text-[#BE123C]">
          Cancel subscription
        </button>
      ) : null}

      {dialog ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal aria-label={dialog === "skip" ? "Skip next shipment" : "Cancel subscription"}>
          <button type="button" aria-label="Close" className="absolute inset-0 bg-[#19242B]/40" onClick={() => setDialog(null)} />
          <div className="relative w-full max-w-md rounded-t-[24px] bg-[#FBF8F4] p-5 sm:rounded-[24px]">
            <button type="button" onClick={() => setDialog(null)} aria-label="Close" className="absolute right-3 top-3 grid size-11 place-items-center">
              <X className="size-5" aria-hidden />
            </button>
            {dialog === "skip" ? (
              <>
                <CalendarX className="size-7 text-[#19242B]" aria-hidden />
                <h2 className="mt-3 font-display text-[26px] leading-[32px] tracking-[-0.03em] text-[#19242B]">Skip the {fmtDate(nextDate)} kit?</h2>
                <p className="mt-2 text-[14.5px] leading-[22px] text-[#4A5565]">
                  Your next kit would ship on {fmtDate(addMonths(nextDate, plan.months))} instead. You won&apos;t be charged for the skipped one.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setNextDate(addMonths(nextDate, plan.months));
                    setSkipped(true);
                    setDialog(null);
                  }}
                  className="mt-5 h-12 w-full rounded-full bg-[#19242B] text-[15px] font-semibold text-white"
                >
                  Skip this shipment
                </button>
                <button type="button" onClick={() => setDialog(null)} className="mt-2 h-12 w-full rounded-full text-[15px] font-semibold text-[#19242B]">
                  Keep it
                </button>
              </>
            ) : (
              <>
                <h2 className="pr-8 font-display text-[26px] leading-[32px] tracking-[-0.03em] text-[#19242B]">Before you go</h2>
                <p className="mt-2 text-[14.5px] leading-[22px] text-[#4A5565]">Need a break instead? You can skip the next shipment and keep your plan and savings.</p>
                <p className="mt-4 text-[14px] font-semibold text-[#19242B]">What&apos;s the main reason? (optional)</p>
                <div className="mt-2 space-y-1.5">
                  {REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={reason === r}
                      onClick={() => setReason(r)}
                      className={cn("flex h-11 w-full items-center rounded-xl border px-3 text-left text-[14px]", reason === r ? "border-[#19242B] bg-white font-semibold" : "border-[#E7DFD4] bg-white/60")}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => setDialog("skip")} className="mt-5 h-12 w-full rounded-full bg-[#19242B] text-[15px] font-semibold text-white">
                  Skip next shipment instead
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCanceled(true);
                    setDialog(null);
                  }}
                  className="mt-2 h-12 w-full rounded-full border border-[#FECACA] bg-white text-[15px] font-semibold text-[#BE123C]"
                >
                  Cancel subscription
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
