"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

export type Look = "sky" | "portrait";

const LOOKS: { id: Look; label: string; sub: string }[] = [
  { id: "sky", label: "Sky gaze", sub: "Looking up at a soft evening sky" },
  { id: "portrait", label: "Portrait", sub: "Facing you, on a soft plain background" },
];

const TRIES = 3;

/**
 * Mockup of the AI-styled pet photo. No AI runs here: the look is a light and color treatment on
 * the photo itself, so the flow can be reviewed. The real version sends the photo to an image model.
 */
export function StyledPhoto({ src, look, className = "" }: { src: string; look: Look; className?: string }) {
  return (
    <span
      className={`relative block overflow-hidden rounded-full ${className}`}
      style={{ background: look === "sky" ? "linear-gradient(180deg,#7F95A8 0%,#B9B2A8 55%,#E8B488 100%)" : "radial-gradient(circle at 50% 40%,#F8F2EA 0%,#E7DCCF 70%,#D6C8B8 100%)" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className="absolute inset-0 size-full object-cover"
        style={{
          filter: look === "sky" ? "saturate(0.85) contrast(1.08) brightness(1.02) sepia(0.12)" : "saturate(0.92) contrast(1.05) brightness(1.04)",
          mixBlendMode: look === "sky" ? "multiply" : "normal",
        }}
      />
      <span
        className="absolute inset-0"
        style={{
          background:
            look === "sky"
              ? "linear-gradient(180deg,rgba(25,36,43,0.22) 0%,rgba(25,36,43,0) 45%,rgba(232,180,136,0.42) 100%)"
              : "radial-gradient(circle at 50% 42%,rgba(248,242,234,0) 55%,rgba(214,200,184,0.55) 100%)",
        }}
      />
    </span>
  );
}

/**
 * After a new photo is picked: choose a look, make it, compare with the original, then use it,
 * try again (3 tries) or keep the original.
 */
export function AiPortrait({ src, name, onUse }: { src: string; name?: string; onUse: (look: Look | null) => void }) {
  const [look, setLook] = useState<Look>("sky");
  const [stage, setStage] = useState<"choose" | "making" | "done">("choose");
  const [tries, setTries] = useState(0);
  const who = name ? `${name}'s` : "your pet's";

  useEffect(() => {
    if (stage !== "making") return;
    const t = setTimeout(() => setStage("done"), 1600);
    return () => clearTimeout(t);
  }, [stage]);

  const make = () => {
    setTries((n) => n + 1);
    setStage("making");
  };

  return (
    <section className="mt-5 rounded-[24px] bg-white p-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]" aria-live="polite">
      <div className="flex items-center gap-2">
        <Sparkles className="size-5 text-[#0E4655]" />
        <h3 className="text-[17px] font-bold">Make it a portrait</h3>
      </div>
      <p className="mt-1 text-[14px] leading-[21px] text-[#4A5565]">
        AI cleans up the background and lighting. We ask it to keep {who} face, coat and markings true to life.
      </p>

      {stage === "choose" ? (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Look">
            {LOOKS.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={look === l.id}
                onClick={() => setLook(l.id)}
                className={`flex flex-col items-center gap-2 rounded-[20px] p-3 text-center ring-1 ${look === l.id ? "bg-[#0E4655]/[0.06] ring-2 ring-[#0E4655]" : "ring-[#19242B]/10"}`}
              >
                <StyledPhoto src={src} look={l.id} className="size-20" />
                <span className="text-[14.5px] font-semibold">{l.label}</span>
                <span className="text-[12.5px] leading-[17px] text-[#4A5565]">{l.sub}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={make} className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#19242B] text-[15.5px] font-semibold text-white">
            <Sparkles className="size-4" />
            Make it a portrait
          </button>
          <button type="button" onClick={() => onUse(null)} className="mt-1 min-h-11 w-full text-[14.5px] font-semibold text-[#4A5565]">
            Keep my original
          </button>
        </>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 text-center">
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="Your photo" className="mx-auto size-28 rounded-full object-cover" />
              <figcaption className="mt-2 text-[13px] font-semibold text-[#4A5565]">Your photo</figcaption>
            </figure>
            <figure>
              {stage === "making" ? (
                <span className="mx-auto flex size-28 animate-pulse items-center justify-center rounded-full bg-gradient-to-br from-[#E9DFFF] to-[#F3ECE3]">
                  <Sparkles className="size-6 text-[#0E4655]" />
                </span>
              ) : (
                <StyledPhoto src={src} look={look} className="mx-auto size-28" />
              )}
              <figcaption className="mt-2 text-[13px] font-semibold text-[#4A5565]">{stage === "making" ? "Styling the photo" : "AI-styled"}</figcaption>
            </figure>
          </div>
          {stage === "done" ? (
            <>
              <button type="button" onClick={() => onUse(look)} className="mt-5 flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#19242B] text-[15.5px] font-semibold text-white">
                Use this
              </button>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={tries >= TRIES}
                  onClick={make}
                  className="min-h-11 rounded-full text-[14.5px] font-semibold text-[#0E4655] ring-1 ring-[#19242B]/10 disabled:text-[#4A5565]/60"
                >
                  {tries >= TRIES ? "No tries left" : `Try again (${TRIES - tries} left)`}
                </button>
                <button type="button" onClick={() => onUse(null)} className="min-h-11 rounded-full text-[14.5px] font-semibold text-[#4A5565] ring-1 ring-[#19242B]/10">
                  Keep my original
                </button>
              </div>
              <button type="button" onClick={() => setStage("choose")} className="mt-2 min-h-11 w-full text-[13.5px] font-semibold text-[#4A5565] underline underline-offset-2">
                Pick a different look
              </button>
            </>
          ) : null}
        </>
      )}
      <p className="mt-3 text-[12.5px] leading-[18px] text-[#4A5565]">
        To make this, your photo is sent to our AI partner. We keep your original either way.
      </p>
      <p className="mt-2 rounded-[12px] bg-[#F3ECE3] px-3 py-2 text-[12.5px] leading-[18px] text-[#4A5565]">
        Mockup: no AI runs here. The styled picture is a light and color treatment on your photo to show the flow.
      </p>
    </section>
  );
}
