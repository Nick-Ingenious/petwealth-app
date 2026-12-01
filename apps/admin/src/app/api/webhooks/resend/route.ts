import { NextResponse, type NextRequest } from "next/server";
import { handleResendEvent, resendEventSchema, verifyResendSignature } from "@petwealth/api";

/**
 * Resend webhook: delivery receipts for the emails we send (delivered, opened,
 * bounced, marked as spam), shown on the admin Messages page.
 * In Resend, Webhooks, add https://<admin-domain>/api/webhooks/resend and put
 * its signing secret in RESEND_WEBHOOK_SECRET.
 *
 * Public (no staff session): authenticity comes from the Svix signature headers.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) {
    console.error("[resend] RESEND_WEBHOOK_SECRET not configured");
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }
  const body = await req.text();
  const ok = verifyResendSignature(
    body,
    { id: req.headers.get("svix-id"), timestamp: req.headers.get("svix-timestamp"), signature: req.headers.get("svix-signature") },
    secret,
  );
  if (!ok) return NextResponse.json({ error: "invalid_signature" }, { status: 401 });

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = resendEventSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ ok: true, outcome: "ignored" });
  try {
    const outcome = await handleResendEvent(parsed.data);
    // Event type and outcome only; never addresses or content.
    console.info(`[resend] ${parsed.data.type}: ${outcome}`);
    return NextResponse.json({ ok: true, outcome });
  } catch (e) {
    console.error("[resend] webhook failed; Resend will retry", e);
    return NextResponse.json({ error: "processing_failed" }, { status: 500 });
  }
}
