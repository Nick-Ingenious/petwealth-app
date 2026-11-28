# Kit ID generation

Staff create kit IDs in the admin (**Kit IDs** in the sidebar), download the files and send them to the manufacturer, who prints the QR code and ID on each tube. It replaces the old app's "Generate Kits" dialog in the logistics dashboard (`petwell-logistic-fe` → `POST /kits/add-kits` in `petwell-backend`).

## Who can do it
- **Generate:** the `kits.generate` permission ("Generate kit IDs for printing"). Super Admins have it. On a fresh seed Managers have it too; in production, grant it to other roles on the Permissions page.
- **View batches and download files:** `kits.view`.

## Kit ID format
`CFEC-500-012`: species letter (`C` canine, `F` feline), test (`FEC`, `ORA`, `RES`), then a 6-digit serial split 3-3. The serial is a counter per species and test, not a lot number.

- Each of the six kit types has its own Postgres sequence (`kit_serial_cfec`, `kit_serial_ffec`, …).
- **New IDs start at 500-000.** The old app counted from 000-001 and has printed about 30,000 kits in total, so the two apps can never hand out the same ID, even while both are running. The sequences stop at 999-999 (500,000 IDs per kit type).
- A code that already exists is skipped, never reused. That happens if a customer registered a mistyped code in the new range. Skipped codes are listed on the batch's `kit_batch.created` event. Sequences never go backwards, so a failed batch also leaves a gap. Gaps are fine.
- One batch is one species and test (one contiguous range), up to 5,000 kits. Generate one batch per kit type in a manufacturer order.

## QR codes
Each QR code encodes `https://app.petwealth.com/activate?kit_id=<ID>` (the portal URL comes from `PORTAL_URL`). It's the same path the old app printed, so every tube in circulation follows one format. The portal's `/activate` route redirects to `/register?kit=<ID>` with the code filled in.

Registration accepts any well-formed ID; it doesn't check that the ID came from a batch. The ~29,600 tubes the old app printed aren't imported as batches, so checking would reject them.

## Files for the manufacturer
Every file covers the whole batch. They're built when downloaded and streamed (Vercel caps buffered responses at 4.5 MB).

| File | Contents | 5,000 kits |
|---|---|---|
| CSV | Kit ID, Species, Test, QR URL, LOT Number, Manufacturing Date, Expiry Date (manufacture + 1 year), Batch. UTF-8 with BOM for Excel. | 0.7 MB |
| Label sheet (PDF) | QR code, kit ID, kit name and Code 128 barcode, 6 per A4 page, all vector. | 6.4 MB, about 2 s |
| QR images (ZIP) | `svg/<ID>.svg` and `png/<ID>.png` (1-bit, at least 600 px) per kit. | 8.3 MB, about 9 s |

Confirm with the manufacturer which one they print from; the label sheet layout matches the old app's.

## Code
- Schema: `kit_batches`, `kit_codes` and the `kit_serial_*` sequences in `packages/db/src/schema.ts`.
- Service: `packages/api/src/services/kit-batches.ts` (`generateKitBatch`, `listKitBatches`, `getKitBatch`, `listKitBatchCodes`, `nextKitCodes`, `getKitBatchExport`).
- File builders: `packages/integrations/src/kits`.
- Admin: `apps/admin/src/app/(admin)/kit-ids`. Portal redirect: `apps/portal/src/app/activate/route.ts`.
