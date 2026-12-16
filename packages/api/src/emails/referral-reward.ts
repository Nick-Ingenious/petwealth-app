import { REFERRAL_REWARD_CENTS, dollars } from "@petwealth/domain";
import { button, escapeHtml, layout, paragraph } from "./layout";

/**
 * To a referrer, once their friend's first order ships: their single-use reward code.
 * `shopUrl` opens the store with the code applied.
 */
export function referralRewardEmail(r: { firstName: string | null; friendName: string; code: string; shopUrl: string; referUrl: string }): {
  subject: string;
  html: string;
  text: string;
} {
  const amount = dollars(REFERRAL_REWARD_CENTS);
  const subject = `Thank you! Here's ${amount} off your next order`;
  const hi = r.firstName ? `Hi ${r.firstName},` : "Hi,";
  const intro = `${r.friendName} used your code and their order is on its way. Thank you for sharing Petwealth. Here's ${amount} off your next order.`;
  const how = "Use it once, on kits or a membership. It works at checkout, or the button below adds it for you.";

  const html = layout({
    preheader: `${r.friendName}'s order shipped. Your code: ${r.code}`,
    eyebrow: "Refer a friend",
    headline: `${amount} off, on us`,
    body: `
      ${paragraph(escapeHtml(hi))}
      ${paragraph(escapeHtml(intro))}
      <div style="margin:20px 0;padding:18px;border-radius:16px;background:#f4f0ff;text-align:center;font-size:24px;font-weight:700;letter-spacing:2px;color:#1f1147">${escapeHtml(r.code)}</div>
      ${paragraph(escapeHtml(how), "0 0 12px", "14px", "#71717a")}
      ${button(`Shop with ${amount} off`, r.shopUrl)}
      ${paragraph(`Keep sharing: every friend's first order earns you another ${escapeHtml(amount)}. <a href="${escapeHtml(r.referUrl)}" style="color:#5b3fd6">Your code and invites</a>`, "20px 0 0", "14px", "#71717a")}`,
  });

  const text = [hi, "", intro, "", `Your code: ${r.code}`, how, "", `Shop: ${r.shopUrl}`, `Your code and invites: ${r.referUrl}`].join("\n");
  return { subject, html, text };
}
