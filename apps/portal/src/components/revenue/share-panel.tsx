"use client";

import { useState } from "react";
import { Check, Copy, Mail, MessageSquare, Share2 } from "lucide-react";
import { REFERRAL } from "./data";

/** Personal link and code, plus the ways to send it: share sheet, text, email, copy. */
export function SharePanel({ code }: { code: string }) {
  const link = `${REFERRAL.linkBase}${code}`;
  const body = REFERRAL.shareBody(link);
  const [copied, setCopied] = useState<"link" | "code" | null>(null);

  async function copy(what: "link" | "code") {
    try {
      await navigator.clipboard.writeText(what === "link" ? `https://${link}` : code);
    } catch {
      // Clipboard can be blocked (http, iframes); the mockup still shows the confirmation.
    }
    setCopied(what);
    setTimeout(() => setCopied(null), 1800);
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: REFERRAL.shareSubject, text: body });
      } catch {
        // Dismissed.
      }
    } else {
      copy("link");
    }
  }

  const action = "flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-[#F6F1EA] text-[13px] font-semibold text-[#19242B]";

  return (
    <section className="rounded-[24px] bg-white p-5 shadow-[0_6px_14px_rgba(15,23,41,0.04)]">
      <h2 className="text-[17px] font-semibold text-[#19242B]">Your personal link</h2>
      <div className="mt-3 flex h-[52px] items-center gap-2 rounded-[14px] border border-[#D1D3D5] bg-[#FBF8F4] pl-4 pr-1.5">
        <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-[#19242B]">{link}</span>
        <button type="button" onClick={() => copy("link")} className="flex h-10 items-center gap-1.5 rounded-full bg-[#19242B] px-4 text-[13px] font-semibold text-white">
          {copied === "link" ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied === "link" ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="mt-3 flex items-center gap-2 text-[13.5px] text-[#4A5565]">
        Or share your code
        <button type="button" onClick={() => copy("code")} className="rounded-full border-[1.5px] border-dashed border-[#B89FFF] bg-[#EFEAFE] px-3 py-1 text-[13px] font-bold tracking-[0.08em] text-[#5B3FA8]">
          {copied === "code" ? "Copied" : code}
        </button>
      </p>
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        <button type="button" onClick={share} className={action}>
          <Share2 className="size-5" aria-hidden /> Share
        </button>
        <a href={`sms:?&body=${encodeURIComponent(body)}`} className={action}>
          <MessageSquare className="size-5" aria-hidden /> Text
        </a>
        <a href={`mailto:?subject=${encodeURIComponent(REFERRAL.shareSubject)}&body=${encodeURIComponent(body)}`} className={action}>
          <Mail className="size-5" aria-hidden /> Email
        </a>
      </div>
      <details className="mt-4 rounded-2xl bg-[#FBF8F4] px-4 py-3 text-[13px] text-[#4A5565]">
        <summary className="cursor-pointer font-semibold text-[#19242B]">Preview the message</summary>
        <p className="mt-2 leading-5">{body}</p>
      </details>
    </section>
  );
}
