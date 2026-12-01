/**
 * Outbound messages for the admin: every email and text the app sent (or is
 * about to send), what it said, and whether it arrived.
 *
 * One email can cover several kits (one `notifications` row per kit, all with
 * the same provider message id), so lists group rows by that id: one line per
 * email the customer actually received.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { and, count, desc, eq, getDb, ilike, isNull, or, sql, schema as s } from "@petwealth/db";
import { requirePermission, type StaffContext } from "../context";
import { notFound } from "../errors";
import { likePattern, offsetOf, toPage } from "../pagination";

const n = s.notifications;

export const MESSAGE_STATUSES = ["queued", "sent", "delivered", "failed", "skipped"] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

const blankToUndefined = (v: unknown) => (v === "" ? undefined : v);
export const messageListSchema = z.object({
  q: z.string().trim().max(200).optional().transform((v) => v || undefined),
  channel: z.preprocess(blankToUndefined, z.enum(["email", "sms"]).optional()).catch(undefined),
  status: z.preprocess(blankToUndefined, z.enum(MESSAGE_STATUSES).optional()).catch(undefined),
  template: z.preprocess(blankToUndefined, z.string().max(60).optional()).catch(undefined),
  page: z.coerce.number().int().min(1).catch(1).default(1),
  pageSize: z.coerce.number().int().catch(25).default(25).transform((v) => ([25, 50, 100].includes(v) ? v : 25)),
});

/** Rows of one email share the provider id; a row not sent yet stands alone. */
const groupKey = sql<string>`coalesce(${n.providerMessageId}, ${n.id}::text)`;
const toDate = (v: unknown) => (v ? new Date(v as string) : null);

const messageColumns = {
  key: groupKey,
  id: sql<string>`(array_agg(${n.id}::text order by ${n.createdAt}))[1]`,
  channel: sql<"email" | "sms" | "push">`min(${n.channel}::text)`,
  template: sql<string>`min(${n.template})`,
  status: sql<MessageStatus>`(array_agg(${n.status}::text order by ${n.updatedAt} desc))[1]`,
  subject: sql<string | null>`max(${n.subject})`,
  error: sql<string | null>`max(${n.error})`,
  createdAt: sql<Date>`min(${n.createdAt})`.mapWith((v) => new Date(v)),
  sentAt: sql<Date | null>`max(${n.sentAt})`.mapWith(toDate),
  deliveredAt: sql<Date | null>`max(${n.deliveredAt})`.mapWith(toDate),
  openedAt: sql<Date | null>`max(${n.openedAt})`.mapWith(toDate),
  hasCopy: sql<boolean>`bool_or(${n.body} is not null)`,
  customerId: n.customerId,
  customerName: sql<string | null>`nullif(trim(concat_ws(' ', ${s.customers.firstName}, ${s.customers.lastName})), '')`,
  customerEmail: s.customers.email,
  customerPhone: s.customers.phone,
  kitCodes: sql<string[]>`coalesce(array_agg(distinct ${s.kits.code}) filter (where ${s.kits.code} is not null), '{}')`,
};

export type MessageSummary = {
  key: string;
  id: string;
  channel: "email" | "sms" | "push";
  template: string;
  status: MessageStatus;
  subject: string | null;
  error: string | null;
  createdAt: Date;
  sentAt: Date | null;
  deliveredAt: Date | null;
  openedAt: Date | null;
  hasCopy: boolean;
  customerId: string;
  customerName: string | null;
  customerEmail: string;
  customerPhone: string | null;
  kitCodes: string[];
};

function baseQuery(where: ReturnType<typeof and>) {
  return getDb()
    .select(messageColumns)
    .from(n)
    .innerJoin(s.customers, eq(s.customers.id, n.customerId))
    .leftJoin(s.kits, eq(s.kits.id, n.kitId))
    .where(where)
    .groupBy(groupKey, n.customerId, s.customers.firstName, s.customers.lastName, s.customers.email, s.customers.phone);
}

/** Every outbound email and text, newest first, one line per message received. */
export async function listMessages(ctx: StaffContext, input: unknown) {
  requirePermission(ctx, "customers.view");
  const q = messageListSchema.parse(input ?? {});
  const like = q.q ? likePattern(q.q) : null;
  const where = and(
    q.channel ? eq(n.channel, q.channel) : undefined,
    q.status ? eq(n.status, q.status) : undefined,
    q.template ? eq(n.template, q.template) : undefined,
    like
      ? or(
          ilike(s.customers.email, like),
          ilike(s.customers.phone, like),
          sql`concat_ws(' ', ${s.customers.firstName}, ${s.customers.lastName}) ilike ${like}`,
          ilike(n.subject, like),
          // Any kit on the same email, not only this row's kit.
          sql`exists (select 1 from notifications n2 join kits k2 on k2.id = n2.kit_id where coalesce(n2.provider_message_id, n2.id::text) = ${groupKey} and k2.code ilike ${like})`,
        )
      : undefined,
  );
  const db = getDb();
  const keys = db
    .select({ key: groupKey })
    .from(n)
    .innerJoin(s.customers, eq(s.customers.id, n.customerId))
    .leftJoin(s.kits, eq(s.kits.id, n.kitId))
    .where(where)
    .groupBy(groupKey)
    .as("m");
  const [items, [{ total } = { total: 0 }]] = await Promise.all([
    baseQuery(where).orderBy(desc(sql`min(${n.createdAt})`)).limit(q.pageSize).offset(offsetOf(q)),
    db.select({ total: count() }).from(keys),
  ]);
  return toPage(items as MessageSummary[], total, q);
}

