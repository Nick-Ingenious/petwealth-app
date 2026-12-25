/**
 * Records on a pet's profile: certifications, shot records and other paperwork, as a PDF or a photo.
 * Shared by the API (which enforces it), the web portal and the mobile app.
 */
import { z } from "zod";

export const PET_RECORD_KINDS = ["certification", "shot_record", "vet_record", "registration", "insurance", "other"] as const;
export type PetRecordKind = (typeof PET_RECORD_KINDS)[number];

export const PET_RECORD_KIND_LABEL: Record<PetRecordKind, string> = {
  certification: "Certification",
  shot_record: "Shot record",
  vet_record: "Vet record",
  registration: "Registration",
  insurance: "Insurance",
  other: "Other",
};

export const PET_RECORD_TITLE_MAX = 80;
/** Enough for years of paperwork, low enough that nobody uses the profile as a file store. */
export const PET_RECORDS_MAX = 50;
/** 3 MB. As base64 that is 4 MB, under the 4.5 MB our host accepts in one request. */
export const PET_DOCUMENT_MAX_BYTES = 3 * 1024 * 1024;
export const PET_DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;

/** The file's size, from the length of its base64. */
export function dataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return Math.floor((base64.length * 3) / 4) - (base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0);
}

/** A PDF or photo as a data URL. The API also checks that the content is what the type says. */
export const petDocumentSchema = z
  .string({ error: "Choose a PDF or a photo." })
  .regex(/^data:(application\/pdf|image\/(jpeg|png|webp));base64,[A-Za-z0-9+/]+={0,2}$/, "Choose a PDF or a photo.")
  .refine((v) => dataUrlBytes(v) <= PET_DOCUMENT_MAX_BYTES, "That file is over 3 MB. Try a smaller one, or take a photo of it.");

export const petRecordSchema = z.object({
  kind: z.enum(PET_RECORD_KINDS, { error: "Pick what kind of record this is." }),
  title: z.string().trim().max(PET_RECORD_TITLE_MAX, `Keep the name under ${PET_RECORD_TITLE_MAX} characters.`).nullish(),
  document: petDocumentSchema,
});

const EXTENSION: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** A download name made from the record's own title, so it is always safe to put in a header. */
export function petRecordFileName(title: string, mimeType: string): string {
  const base = title.replace(/[^A-Za-z0-9 _-]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60);
  return `${base || "record"}.${EXTENSION[mimeType] ?? "bin"}`;
}
