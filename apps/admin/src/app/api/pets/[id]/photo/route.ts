import { NextResponse, type NextRequest } from "next/server";
import { AppError, getPetPhoto } from "@petwealth/api";
import { getStaff } from "@/lib/auth";

/**
 * A pet's photo, at the same path as the portal's, so the shared customer
 * report shows it in the admin too. Staff only.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaff();
  if (!staff) return NextResponse.json({ error: { code: "unauthenticated", message: "Sign in" } }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: { code: "not_found", message: "Photo not found." } }, { status: 404 });
  try {
    const photo = await getPetPhoto(staff, id);
    return new NextResponse(new Uint8Array(photo.content), {
      headers: { "content-type": photo.mimeType, "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
    });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: e.status });
    throw e;
  }
}
