"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Printer } from "lucide-react";
import { printableLabelAction } from "./actions";

/**
 * Some drop-off points (often third-party ones in rural areas) can't scan a
 * QR code. This swaps the code for a printable FedEx label; the page then
 * shows the label to print instead.
 */
export function PrintableLabelButton({ code, mailerId }: { code: string; mailerId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="rounded-3xl border border-zinc-200 bg-white p-5">
      <p className="text-lg font-semibold">Drop-off point can&apos;t scan QR codes?</p>
      <p className="mt-1 text-base text-zinc-600">Print a FedEx label at home and tape it to your mailer. Once you switch, use the printed label, not the QR code.</p>
      <button
        type="button"
        disabled={pending}
        aria-busy={pending}
        onClick={() =>
          confirm("Switch to a printable label? You'll need a printer, and from then on use the printed label, not the QR code.") &&
          start(async () => {
            setError(null);
            const r = await printableLabelAction(code, mailerId);
            if (!r.ok) setError(r.error);
          })
        }
        className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-4 border border-zinc-300 bg-white text-base font-semibold disabled:opacity-75"
      >
        {pending ? (
          <>
            <LoaderCircle className="size-5 animate-spin" aria-hidden /> Creating label…
          </>
        ) : (
          <>
            <Printer className="size-5" aria-hidden /> Print a label instead
          </>
        )}
      </button>
      {error ? <p role="alert" className="mt-2 text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
