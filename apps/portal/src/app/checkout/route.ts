import { checkoutFormFor, storeOptionsFromEnv } from "@petwealth/api";
import { createCheckoutUrl } from "@petwealth/integrations/shopify";

/**
 * Checkout handoff for the app and the web: `/checkout?variant=&plan=&pet=` makes a new Shopify
 * cart holding just that item and sends the buyer to its checkout. A new cart each time, because
 * the store's own cart keeps whatever was picked before, and Shopify checkout can't remove a line:
 * a buyer who once chose a membership and then a kit was stuck paying for both.
 *
 * Only real membership and kit variants get through (see checkoutFormFor). If the cart can't be
 * made, it falls back to posting to the store's /cart/add. No sign-in needed.
 */
export const dynamic = "force-dynamic";

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const store = storeOptionsFromEnv();
  const form = await checkoutFormFor(store, { variant: q.get("variant"), plan: q.get("plan"), pet: q.get("pet") }).catch((e: unknown) => {
    console.error("checkout handoff failed", e instanceof Error ? e.message : e);
    return null;
  });

  if (form?.fields.id) {
    const checkoutUrl = await createCheckoutUrl(store, {
      variantId: form.fields.id,
      sellingPlanId: form.fields.selling_plan ?? null,
      attributes: form.fields["properties[_pet_id]"] ? { _pet_id: form.fields["properties[_pet_id]"] } : {},
    }).catch((e: unknown) => {
      console.error("checkout cart failed, posting to the store cart instead", e instanceof Error ? e.message : e);
      return null;
    });
    if (checkoutUrl) return new Response(null, { status: 303, headers: { location: checkoutUrl, "cache-control": "no-store" } });
  }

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
