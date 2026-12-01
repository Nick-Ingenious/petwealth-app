"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Saves the branded FedEx code card. On phones and tablets (touch screen) we
 * open the share sheet, which offers "Save Image". On computers with a mouse
 * or trackpad it downloads the PNG instead: desktop Chrome and Safari can
 * share files too, but a share menu there is not what people expect.
 *
 * iPhone only opens the share sheet straight after a tap, and drawing the card
 * takes a few seconds, so the card is fetched when the page loads and the tap
 * shares it at once. If the share sheet is still refused, the customer gets a
 * link to the image to press and hold instead.
 */
export function SaveLabelButton({ href, fileName }: { href: string; fileName: string }) {
  const file = useRef<Promise<File> | null>(null);
  const [fallback, setFallback] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    (file.current ??= fetch(href, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.blob();
      })
      .then((blob) => new File([blob], fileName, { type: blob.type || "image/png" }))
      .catch((e) => {
        file.current = null; // try again on the next tap
        throw e;
      }));

  useEffect(() => {
    load().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [href]);

  async function save() {
    setError(null);
    setFallback(false);
    try {
      const f = await load();
      // Same test as the button's label (Tailwind `pointer-fine:`), so what it says is what it does.
      const desktop = window.matchMedia?.("(pointer: fine)").matches ?? false;
      if (!desktop && navigator.canShare?.({ files: [f] })) {
        try {
          await navigator.share({ files: [f] });
        } catch (e) {
          const name = (e as Error).name;
          if (name === "AbortError") return; // closed the share sheet
          if (name === "NotAllowedError") return setFallback(true);
          throw e;
        }
        return;
      }
      const url = URL.createObjectURL(f);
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
        <span className="pointer-fine:hidden">Save to Photos</span>
        <span className="hidden pointer-fine:inline">Download image</span>
      </button>
      {fallback ? (
        <p role="status" className="mt-2 text-center text-sm text-zinc-600">
          <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-ink underline underline-offset-2">
            Open the image
          </a>
          , then press and hold it and choose Save to Photos.
        </p>
      ) : null}
      {error ? <p role="alert" className="mt-2 text-center text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
