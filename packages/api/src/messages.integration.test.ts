/**
 * Admin Messages: copies kept at send time, one line per email, Resend receipts.
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 */
import { createHmac, randomInt } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { ALL_PERMISSIONS } from "@petwealth/domain";
import { eq, getDb, schema as s } from "@petwealth/db";
import { TestEmailSender } from "@petwealth/integrations/email";
import type { StaffContext } from "./context";
import { freshKitCode } from "./test-kit-codes";
import { getMessage, handleResendEvent, listKitMessages, listMessages, verifyResendSignature } from "./services/messages";
import { deliverQueuedEmails } from "./services/notifications";

const run = process.env.RUN_DB_TESTS === "1";
const staff: StaffContext = {
  kind: "staff",
  staffId: "00000000-0000-0000-0000-000000000000",
  email: "test@petwealth.com",
  name: "Test",
  role: "super_admin",
  permissions: new Set(ALL_PERMISSIONS),
  via: "admin_ui",
};

describe("verifyResendSignature", () => {
  const secret = `whsec_${Buffer.from("test-secret-0123456789").toString("base64")}`;
  const sign = (id: string, ts: string, body: string) =>
    `v1,${createHmac("sha256", Buffer.from("test-secret-0123456789")).update(`${id}.${ts}.${body}`).digest("base64")}`;
  const now = 1_800_000_000_000;
  const ts = String(now / 1000);

  it("accepts a valid signature, also among several", () => {
    const body = '{"type":"email.delivered"}';
    expect(verifyResendSignature(body, { id: "msg_1", timestamp: ts, signature: sign("msg_1", ts, body) }, secret, now)).toBe(true);
    expect(verifyResendSignature(body, { id: "msg_1", timestamp: ts, signature: `v1,bm9wZQ== ${sign("msg_1", ts, body)}` }, secret, now)).toBe(true);
  });

  it("rejects a changed body, a wrong secret, missing headers and old timestamps", () => {
    const body = '{"type":"email.delivered"}';
    const sig = sign("msg_1", ts, body);
    expect(verifyResendSignature(`${body} `, { id: "msg_1", timestamp: ts, signature: sig }, secret, now)).toBe(false);
    expect(verifyResendSignature(body, { id: "msg_1", timestamp: ts, signature: sig }, `whsec_${Buffer.from("other").toString("base64")}`, now)).toBe(false);
    expect(verifyResendSignature(body, { id: null, timestamp: ts, signature: sig }, secret, now)).toBe(false);
    expect(verifyResendSignature(body, { id: "msg_1", timestamp: ts, signature: sig }, secret, now + 10 * 60 * 1000)).toBe(false);
  });
});

describe.skipIf(!run)("admin messages (db)", () => {
  afterAll(async () => {
    await getDb().$client.end();
  });

  async function twoCompletedKitsWithQueuedResults() {
    const db = getDb();
    const n = randomInt(1e9);
    const [c] = await db.insert(s.customers).values({ email: `messages.${n}@example.com`, firstName: "Mia", lastName: `Msg${n}` }).returning();
    const [pet] = await db.insert(s.pets).values({ customerId: c!.id, name: "Felix", species: "cat" }).returning();
    const codes = [await freshKitCode("cat", "oral"), await freshKitCode("cat", "fecal")];
    const kits = await db
      .insert(s.kits)
      .values(codes.map((code) => ({ code, customerId: c!.id, petId: pet!.id, species: "cat" as const, panel: code.startsWith("FORA") ? ("oral" as const) : ("fecal" as const), status: "completed" as const })))
      .returning();
    const ago = new Date(Date.now() - 10 * 60 * 1000);
    const rows = await db
      .insert(s.notifications)
      .values(kits.map((k) => ({ customerId: c!.id, kitId: k.id, channel: "email" as const, template: "results_ready", createdAt: ago })))
      .returning();
    return { customer: c!, kits, rows, codes };
  }

  it("keeps a copy of the email and lists it once for both kits", async () => {
    const { customer, kits, rows, codes } = await twoCompletedKitsWithQueuedResults();
    const mail = new TestEmailSender();
    expect(await deliverQueuedEmails({ sender: mail, ids: rows.map((r) => r.id) })).toMatchObject({ sent: 2 });
    expect(mail.sent).toHaveLength(1);

    const page = await listMessages(staff, { q: customer.email });
    expect(page.total).toBe(1);
    expect(page.items[0]).toMatchObject({ template: "results_ready", status: "sent", channel: "email", subject: mail.sent[0]!.subject, hasCopy: true });
    expect([...page.items[0]!.kitCodes].sort()).toEqual([...codes].sort());

    // Search by either kit ID finds it, and each kit's page shows it.
    expect((await listMessages(staff, { q: codes[1] })).total).toBe(1);
    expect(await listKitMessages(staff, kits[0]!.id)).toHaveLength(1);

    const full = await getMessage(staff, page.items[0]!.id);
    expect(full.body).toBe(mail.sent[0]!.html);
  });

  it("applies Resend receipts: delivered, opened, then a bounce wins and a late delivered can't undo it", async () => {
    const { customer, rows } = await twoCompletedKitsWithQueuedResults();
    await deliverQueuedEmails({ sender: new TestEmailSender(), ids: rows.map((r) => r.id) });
    const [row] = await getDb().select().from(s.notifications).where(eq(s.notifications.id, rows[0]!.id));
    const email_id = row!.providerMessageId!;

    expect(await handleResendEvent({ type: "email.delivered", created_at: "2026-12-01T16:10:00.000Z", data: { email_id } })).toBe("delivered");
    expect(await handleResendEvent({ type: "email.opened", created_at: "2026-12-01T17:00:00.000Z", data: { email_id } })).toBe("opened");
    let [m] = (await listMessages(staff, { q: customer.email })).items;
    expect(m).toMatchObject({ status: "delivered", deliveredAt: new Date("2026-12-01T16:10:00.000Z"), openedAt: new Date("2026-12-01T17:00:00.000Z") });

    await handleResendEvent({ type: "email.bounced", data: { email_id, bounce: { message: "Mailbox full" } } });
    await handleResendEvent({ type: "email.delivered", data: { email_id } });
    [m] = (await listMessages(staff, { q: customer.email, status: "failed" })).items;
    expect(m).toMatchObject({ status: "failed", error: "Bounced: Mailbox full" });

    expect(await handleResendEvent({ type: "email.delivered", data: { email_id: "not-ours" } })).toBe("unknown_email");
  });

  it("needs View customers", async () => {
    const noCustomers: StaffContext = { ...staff, role: "lab_tech", permissions: new Set(["kits.view"]) };
    await expect(listMessages(noCustomers, {})).rejects.toMatchObject({ status: 403 });
  });
});
