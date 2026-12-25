import { NextResponse, type NextRequest } from "next/server";
import { AppError, getMyPetRecordFile } from "@petwealth/api";
import { getCustomer } from "@/lib/auth";

/** One of the signed-in customer's own pet records (a PDF or photo). Never cached: it's private paperwork. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCustomer();
  if (!ctx) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  try {
    const file = await getMyPetRecordFile(ctx, id);
    return new NextResponse(new Uint8Array(file.content), {
      headers: {
        "content-type": file.mimeType,
        "content-disposition": `inline; filename="${file.fileName}"`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.code }, { status: e.status });
    throw e;
  }
}
