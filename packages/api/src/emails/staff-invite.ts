import { ROLE_LABEL, type RoleKey } from "@petwealth/domain";
import { button, escapeHtml, layout, paragraph } from "./layout";

export type StaffInvite = {
  /** The invited address. It's the only one that opens their account. */
  email: string;
  role: RoleKey;
  /** Who invited them, when we know their name. */
  invitedBy: string | null;
  /** The admin app's sign-in page. */
  signInUrl: string;
};

/** Tells a new teammate they can sign in to the admin portal, and with which address. */
export function staffInviteEmail(i: StaffInvite): { subject: string; html: string; text: string } {
  const subject = "You're invited to the Petwealth admin portal";
  const role = ROLE_LABEL[i.role];
  const intro = i.invitedBy
    ? `${i.invitedBy} invited you to the Petwealth admin portal. Your role is ${role}.`
    : `You've been invited to the Petwealth admin portal. Your role is ${role}.`;
  const note = "Your access is tied to this address, so another account won't work. If you weren't expecting this invite, you can ignore it.";

  const html = layout({
    preheader: `Sign in with ${i.email}.`,
    eyebrow: "Team invite",
    headline: "Welcome to the team",
    body: `
      ${paragraph(escapeHtml(intro))}
      ${paragraph(`Sign in with <strong>${escapeHtml(i.email)}</strong>.`)}
      ${button("Sign in", i.signInUrl)}
      ${paragraph(escapeHtml(note), "24px 0 0", "14px", "#71717a")}`,
  });

  const text = [subject, "", intro, "", `Sign in with ${i.email}:`, i.signInUrl, "", note].join("\n");

  return { subject, html, text };
}
