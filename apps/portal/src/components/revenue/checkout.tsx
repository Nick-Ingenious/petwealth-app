"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ExternalLink, Lock } from "lucide-react";
import { cn } from "@petwealth/ui";
import { Ph } from "./ui";

type Mode = "checkout" | "element";

/**
 * Where Stripe takes over. Two options for the build, shown side by side for review:
 *  - Stripe Checkout: we create a subscription Checkout Session server-side and redirect; Stripe hosts the form.
 *  - Payment Element: the form renders inside this page; we confirm the subscription's first invoice.
 * Neither is wired: both buttons just go to "My subscription".
 */
export function CheckoutHandoff({ planId, every }: { planId: string; every: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("checkout");
  const [busy, setBusy] = useState(false);

  function finish() {
    setBusy(true);
    setTimeout(() => router.push(`/subscription?welcome=${planId}` as never), 700);
  }

  const field = "h-12 rounded-[10px] border border-[#D1D3D5] bg-[#FBFBFB] px-3 text-[14px] text-[#8A847B] flex items-center";

  return (
    <section className="rounded-[24px] bg-white p-5 shadow-[0_6px_14px_rgba(15,23,41,0.04)]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-[#19242B]">Payment</h2>
        <span className="flex items-center gap-1 text-[12px] font-medium text-[#6F6A64]">
          <Lock className="size-3.5" aria-hidden /> Secured by Stripe
        </span>
      </div>

      <div className="mt-3 rounded-2xl border border-dashed border-[#C99A2E] bg-[#FDF8EC] p-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#6B4E12]">For review: two ways to wire Stripe</p>
        <div role="tablist" className="mt-2 grid grid-cols-2 gap-1 rounded-full bg-[#EFE9E1] p-1">
          {(
            [
              ["checkout", "Stripe Checkout"],
              ["element", "Payment Element"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              role="tab"
              type="button"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn("h-9 rounded-full text-[13px] font-semibold", mode === m ? "bg-white text-[#101828] shadow-sm" : "text-[#6F6A64]")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === "checkout" ? (
        <div className="mt-4">
          <p className="text-[14px] leading-[21px] text-[#4A5565]">
            You&apos;ll enter your payment details on Stripe&apos;s secure checkout page, then come straight back here. Apple Pay and Google Pay work there too.
          </p>
          <button type="button" onClick={finish} disabled={busy} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#CAB3FF] text-[15px] font-semibold text-[#19242B] disabled:opacity-60">
            {busy ? "Opening secure checkout…" : "Continue to secure checkout"} <ExternalLink className="size-4" aria-hidden />
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-2.5" aria-label="Payment Element placeholder">
          <div className="grid grid-cols-2 gap-2">
            <span className="flex h-12 items-center justify-center rounded-[10px] bg-black text-[14px] font-semibold text-white">Apple Pay</span>
            <span className="flex h-12 items-center justify-center rounded-[10px] border border-[#D1D3D5] text-[14px] font-semibold text-[#19242B]">Google Pay</span>
          </div>
          <p className="py-1 text-center text-[12px] text-[#6F6A64]">or pay with card</p>
          <span className={field}>Card number</span>
          <div className="grid grid-cols-2 gap-2">
            <span className={field}>MM / YY</span>
            <span className={field}>CVC</span>
          </div>
          <span className={field}>ZIP code</span>
          <p className="text-[12px] text-[#6F6A64]">Stripe&apos;s Payment Element renders these fields. Placeholder only: nothing here takes input.</p>
          <button type="button" onClick={finish} disabled={busy} className="mt-2 flex h-12 w-full items-center justify-center rounded-full bg-[#19242B] text-[15px] font-semibold text-white disabled:opacity-60">
            {busy ? "Starting your plan…" : "Start subscription"}
          </button>
        </div>
      )}

      <p className="mt-4 text-[12px] leading-[18px] text-[#6F6A64]">
        Your plan renews {every} at <Ph /> until you cancel. You can skip a shipment, change plans or cancel anytime in the app.
      </p>
    </section>
  );
}
