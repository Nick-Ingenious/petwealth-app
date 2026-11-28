/**
 * Copy the old app's files from S3 into this database (decision 7), after an
 * --apply import has written the file list (legacy-files.json).
 *
 *   AWS_PROFILE=petwealth LEGACY_S3_BUCKET=<bucket> DATABASE_URL=<target> pnpm --filter @petwealth/db legacy:files [--apply] [--manifest <file>]
 *
 * - Pet photos are resized like the portal does (600px JPEG) into pet_photos.
 * - Return QR labels go into shipment_labels, as new returns store theirs.
 * - Report PDFs aren't copied here (too large for the database).
 * - Dry run by default: checks every file exists in S3 and reports; --apply writes.
 * - Safe to rerun: a pet or shipment that already has a photo or label is left
 *   alone, including photos customers uploaded in the new app.
 * - S3 is only read.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { GetObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { fromIni } from "@aws-sdk/credential-providers";
import { eq, inArray } from "drizzle-orm";
import sharp from "sharp";
import { getDb } from "../client";
import * as s from "../schema";
import { Report, type FileToCopy } from "./import";

/** Same size the portal resizes uploads to (apps/portal/.../pet-photo.tsx). */
export const PET_PHOTO_MAX_SIDE = 600;

/** S3 key from a stored value: a bare key, or a CDN / S3 URL. */
export function s3Key(source: string): string {
  const v = source.trim();
  if (!/^https?:\/\//i.test(v)) return v.replace(/^\/+/, "");
  return decodeURIComponent(new URL(v).pathname.replace(/^\/+/, ""));
}

export async function resizePetPhoto(bytes: Buffer): Promise<{ mimeType: string; contentBase64: string }> {
  const out = await sharp(bytes)
    .rotate() // respect the phone's orientation flag
    .resize(PET_PHOTO_MAX_SIDE, PET_PHOTO_MAX_SIDE, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();
  return { mimeType: "image/jpeg", contentBase64: out.toString("base64") };
}

export function labelMimeType(key: string): string {
  const k = key.toLowerCase();
  if (k.endsWith(".pdf")) return "application/pdf";
  if (k.endsWith(".jpg") || k.endsWith(".jpeg")) return "image/jpeg";
  return "image/png";
}

/** Reads one object: its bytes, "exists" for a check only, or null when missing. Injectable for tests. */
export type ObjectReader = (key: string, opts: { bodyNeeded: boolean }) => Promise<Buffer | "exists" | null>;

export function s3Reader(bucket: string, profile?: string): ObjectReader {
  const client = new S3Client({ region: process.env.AWS_REGION ?? "us-east-1", credentials: profile ? fromIni({ profile }) : undefined });
  return async (key, { bodyNeeded }) => {
    try {
      if (!bodyNeeded) {
        await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return "exists";
      }
      const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      return Buffer.from(await res.Body!.transformToByteArray());
    } catch (e) {
      const name = (e as { name?: string }).name;
      if (name === "NoSuchKey" || name === "NotFound") return null;
      throw e;
    }
  };
}

async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]!);
    }),
  );
}

async function idsIn(table: typeof s.pets | typeof s.shipments, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  return new Set((await getDb().select({ id: table.id }).from(table).where(inArray(table.id, ids))).map((r) => r.id));
}

export async function copyFiles(files: FileToCopy[], read: ObjectReader, opts: { apply: boolean; concurrency?: number }): Promise<Report> {
  const report = new Report();
  const db = getDb();
  const photos = files.filter((f) => f.kind === "pet_photo");
  const labels = files.filter((f) => f.kind === "return_label");
  const pdfs = files.filter((f) => f.kind === "report_pdf");
  if (pdfs.length) report.add("report PDFs", "not copied (stay in the old S3 bucket)", pdfs.length);

  const photoIds = photos.map((f) => f.targetId);
  const labelIds = labels.map((f) => f.targetId);
  const petExists = await idsIn(s.pets, photoIds);
  const shipmentExists = await idsIn(s.shipments, labelIds);
  // Rows that already have a file (copied before, or set in the new app) are left alone.
  const havePhoto = new Set(
    photoIds.length ? (await db.select({ id: s.petPhotos.petId }).from(s.petPhotos).where(inArray(s.petPhotos.petId, photoIds))).map((r) => r.id) : [],
  );
  const haveLabel = new Set(
    labelIds.length
      ? (await db.select({ id: s.shipmentLabels.shipmentId }).from(s.shipmentLabels).where(inArray(s.shipmentLabels.shipmentId, labelIds))).map((r) => r.id)
      : [],
  );

  const work = async (f: FileToCopy) => {
    const isPhoto = f.kind === "pet_photo";
    const entity = isPhoto ? "pet photos" : "return labels";
    if (!(isPhoto ? petExists : shipmentExists).has(f.targetId)) return report.skip(entity, "not in this database (import with --apply first)", f.legacyId);
    if ((isPhoto ? havePhoto : haveLabel).has(f.targetId)) return report.add(entity, "already has one (left alone)");
    const key = s3Key(f.source);
    try {
      const got = await read(key, { bodyNeeded: opts.apply });
      if (got === null) return report.skip(entity, "missing in S3", f.legacyId);
      if (!opts.apply || got === "exists") return report.add(entity, "would copy");
      if (isPhoto) {
        const photo = await resizePetPhoto(got);
        await db.transaction(async (tx) => {
          await tx.insert(s.petPhotos).values({ petId: f.targetId, ...photo }).onConflictDoNothing();
          await tx
            .update(s.pets)
            .set({ photoUrl: `/api/pets/${f.targetId}/photo?v=${Date.now().toString(36)}` })
            .where(eq(s.pets.id, f.targetId));
        });
      } else {
        await db
          .insert(s.shipmentLabels)
          .values({ shipmentId: f.targetId, mimeType: labelMimeType(key), contentBase64: got.toString("base64") })
          .onConflictDoNothing();
      }
      report.add(entity, "copied");
    } catch (e) {
      report.skip(entity, `failed: ${(e as Error).message.slice(0, 80)}`, f.legacyId);
    }
  };
  await mapLimit([...photos, ...labels], opts.concurrency ?? 8, work);
  return report;
}

// ── CLI ────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const m = args.indexOf("--manifest");
  const manifestAt = m >= 0 && args[m + 1] ? args[m + 1]! : "legacy-files.json";
  const bucket = process.env.LEGACY_S3_BUCKET;
  if (!bucket) throw new Error("Set LEGACY_S3_BUCKET to the old app's S3 bucket.");
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL to the database the import went into.");
  const files = JSON.parse(readFileSync(manifestAt, "utf8")) as FileToCopy[];
  console.log(`${files.length} files in ${manifestAt}; ${apply ? "copying" : "dry run: checking they exist in S3"}…`);
  const report = await copyFiles(files, s3Reader(bucket, process.env.AWS_PROFILE), { apply });
  report.print(apply ? "Copied:" : "Dry run:");
  if (!apply) console.log("\nNothing was saved. Run again with --apply to copy.");
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
