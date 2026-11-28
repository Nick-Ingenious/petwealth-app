/** `YYYY-MM-DD` → "Nov 1, 2026". Formatted in UTC so a date-only value never shifts a day in US time zones. */
const dateOnlyFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export const formatDateOnly = (d: string | null | undefined) => (d ? dateOnlyFmt.format(new Date(`${d}T00:00:00Z`)) : "–");

export const batchRef = (n: number | null) => `Batch ${n ?? "?"}`;

export const KIT_FILE_FORMATS = {
  csv: { label: "CSV", description: "Kit IDs, QR links, lot and dates", type: "text/csv; charset=utf-8" },
  pdf: { label: "Label sheet (PDF)", description: "QR code, barcode and ID, 6 per A4 page", type: "application/pdf" },
  zip: { label: "QR images (ZIP)", description: "One SVG and one PNG per kit", type: "application/zip" },
} as const;
export type KitFileFormat = keyof typeof KIT_FILE_FORMATS;
