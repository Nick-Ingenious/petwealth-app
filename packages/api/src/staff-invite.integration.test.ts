/**
 * Staff invite emails against a real Postgres. Mutates data, so it only runs
 * when RUN_DB_TESTS=1 (see services.integration.test.ts).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS } from "@petwealth/domain";
import { and, eq, getDb, schema as s } from "@petwealth/db";
import { EmailError, TestEmailSender, type EmailSender } from "@petwealth/integrations/email";
import type { StaffContext } from "./context";
import { inviteStaff, sendStaffInvite, updateStaff } from "./index";

const run = process.env.RUN_DB_TESTS === "1";
const allowedDomains = ["example.test"];
const adminUrl = "https://admin.example.test/";

describe.skipIf(!run)("staff invite email (db)", () => {
  let admin: StaffContext;
  const newEmail = () => `invite.${randomUUID().slice(0, 8)}@example.test`;
  const sentEvents = (id: string) =>
    getDb().select().from(s.events).where(and(eq(s.events.entityId, id), eq(s.events.type, "staff.invite_emailed")));

  beforeAll(async () => {
    const [row] = await getDb().insert(s.staffUsers).values({ email: newEmail(), name: "Alex Doe", role: "super_admin", status: "active" }).returning();
    admin = { kind: "staff", staffId: row!.id, email: row!.email, name: row!.name, role: "super_admin", permissions: new Set(ALL_PERMISSIONS), via: "api" };
  });

  afterAll(async () => {
    await getDb().$client.end();
  });

  it("emails the invited address a sign-in link, and can send it again", async () => {
    const email = newEmail();
    const row = await inviteStaff(admin, { email, role: "manager" }, { allowedDomains });
    const sender = new TestEmailSender();
    await sendStaffInvite(admin, row.id, { sender, adminUrl, allowedDomains });
    await sendStaffInvite(admin, row.id, { sender, adminUrl, allowedDomains });
    expect(sender.sent.map((m) => m.to)).toEqual([email, email]);
    expect(sender.sent[0]!.html).toContain('href="https://admin.example.test/sign-in"');
    expect(sender.sent[0]!.text).toContain("Alex Doe invited you");
    expect(await sentEvents(row.id)).toHaveLength(2);
  });

  it("keeps the invite and says so when the email can't be sent", async () => {
    const row = await inviteStaff(admin, { email: newEmail(), role: "ops" }, { allowedDomains });
    const down: EmailSender = { name: "test", send: async () => Promise.reject(new EmailError("Resend is down", true)) };
    await expect(sendStaffInvite(admin, row.id, { sender: down, adminUrl, allowedDomains })).rejects.toMatchObject({ code: "email_failed" });
    expect(await sentEvents(row.id)).toHaveLength(0);
    expect((await getDb().query.staffUsers.findFirst({ where: eq(s.staffUsers.id, row.id) }))?.status).toBe("invited");
  });

  it("refuses people who aren't waiting on an invite, blocked domains and staff who can't manage users", async () => {
    const sender = new TestEmailSender();
    const row = await inviteStaff(admin, { email: newEmail(), role: "ops" }, { allowedDomains });
    const support: StaffContext = { ...admin, role: "customer_support", permissions: new Set(DEFAULT_ROLE_PERMISSIONS.customer_support) };
    await expect(sendStaffInvite(support, row.id, { sender, adminUrl, allowedDomains })).rejects.toMatchObject({ code: "forbidden" });
    await expect(sendStaffInvite(admin, row.id, { sender, adminUrl, allowedDomains: ["petwealth.com"] })).rejects.toMatchObject({ code: "invalid" });
    await updateStaff(admin, row.id, { status: "disabled" });
    await expect(sendStaffInvite(admin, row.id, { sender, adminUrl, allowedDomains })).rejects.toMatchObject({ code: "conflict" });
    expect(sender.sent).toHaveLength(0);
  });
});
