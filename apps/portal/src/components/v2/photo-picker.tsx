"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { AiPortrait, StyledPhoto, type Look } from "./ai-portrait";

/**
 * Pet photo for the add and edit forms. Picking a file previews it right away (in the mockup it
 * isn't uploaded). A custom photo can be swapped back for the picture we draw from the breed.
 */
export function PhotoPicker({ name, initial, photo }: { name?: string; initial?: string; photo?: string | null }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  /** A new photo opens the AI portrait step; the chosen look (or null for the original) applies after. */
  const [aiOpen, setAiOpen] = useState(false);
  const [look, setLook] = useState<Look | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  const shown = preview ?? (removed ? null : photo ?? null);

  return (
    <div>
    <div className="flex items-center gap-5">
      <button
        type="button"
        onClick={() => input.current?.click()}
        aria-label={shown ? "Change photo" : "Add a photo"}
        className="relative size-28 shrink-0 rounded-full bg-gradient-to-br from-[#E9DFFF] to-[#CAB3FF] text-[#19242B] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#CAB3FF]/60"
      >
        {shown && preview && look ? (
          <span className="absolute inset-0">
            <StyledPhoto src={preview} look={look} className="size-full" />
          </span>
        ) : shown ? (
          <Image src={shown} alt="" fill sizes="112px" unoptimized={Boolean(preview)} className="rounded-full object-cover" />
        ) : name ? (
          <span className="absolute inset-0 flex items-center justify-center font-display text-[46px]">{name[0]}</span>
        ) : (
          <span className="absolute inset-0 flex flex-col items-center justify-center">
            <Camera className="size-6" />
            <span className="mt-1 text-[12px] font-semibold">Add photo</span>
          </span>
        )}
        {shown || name ? (
          <span className="absolute -bottom-0.5 -right-0.5 flex size-9 items-center justify-center rounded-full border-[3px] border-[#F8F2EA] bg-[#0E4655] text-white">
            <Camera className="size-4" />
          </span>
        ) : null}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            setPreview(URL.createObjectURL(f));
            setLook(null);
            setAiOpen(true);
          }
        }}
      />
      <div className="min-w-0">
        <button type="button" onClick={() => input.current?.click()} className="text-[15.5px] font-semibold text-[#0E4655]">
          {shown ? "Change photo" : "Add a photo"}
        </button>
        <p className="mt-1 text-[13.5px] leading-5 text-[#4A5565]">
          {shown ? "Square photos of their face work best." : "No photo handy? We'll draw one from the breed. You can change it any time."}
        </p>
        {preview && look && !aiOpen ? (
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px]">
            <span className="rounded-full bg-[#F3ECE3] px-2.5 py-0.5 text-[12.5px] font-semibold text-[#4A5565]">AI-styled</span>
            <button type="button" onClick={() => setLook(null)} className="font-semibold text-[#4A5565] underline underline-offset-2">
              Switch back to original
            </button>
          </p>
        ) : null}
        {preview && !look && !aiOpen ? (
          <button type="button" onClick={() => setAiOpen(true)} className="mt-2 block text-[13.5px] font-semibold text-[#0E4655]">
            Make it a portrait with AI
          </button>
        ) : null}
        {shown ? (
          <button
            type="button"
            onClick={() => {
              setPreview(null);
              setRemoved(true);
              setLook(null);
              setAiOpen(false);
            }}
            className="mt-2 text-[13.5px] font-semibold text-[#4A5565] underline underline-offset-2"
          >
            Use the breed picture instead
          </button>
        ) : null}
      </div>
    </div>
    {preview && aiOpen ? (
      <AiPortrait
        src={preview}
        name={name}
        onUse={(l) => {
          setLook(l);
          setAiOpen(false);
        }}
      />
    ) : null}
    </div>
  );
}