/** Messages about one kit, newest first (an email covering several kits shows once). */
export async function listKitMessages(ctx: StaffContext, kitId: string): Promise<MessageSummary[]> {
  requirePermission(ctx, "kits.view");
  const keys = getDb().select({ key: groupKey }).from(n).where(eq(n.kitId, kitId));
  const rows = await baseQuery(sql`${groupKey} in (${keys})`).orderBy(desc(sql`min(${n.createdAt})`));
  return rows as MessageSummary[];
}

/** One message with the copy the customer received, for the preview page. */
export async function getMessage(ctx: StaffContext, id: string) {
  requirePermission(ctx, "customers.view");
  if (!z.uuid().safeParse(id).success) throw notFound("Message");
  const row = await getDb().query.notifications.findFirst({ where: eq(n.id, id) });
  if (!row) throw notFound("Message");
  const [summary] = await baseQuery(sql`${groupKey} = ${row.providerMessageId ?? row.id}`);
  return { ...(summary as MessageSummary), body: row.body };
}

// ── Resend delivery receipts ─────────────────────────────────────────

/** The parts of a Resend webhook event we use. https://resend.com/docs/dashboard/webhooks/event-types */
export const resendEventSchema = z.object({
  type: z.string(),
  created_at: z.string().optional(),
  data: z.looseObject({
    email_id: z.string().optional(),
    bounce: z.looseObject({ message: z.string().optional(), type: z.string().optional() }).optional(),
  }),
});
export type ResendEvent = z.infer<typeof resendEventSchema>;

/**
 * Verifies a Resend (Svix) webhook signature: HMAC-SHA256 of "id.timestamp.body"
 * with the base64 secret after "whsec_". Rejects anything older than 5 minutes.
 */
export function verifyResendSignature(
  body: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string,
  now = Date.now(),
): boolean {
  if (!headers.id || !headers.timestamp || !headers.signature) return false;
  const ts = Number(headers.timestamp);
  if (!Number.isFinite(ts) || Math.abs(now / 1000 - ts) > 5 * 60) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${headers.id}.${headers.timestamp}.${body}`).digest();
  return headers.signature.split(" ").some((part) => {
    const [version, sig] = part.split(",");
    if (version !== "v1" || !sig) return false;
    const given = Buffer.from(sig, "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

export type ResendOutcome = "delivered" | "opened" | "failed" | "complained" | "ignored" | "unknown_email";

/** Applies one Resend event to the email it is about. Safe to receive twice or out of order. */
export async function handleResendEvent(event: ResendEvent): Promise<ResendOutcome> {
  const emailId = event.data.email_id;
  if (!emailId) return "ignored";
  const db = getDb();
  const at = event.created_at ? new Date(event.created_at) : new Date();
  const rows = and(eq(n.channel, "email"), eq(n.providerMessageId, emailId));
  const [found] = await db.select({ id: n.id }).from(n).where(rows).limit(1);
  if (!found) return "unknown_email";

  switch (event.type) {
    case "email.delivered":
      // Only from "sent", so a bounce that arrived first is never overwritten.
      await db.update(n).set({ status: "delivered", deliveredAt: at }).where(and(rows, eq(n.status, "sent")));
      await db.update(n).set({ deliveredAt: at }).where(and(rows, eq(n.status, "delivered"), isNull(n.deliveredAt)));
      return "delivered";
    case "email.opened":
      await db.update(n).set({ openedAt: at }).where(and(rows, isNull(n.openedAt)));
      await db.update(n).set({ status: "delivered", deliveredAt: at }).where(and(rows, eq(n.status, "sent")));
      return "opened";
    case "email.bounced":
    case "email.failed": {
      const bounced = event.type === "email.bounced";
      const why = event.data.bounce?.message ?? (bounced ? "the receiving server refused it" : "Resend could not send it");
      await db.update(n).set({ status: "failed", error: `${bounced ? "Bounced" : "Failed"}: ${why}` }).where(rows);
      return "failed";
    }
    case "email.complained":
      await db.update(n).set({ error: "The customer marked this email as spam" }).where(rows);
      return "complained";
    default:
      return "ignored";
  }
}
