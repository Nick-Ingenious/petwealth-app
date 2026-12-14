import { checkoutFormFor, storeOptionsFromEnv } from "@petwealth/api";

/**
 * Checkout handoff for the mobile app: `/checkout?variant=&plan=&pet=` posts the matching cart form
 * to the store, which lands on Shopify checkout. The app opens this in an in-app browser because
 * it can't post a form itself. Only real membership and kit variants get through (see
 * checkoutFormFor). No sign-in needed: the store asks for nothing from us.
 */
export const dynamic = "force-dynamic";

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const form = await checkoutFormFor(storeOptionsFromEnv(), { variant: q.get("variant"), plan: q.get("plan"), pet: q.get("pet") }).catch((e: unknown) => {
    console.error("checkout handoff failed", e instanceof Error ? e.message : e);
    return null;
  });

  const body = form
    ? `<form id="f" method="post" action="${esc(form.action)}">
${Object.entries(form.fields)
  .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
  .join("\n")}
<p>Taking you to checkout on petwealth.com.</p>
<button type="submit">Continue to checkout</button>
</form>
<script>document.getElementById("f").submit()</script>`
    : `<p><strong>This isn't available right now.</strong></p><p>Please close this page and try again soon, or write to us at support@petwealth.com.</p>`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Checkout · Petwealth</title>
<style>body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#F8F2EA;color:#19242B;font:16px/1.5 -apple-system,system-ui,sans-serif;text-align:center;padding:24px}button{margin-top:12px;min-height:52px;padding:0 28px;border:0;border-radius:999px;background:#0E4655;color:#fff;font:600 16px system-ui}</style>
</head><body><main>${body}</main></body></html>`;

  return new Response(html, { status: form ? 200 : 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
