/**
 * Records on a pet's profile: certifications, shot records and other paperwork.
 *
 * Private to the pet's owner: every read and write is scoped to `ctx.customerId`, and the files are
 * only served through getMyPetRecordFile. Shots logged with a document (services/plan.ts) save it
 * here too, so all of a pet's paperwork is in one place.
 */
import { PET_RECORDS_MAX, PET_RECORD_KIND_LABEL, dataUrlBytes, petDocumentSchema, petRecordFileName, petRecordSchema, type PetRecordKind } from "@petwealth/domain";
import { and, desc, eq, getDb, schema as s, type DbOrTx } from "@petwealth/db";
import type { CustomerContext } from "../context";
import { conflict, invalid, notFound } from "../errors";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PetRecord {
  id: string;
  kind: PetRecordKind;
  title: string;
  mimeType: string;
  sizeBytes: number;
  /** Where the file is served, to the pet's owner only. */
  url: string;
  /** Attached to a shot on the pet's log, and deleted with it. */
  onLog: boolean;
  createdAt: Date;
}

export const petRecordUrl = (id: string) => `/api/pet-records/${id}/file`;

export interface PetDocument {
  mimeType: string;
  contentBase64: string;
  sizeBytes: number;
}

/** What each kind of file starts with. The type in a data URL is only the sender's word for it. */
function looksLike(mimeType: string, head: Buffer): boolean {
  switch (mimeType) {
    case "application/pdf":
      // Some PDFs have a few stray bytes before the header.
      return head.includes("%PDF-");
    case "image/jpeg":
      return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    case "image/png":
      return head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case "image/webp":
      return head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP";
    default:
      return false;
  }
}

/** Check an uploaded data URL: a PDF or photo, small enough, and really that kind of file. */
export function readDocument(input: unknown): PetDocument {
  const dataUrl = petDocumentSchema.parse(input);
  const mimeType = dataUrl.slice(5, dataUrl.indexOf(";"));
  const contentBase64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  if (!looksLike(mimeType, Buffer.from(contentBase64.slice(0, 1368), "base64"))) throw invalid("We couldn't read that file. Choose a PDF or a photo.");
  return { mimeType, contentBase64, sizeBytes: dataUrlBytes(dataUrl) };
}

/** Save a record and its file. The caller has checked that the pet is the customer's. */
export async function saveRecord(tx: DbOrTx, r: { customerId: string; petId: string; logId?: string; kind: PetRecordKind; title: string; document: PetDocument }): Promise<PetRecord> {
  if ((await tx.$count(s.petRecords, eq(s.petRecords.petId, r.petId))) >= PET_RECORDS_MAX) {
    throw conflict(`You can keep ${PET_RECORDS_MAX} records per pet. Remove one you no longer need first.`);
  }
  const [row] = await tx
    .insert(s.petRecords)
    .values({ customerId: r.customerId, petId: r.petId, logId: r.logId ?? null, kind: r.kind, title: r.title, mimeType: r.document.mimeType, sizeBytes: r.document.sizeBytes })
    .returning();
  await tx.insert(s.petRecordFiles).values({ recordId: row!.id, contentBase64: r.document.contentBase64 });
  return present(row!);
}

const present = (r: typeof s.petRecords.$inferSelect): PetRecord => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  mimeType: r.mimeType,
  sizeBytes: r.sizeBytes,
  url: petRecordUrl(r.id),
  onLog: r.logId !== null,
  createdAt: r.createdAt,
});

async function ownPetId(ctx: CustomerContext, petId: unknown): Promise<string> {
  if (typeof petId !== "string" || !UUID.test(petId)) throw notFound("Pet");
  const pet = await getDb().query.pets.findFirst({ where: and(eq(s.pets.id, petId), eq(s.pets.customerId, ctx.customerId)), columns: { id: true } });
  if (!pet) throw notFound("Pet");
  return pet.id;
}

/** A pet's records, newest first. */
export async function listMyPetRecords(ctx: CustomerContext, petId: unknown): Promise<PetRecord[]> {
  const id = await ownPetId(ctx, petId);
  const rows = await getDb().select().from(s.petRecords).where(eq(s.petRecords.petId, id)).orderBy(desc(s.petRecords.createdAt));
  return rows.map(present);
}

/** Add a record to a pet's profile. Without a name it goes by its kind ("Certification"). */
export async function addMyPetRecord(ctx: CustomerContext, petId: unknown, input: unknown): Promise<PetRecord> {
  const id = await ownPetId(ctx, petId);
  const data = petRecordSchema.parse(input);
  const document = readDocument(data.document);
  return getDb().transaction((tx) => saveRecord(tx, { customerId: ctx.customerId, petId: id, kind: data.kind, title: data.title || PET_RECORD_KIND_LABEL[data.kind], document }));
}

/** Delete a record and its file. A shot it was attached to stays on the log. */
export async function deleteMyPetRecord(ctx: CustomerContext, id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) throw notFound("Record");
  const gone = await getDb()
    .delete(s.petRecords)
    .where(and(eq(s.petRecords.id, id), eq(s.petRecords.customerId, ctx.customerId)))
    .returning({ id: s.petRecords.id });
  if (!gone.length) throw notFound("Record");
  return { ok: true as const };
}

/** A record's file, for the pet's owner only. */
export async function getMyPetRecordFile(ctx: CustomerContext, id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) throw notFound("Record");
  const [row] = await getDb()
    .select({ title: s.petRecords.title, mimeType: s.petRecords.mimeType, contentBase64: s.petRecordFiles.contentBase64 })
    .from(s.petRecords)
    .innerJoin(s.petRecordFiles, eq(s.petRecordFiles.recordId, s.petRecords.id))
    .where(and(eq(s.petRecords.id, id), eq(s.petRecords.customerId, ctx.customerId)));
  if (!row) throw notFound("Record");
  return { mimeType: row.mimeType, fileName: petRecordFileName(row.title, row.mimeType), content: Buffer.from(row.contentBase64, "base64") };
}
