"use client";

import { useRef, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";

/**
 * Refer a friend's code with Copy, and a Share button that opens the phone's share sheet (or copies
 * the whole message where there isn't one).
 */
export function ReferralShare({ code, message, ready }: { code: string; message: string; ready: boolean }) {
  const [copied, setCopied] = useState<"code" | "message" | "select" | null>(null);
  const codeRef = useRef<HTMLSpanElement>(null);
  const copy = async (text: string, what: "code" | "message") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Clipboard blocked: select the code so it can be copied by hand.
      const range = document.createRange();
      if (codeRef.current) range.selectNodeContents(codeRef.current);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
      setCopied("select");
    }
  };
  const share = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: message });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    await copy(message, "message");
  };

  return (
    <>
      <div className="mt-4 flex items-center gap-3 rounded-full bg-white py-1.5 pl-6 pr-1.5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
        <span className="min-w-0 flex-1">
          <span className="block text-[11.5px] font-semibold tracking-[0.08em] text-[#4A5565]">YOUR CODE</span>
          <span ref={codeRef} className="block select-all truncate text-[19px] font-bold tracking-[0.04em]">
            {code}
          </span>
        </span>
        <button
          type="button"
          disabled={!ready}
          onClick={() => void copy(code, "code")}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold disabled:opacity-40 ${copied === "code" ? "bg-[#2FA866]/15 text-[#1E7A48]" : "bg-[#0E4655]/[0.08] text-[#0E4655]"}`}
        >
          {copied === "code" ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied === "code" ? "Copied" : "Copy"}
        </button>
      </div>
      {copied === "select" ? <p className="mt-2 pl-6 text-[13px] text-[#4A5565]">Your code is selected. Copy it from here.</p> : null}
      {ready ? (
        <button
          type="button"
          onClick={() => void share()}
          className="mt-4 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[#0E4655] text-[16px] font-semibold text-white hover:bg-[#0B3A47]"
        >
          <Share2 className="size-5" />
          {copied === "message" ? "Message copied, paste it to a friend" : "Share my code"}
        </button>
      ) : (
        <p className="mt-3 text-[13.5px] leading-5 text-[#4A5565]">Your code is almost ready. Refresh in a minute to share it.</p>
      )}
    </>
  );
}
