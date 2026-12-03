/**
 * Files for the kit manufacturer, built from one batch of generated kit IDs:
 *   - CSV: one row per kit (ID, species, test, QR URL, lot, dates)
 *   - PDF: printable label sheet (QR code, Code 128 barcode, kit ID)
 *   - ZIP: one QR image per kit, as SVG (scales to any size) and PNG
 *
 * QR codes and barcodes are drawn as vector shapes in the PDF, so a 5,000-kit
 * sheet stays a few MB and prints sharp at any size.
 */
import bwipjs from "bwip-js/node";
import { strToU8, zipSync, type Zippable } from "fflate";
import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { crc32, deflateSync } from "node:zlib";
import { PANEL_LABEL, SPECIES_LABEL, kitDisplayName, type Panel, type Species } from "@petwealth/domain";

export interface KitBatchInfo {
  number: number;
  species: Species;
  panel: Panel;
  lotNumber: string | null;
  /** `YYYY-MM-DD` */
  mfgDate: string | null;
}

export interface KitFileRow {
  code: string;
  qrUrl: string;
}

/** Expiry is one year after manufacture, as in the old app. */
export function kitExpiryDate(mfgDate: string | null): string | null {
  if (!mfgDate) return null;
  const [y, m, d] = mfgDate.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y + 1, m - 1, d));
  // 29 Feb + 1 year rolls into 1 Mar; keep it on 28 Feb.
  if (date.getUTCMonth() !== m - 1) date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}

const csvCell = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export function buildKitCsv(batch: KitBatchInfo, rows: KitFileRow[]): string {
  // The manufacturer's file keeps its own columns ("Canine", "Fecal").
  const species = SPECIES_LABEL[batch.species].adjective;
  const test = PANEL_LABEL[batch.panel];
  const header = ["Kit ID", "Species", "Test", "QR URL", "LOT Number", "Manufacturing Date", "Expiry Date", "Batch"];
  const expiry = kitExpiryDate(batch.mfgDate);
  const lines = rows.map((r) =>
    [r.code, species, test, r.qrUrl, batch.lotNumber, batch.mfgDate, expiry, batch.number].map(csvCell).join(","),
  );
  // BOM so Excel opens it as UTF-8; CRLF line endings per RFC 4180.
  return `﻿${[header.map(csvCell).join(","), ...lines].join("\r\n")}\r\n`;
}

// ── PDF label sheet ────────────────────────────────────────────────────
const A4 = { w: 595.28, h: 841.89 };
export const LABELS_PER_ROW = 3;
export const LABEL_ROWS_PER_PAGE = 2;
export const LABELS_PER_PAGE = LABELS_PER_ROW * LABEL_ROWS_PER_PAGE;

/** QR modules as horizontal runs, so each run is one rectangle (far fewer PDF operators than one per module). */
function qrRuns(text: string): { size: number; runs: { x: number; y: number; len: number }[] } {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  const runs: { x: number; y: number; len: number }[] = [];
  for (let y = 0; y < size; y++) {
    let start = -1;
    for (let x = 0; x <= size; x++) {
      const dark = x < size && qr.modules.get(y, x);
      if (dark && start < 0) start = x;
      if (!dark && start >= 0) {
        runs.push({ x: start, y, len: x - start });
        start = -1;
      }
    }
  }
  return { size, runs };
}

const black = rgb(0, 0, 0);

/**
 * Rectangles are written as raw PDF operators (`x y w h re`) into a string,
 * one content stream per page. pdf-lib's drawRectangle builds several objects
 * per call, which runs out of memory at ~2.5 million rectangles (5,000 labels).
 */
const n = (v: number) => (Math.round(v * 100) / 100).toString();
const rect = (x: number, y: number, w: number, h: number) => `${n(x)} ${n(y)} ${n(w)} ${n(h)} re\n`;

function qrOps(text: string, left: number, top: number, width: number): string {
  const { size, runs } = qrRuns(text);
  const m = width / size;
  let ops = "";
  for (const r of runs) ops += rect(left + r.x * m, top - (r.y + 1) * m, r.len * m, m);
  return ops;
}

/** Code 128 as vector bars. `sbs` alternates bar, space, bar… widths in modules. */
function barcodeOps(text: string, left: number, bottom: number, width: number, height: number): string {
  const [linear] = bwipjs.raw("code128", text, "");
  if (!linear || !("sbs" in linear)) throw new Error(`Couldn't build a barcode for ${text}`);
  const { sbs } = linear;
  const m = width / sbs.reduce((a, b) => a + b, 0);
  let ops = "";
  let x = left;
  sbs.forEach((w, i) => {
    if (i % 2 === 0) ops += rect(x, bottom, w * m, height);
    x += w * m;
  });
  return ops;
}

