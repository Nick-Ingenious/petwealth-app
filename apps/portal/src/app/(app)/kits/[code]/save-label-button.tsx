"use client";

import { useState } from "react";

/**
 * Saves the FedEx QR code to the phone. A plain download link puts the PNG in
 * the Files app on iPhone (or does nothing from the home-screen app), so where
 * the browser can share files we open the share sheet, which offers
 * "Save Image". Elsewhere it falls back to a normal download.
 */
export function SaveLabelButton({ href, fileName }: { href: string; fileName: string }) {
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    try {
      const res = await fetch(href, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const file = new File([blob], fileName, { type: blob.type || "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
        } catch (e) {
          // Closing the share sheet isn't an error.
          if ((e as Error).name !== "AbortError") throw e;
        }
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setError("We couldn't save the code. Take a screenshot of it instead.");
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={save}
        className="flex h-14 w-full items-center justify-center rounded-full border border-zinc-200 bg-white text-lg font-semibold"
      >
        Save to Photos
      </button>
      {error ? <p role="alert" className="mt-2 text-center text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
