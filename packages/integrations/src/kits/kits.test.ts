import jsQR from "jsqr";
import { unzipSync, strFromU8 } from "fflate";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { buildKitCsv, buildKitLabelPdf, buildKitQrZip, kitExpiryDate, LABELS_PER_PAGE, QR_PNG_MIN_WIDTH, type KitBatchInfo, type KitFileRow } from "./index";

const batch: KitBatchInfo = { number: 12, species: "dog", panel: "fecal", lotNumber: "LOT-26-11", mfgDate: "2026-11-01" };
const rows = (n: number): KitFileRow[] =>
  Array.from({ length: n }, (_, i) => {
    const code = `CFEC-500-${String(i).padStart(3, "0")}`;
    return { code, qrUrl: `https://app.petwealth.com/activate?kit_id=${code}` };
  });

describe("kit manufacturer files", () => {
  it("adds one year for expiry, keeping 29 Feb on 28 Feb", () => {
    expect(kitExpiryDate("2026-11-01")).toBe("2027-11-01");
    expect(kitExpiryDate("2028-02-29")).toBe("2029-02-28");
    expect(kitExpiryDate(null)).toBeNull();
  });

  it("writes a CSV the manufacturer can open in Excel", () => {
    const csv = buildKitCsv(batch, rows(2));
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).trimEnd().split("\r\n");
    expect(lines[0]).toBe('"Kit ID","Species","Test","QR URL","LOT Number","Manufacturing Date","Expiry Date","Batch"');
    expect(lines[1]).toBe(
      '"CFEC-500-000","Canine","Fecal","https://app.petwealth.com/activate?kit_id=CFEC-500-000","LOT-26-11","2026-11-01","2027-11-01","12"',
    );
    expect(lines).toHaveLength(3);
    expect(buildKitCsv({ ...batch, lotNumber: null, mfgDate: null }, rows(1))).toContain('"",""');
  });

  it("lays out the label PDF six to a page", async () => {
    const pdf = await PDFDocument.load(await buildKitLabelPdf(batch, rows(7)));
    expect(LABELS_PER_PAGE).toBe(6);
    expect(pdf.getPageCount()).toBe(2);
    expect(pdf.getTitle()).toBe("Petwealth kit labels, batch 12");
  });

  it("zips an SVG and a PNG per kit, and the PNG scans to the kit's URL", async () => {
    const files = unzipSync(await buildKitQrZip(rows(2)));
    expect(Object.keys(files).sort()).toEqual(["png/CFEC-500-000.png", "png/CFEC-500-001.png", "svg/CFEC-500-000.svg", "svg/CFEC-500-001.svg"]);
    expect(strFromU8(files["svg/CFEC-500-001.svg"]!)).toMatch(/^<svg/);

    const { data, info } = await sharp(files["png/CFEC-500-001.png"]!).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect(info.width).toBeGreaterThanOrEqual(QR_PNG_MIN_WIDTH);
    const decoded = jsQR(new Uint8ClampedArray(data), info.width, info.height);
    expect(decoded?.data).toBe("https://app.petwealth.com/activate?kit_id=CFEC-500-001");
  });

  it("keeps a full 5,000-kit batch small enough to download", async () => {
    const big = rows(5000).map((r, i) => ({ ...r, code: `CFEC-${String(500 + Math.floor(i / 1000))}-${String(i % 1000).padStart(3, "0")}` }));
    const pdf = await buildKitLabelPdf(batch, big);
    const zip = await buildKitQrZip(big);
    const csv = buildKitCsv(batch, big);
    console.info(`5,000 kits: PDF ${(pdf.length / 1e6).toFixed(1)} MB, ZIP ${(zip.length / 1e6).toFixed(1)} MB, CSV ${(csv.length / 1e6).toFixed(2)} MB`);
    expect(pdf.length).toBeLessThan(40e6);
  }, 120_000);
});
