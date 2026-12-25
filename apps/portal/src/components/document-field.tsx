"use client";

import { useRef, useState } from "react";
import { FileText, Loader2, Paperclip, X } from "lucide-react";
import { PET_DOCUMENT_MAX_BYTES, petDocumentSchema } from "@petwealth/domain";
import { resizePhoto } from "@/lib/resize-photo";

/** A chosen file, held in the form and saved with it. */
export interface ChosenDocument {
  name: string;
  dataUrl: string;
}

/** Sharp enough to read a certificate's small print. */
const PAGE_SIDE = 1800;

const readPdf = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(`data:application/pdf;base64,${String(reader.result).split(",")[1] ?? ""}`);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** Choose one PDF or photo. Photos are made smaller here; PDFs are sent as they are. */
export function DocumentField({ value, onChange, label }: { value: ChosenDocument | null; onChange: (doc: ChosenDocument | null) => void; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    if (!pdf && !file.type.startsWith("image/")) return setError("Choose a PDF or a photo.");
    if (pdf && file.size > PET_DOCUMENT_MAX_BYTES) return setError("That file is over 3 MB. Try a smaller one, or take a photo of it.");
    setWorking(true);
    try {
      const checked = petDocumentSchema.safeParse(pdf ? await readPdf(file) : await resizePhoto(file, PAGE_SIDE, 0.8));
      if (checked.success) onChange({ name: file.name, dataUrl: checked.data });
      else setError(checked.error.issues[0]!.message);
    } catch {
      setError("We could not read that file. Try another one.");
    } finally {
      setWorking(false);
    }
  };

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="application/pdf,image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          e.target.value = ""; // so the same file can be picked again
        }}
      />
      {value ? (
        <div className="flex items-center gap-3 rounded-[20px] border border-[#19242B]/15 p-2 pl-4 text-[#19242B]">
          <FileText className="size-5 shrink-0 text-[#4A5565]" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold">{value.name}</span>
          <button type="button" aria-label={`Remove ${value.name}`} onClick={() => onChange(null)} className="flex size-11 shrink-0 items-center justify-center rounded-full text-[#4A5565] hover:bg-[#19242B]/5">
            <X className="size-5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={working}
          onClick={() => input.current?.click()}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[20px] border border-dashed border-[#19242B]/30 text-[14.5px] font-semibold text-[#19242B] hover:border-[#19242B]/50"
        >
          {working ? <Loader2 className="size-5 animate-spin" /> : <Paperclip className="size-5" />}
          {working ? "Adding file" : label}
        </button>
      )}
      {error ? (
        <p role="alert" className="mt-2 text-[14px] text-[#B4440F]">
          {error}
        </p>
      ) : value ? null : (
        <p className="mt-1.5 text-[13.5px] text-[#4A5565]">A PDF or photo, up to 3 MB. Only you can open it.</p>
      )}
    </div>
  );
}