/** Appends black-filled rectangles to a page as its own compressed content stream. */
function fillRects(pdf: PDFDocument, page: PDFPage, rects: string) {
  if (!rects) return;
  const stream = pdf.context.flateStream(`q\n0 g\n${rects}f\nQ\n`);
  page.node.addContentStream(pdf.context.register(stream));
}

export async function buildKitLabelPdf(batch: KitBatchInfo, rows: KitFileRow[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Petwealth kit labels, batch ${batch.number}`);
  pdf.setCreator("Petwealth admin");
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const name = kitDisplayName(batch.species, batch.panel);

  const margin = 36;
  const cellW = (A4.w - margin * 2) / LABELS_PER_ROW;
  const cellH = (A4.h - margin * 2) / LABEL_ROWS_PER_PAGE;
  const qrW = 132;
  const barW = 150;
  const barH = 36;

  const idSize = 13;
  const nameSize = 8;
  const nameWidth = regular.widthOfTextAtSize(name, nameSize);
  for (let start = 0; start < rows.length; start += LABELS_PER_PAGE) {
    const page = pdf.addPage([A4.w, A4.h]);
    let rects = "";
    rows.slice(start, start + LABELS_PER_PAGE).forEach((row, slot) => {
      const col = slot % LABELS_PER_ROW;
      const r = Math.floor(slot / LABELS_PER_ROW);
      const cx = margin + col * cellW + cellW / 2;
      const top = A4.h - margin - r * cellH - 24;

      rects += qrOps(row.qrUrl, cx - qrW / 2, top, qrW);
      rects += barcodeOps(row.code, cx - barW / 2, top - qrW - 48 - barH, barW, barH);
      page.drawText(row.code, { x: cx - bold.widthOfTextAtSize(row.code, idSize) / 2, y: top - qrW - 22, size: idSize, font: bold, color: black });
      page.drawText(name, { x: cx - nameWidth / 2, y: top - qrW - 36, size: nameSize, font: regular, color: black });
    });
    fillRects(pdf, page, rects);
  }
  if (!rows.length) pdf.addPage([A4.w, A4.h]);
  return pdf.save();
}

// ── ZIP of QR images ───────────────────────────────────────────────────
/** PNGs are at least this wide (a whole number of pixels per QR module, so edges stay sharp). */
export const QR_PNG_MIN_WIDTH = 600;
const QR_MARGIN = 2;

function pngChunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Renders the QR grid as a 1-bit grayscale PNG. QR images are two colours, so
 * 1 bit per pixel keeps 5,000 of them to a few MB, and encoding is a few
 * seconds (the qrcode package's PNG encoder took about a minute).
 */
function qrPng(text: string): Uint8Array {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  const scale = Math.ceil(QR_PNG_MIN_WIDTH / (size + QR_MARGIN * 2));
  const px = (size + QR_MARGIN * 2) * scale;
  const stride = Math.ceil(px / 8) + 1; // +1: filter byte per row
  const raw = Buffer.alloc(stride * px, 0xff);
  for (let y = 0; y < px; y++) raw[y * stride] = 0; // filter: none
  // Build one pixel row per QR module row, then copy it `scale` times.
  for (let my = 0; my < size; my++) {
    const first = (my + QR_MARGIN) * scale * stride;
    for (let mx = 0; mx < size; mx++) {
      if (!qr.modules.get(my, mx)) continue;
      for (let x = (mx + QR_MARGIN) * scale, end = x + scale; x < end; x++) raw[first + 1 + (x >> 3)]! &= ~(0x80 >> (x & 7));
    }
    for (let dy = 1; dy < scale; dy++) raw.copy(raw, first + dy * stride, first, first + stride);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(px, 0);
  header.writeUInt32BE(px, 4);
  header[8] = 1; // bit depth
  header[9] = 0; // grayscale
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", new Uint8Array()),
  ]);
}

export async function buildKitQrZip(rows: KitFileRow[]): Promise<Uint8Array> {
  const files: Zippable = {};
  for (const r of rows) {
    const svg = await QRCode.toString(r.qrUrl, { type: "svg", errorCorrectionLevel: "M", margin: QR_MARGIN });
    files[`svg/${r.code}.svg`] = strToU8(svg);
    // PNGs are already compressed; storing them avoids wasted CPU.
    files[`png/${r.code}.png`] = [qrPng(r.qrUrl), { level: 0 }];
  }
  return zipSync(files, { level: 6 });
}
