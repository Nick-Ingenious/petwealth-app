import { MEMBERSHIP_PLAN_INFO, SPECIES_LABEL, type MembershipPlan, type Species } from "@petwealth/domain";
import { button, escapeHtml, layout, paragraph, stepList } from "./layout";

export type ShopifyCancelAlertItem = {
  plan: MembershipPlan;
  species: Species;
  /** Shopify's order name, e.g. #1234. */
  shopifyOrderName: string | null;
  shopifyOrderId: string;
  shopifySubscriptionContractId: string | null;
  /** Our order page in admin, when the order is in our records. */
  orderUrl: string | null;
};

/** "Complete membership (dog), order #1234, contract 5678". */
export function describeCancel(i: ShopifyCancelAlertItem): string {
  const order = i.shopifyOrderName ?? `Shopify order ${i.shopifyOrderId}`;
  const contract = i.shopifySubscriptionContractId ? `, contract ${i.shopifySubscriptionContractId}` : "";
  return `${MEMBERSHIP_PLAN_INFO[i.plan].name} membership (${SPECIES_LABEL[i.species].noun.toLowerCase()}), order ${order}${contract}`;
}

/**
 * Staff alert: a customer deleted their account with a membership active, and the app can't cancel
 * a Shopify Subscriptions contract, so the team cancels it in Shopify before it renews.
 */
export function shopifyCancelAlertEmail(items: ShopifyCancelAlertItem[], dashboardUrl: string): { subject: string; html: string; text: string } {
  const n = items.length;
  const subject = n === 1 ? "1 Shopify subscription to cancel" : `${n} Shopify subscriptions to cancel`;
  const intro =
    n === 1
      ? "A customer deleted their Petwealth account while their membership was active. Please cancel this subscription in Shopify so it doesn't renew."
      : "Customers deleted their Petwealth accounts while their memberships were active. Please cancel these subscriptions in Shopify so they don't renew.";
  const how = "In Shopify admin, open the order, then the subscription, and cancel it. Each one stays on the admin dashboard until Shopify confirms it's cancelled.";

  const rows = items.map((i) => {
    const line = escapeHtml(describeCancel(i));
    return i.orderUrl ? `${line} (<a href="${escapeHtml(i.orderUrl)}" style="color:#5b3fd6">view order</a>)` : line;
  });

  const html = layout({
    preheader: "Cancel it in Shopify so it doesn't renew.",
    eyebrow: "Team alert",
    headline: subject,
    body: `
      ${paragraph(escapeHtml(intro))}
      ${stepList(rows)}
      ${paragraph(escapeHtml(how), "16px 0 0", "14px", "#71717a")}
      ${button("Open the admin dashboard", dashboardUrl)}`,
  });

  const text = [
    subject,
    "",
    intro,
    "",
    ...items.map((i, k) => `${k + 1}. ${describeCancel(i)}${i.orderUrl ? ` ${i.orderUrl}` : ""}`),
    "",
    how,
    "",
    `Admin dashboard: ${dashboardUrl}`,
  ].join("\n");

  return { subject, html, text };
}
