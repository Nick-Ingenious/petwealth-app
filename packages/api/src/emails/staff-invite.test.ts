import { describe, expect, it } from "vitest";
import { staffInviteEmail } from "./staff-invite";

const invite = { email: "sam@example.test", role: "manager" as const, invitedBy: "Alex Doe", signInUrl: "https://admin.petwealth.com/sign-in" };

describe("staffInviteEmail", () => {
  it("says who invited them, their role, the address to use and where to sign in", () => {
    const e = staffInviteEmail(invite);
    for (const body of [e.html, e.text]) {
      expect(body).toContain("Alex Doe invited you to the Petwealth admin portal. Your role is Manager.");
      expect(body).toContain("sam@example.test");
      expect(body).toContain(invite.signInUrl);
    }
    expect(e.html).toContain(`href="${invite.signInUrl}"`);
  });

  it("reads well when the inviter has no name", () => {
    expect(staffInviteEmail({ ...invite, invitedBy: null }).text).toContain("You've been invited to the Petwealth admin portal.");
  });

  it("escapes names and uses no em dashes", () => {
    const e = staffInviteEmail({ ...invite, invitedBy: "<b>Alex</b>" });
    expect(e.html).toContain("&lt;b&gt;Alex&lt;/b&gt;");
    expect(e.html + e.text + e.subject).not.toMatch(/[\u2013\u2014]/);
  });
});
