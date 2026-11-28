import { NextResponse, type NextRequest } from "next/server";
import { AppError, can, getKitBatchExport } from "@petwealth/api";
import { buildKitCsv, buildKitLabelPdf, buildKitQrZip } from "@petwealth/integrations/kits";
import { getStaff } from "@/lib/auth";
import { KIT_FILE_FORMATS, type KitFileFormat } from "../../../shared";

// A 5,000-kit ZIP takes several seconds to build.
export const maxDuration = 120;

/**
 * Streams the file in chunks. Vercel caps buffered function responses at
 * 4.5 MB; streamed responses aren't capped, and a full batch's PDF or ZIP is
 * 6 to 9 MB.
 */
function streamOf(bytes: Uint8Array): ReadableStream<Uint8Array> {
  const CHUNK = 256 * 1024;
  let offset = 0;
  return new ReadableStream({
    pull(controller) {
      if (offset >= bytes.length) return controller.close();
      controller.enqueue(bytes.subarray(offset, offset + CHUNK));
      offset += CHUNK;
    },
  });
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; format: string }> }) {
  const staff = await getStaff();
  if (!staff) return NextResponse.json({ error: { code: "unauthenticated", message: "Sign in to download kit files." } }, { status: 401 });
  if (!can(staff, "kits.view")) return NextResponse.json({ error: { code: "forbidden", message: "You can't view kit IDs." } }, { status: 403 });

  const { id, format } = await params;
  if (!(format in KIT_FILE_FORMATS)) return NextResponse.json({ error: { code: "not_found", message: "Unknown file type." } }, { status: 404 });
  const fmt = format as KitFileFormat;

  try {
    const { batch, codes } = await getKitBatchExport(staff, id);
    const info = { number: batch.number!, species: batch.species, panel: batch.panel, lotNumber: batch.lotNumber, mfgDate: batch.mfgDate };
    const bytes =
      fmt === "csv"
        ? new TextEncoder().encode(buildKitCsv(info, codes))
        : fmt === "pdf"
          ? await buildKitLabelPdf(info, codes)
          : await buildKitQrZip(codes);
    const filename = `petwealth-kit-ids-batch-${batch.number}-${batch.firstCode}${fmt === "pdf" ? "-labels" : fmt === "zip" ? "-qr-codes" : ""}.${fmt}`;
    return new NextResponse(streamOf(bytes), {
      headers: {
        "content-type": KIT_FILE_FORMATS[fmt].type,
        "content-disposition": `attachment; filename="${filename}"`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: e.status });
    throw e;
  }
}
