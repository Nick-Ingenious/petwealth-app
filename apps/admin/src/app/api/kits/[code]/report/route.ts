import { NextResponse, type NextRequest } from "next/server";
import { AppError, getKitLabReport } from "@petwealth/api";
import { renderReportPdf } from "@petwealth/lab-report/pdf";
import { getStaff } from "@/lib/auth";

/** The customer's PDF report for a kit, the same file they download in the portal. Staff only. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const staff = await getStaff();
  if (!staff) return NextResponse.json({ error: { code: "unauthenticated", message: "Sign in" } }, { status: 401 });
  const { code } = await params;
  try {
    const report = await getKitLabReport(staff, decodeURIComponent(code));
    if (!report) return NextResponse.json({ error: { code: "not_found", message: "No released results for this kit." } }, { status: 404 });
    const logoRes = await fetch(new URL("/brand/email-logo.png", req.nextUrl.origin)).catch(() => null);
    const logo = logoRes?.ok ? Buffer.from(await logoRes.arrayBuffer()) : null;
    const pdf = await renderReportPdf(report, logo);
    const pet = (report.petName ?? "Pet").replace(/[^A-Za-z0-9]+/g, "-");
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="Petwealth-${pet}-${report.kitCode}.pdf"`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: e.status });
    throw e;
  }
}
