import { NextResponse, type NextRequest } from "next/server";
import { AppError, getMyMailerLabel } from "@petwealth/api";
import { getCustomer } from "@/lib/auth";
import { renderLabelCard } from "./card";

/**
 * The signed-in customer's own FedEx QR code / label. ?download=1 saves it as a file.
 * ?card=1 wraps a QR code in a branded card (what it's for, which kits) for saving to Photos.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCustomer();
  if (!ctx) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  try {
    const label = await getMyMailerLabel(ctx, id);
    if (req.nextUrl.searchParams.get("card") === "1") {
      if (label.mimeType !== "image/png") return NextResponse.json({ error: "not_found" }, { status: 404 });
      const card = await renderLabelCard({ qrPng: label.content, rmaNumber: label.rmaNumber, kits: label.kits });
      return new NextResponse(card.body, {
        headers: {
          "content-type": "image/png",
          "content-disposition": `inline; filename="Petwealth-FedEx-${label.rmaNumber ?? "code"}.png"`,
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
        },
      });
    }
    const ext = label.mimeType === "application/pdf" ? "pdf" : "png";
    const download = req.nextUrl.searchParams.get("download") === "1";
    return new NextResponse(new Uint8Array(label.content), {
      headers: {
        "content-type": label.mimeType,
        "content-disposition": `${download ? "attachment" : "inline"}; filename="Petwealth-FedEx-${label.rmaNumber}.${ext}"`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.code }, { status: e.status });
    throw e;
  }
}
