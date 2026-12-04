/**
 * Wholesale orders, entered by staff: a company (wholesale account), the date,
 * the order total, and how many of each kit. They are `orders` rows with
 * source "wholesale" and a wholesale account instead of a customer, so revenue
 * and kits ordered on the Dashboard and Reports include them.
 *
 * They are records only: no customer account, no kits with codes, no
 * shipments and no customer emails.
 */
import { PANELS, SPECIES, kitDisplayName, listQuerySchema, type Panel, type Species } from "@petwealth/domain";
import { and, asc, count, desc, eq, getDb, ilike, inArray, isNotNull, or, schema as s, sql } from "@petwealth/db";
import { z } from "zod";
import { recordEvent } from "../audit";
import { actorFields, requirePermission, type StaffContext } from "../context";
import { conflict, invalid, notFound } from "../errors";
import { likePattern, offsetOf, toPage } from "../pagination";
import { easternMidnight } from "./report-periods";

const accountNameSchema = z.string().trim().min(1, "Enter the company name.").max(120, "Company names are limited to 120 characters.");

export const wholesaleOrderInputSchema = z
  .object({
    /** An existing company, or `newAccountName` to add one. */
    accountId: z.uuid().optional().or(z.literal("").transform(() => undefined)),
    newAccountName: accountNameSchema.optional().or(z.literal("").transform(() => undefined)),
    orderDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-01."),
    /** Dollars as typed, e.g. "12500.00". */
    total: z.coerce.number().positive("Enter the order total.").max(10_000_000, "That looks too high for one order."),
    items: z
      .array(z.object({ species: z.enum(SPECIES), panel: z.enum(PANELS), quantity: z.coerce.number().int("Use whole numbers of kits.").min(0).max(100_000) }))
      .transform((items) => items.filter((i) => i.quantity > 0))
      .refine((items) => items.length > 0, "Enter how many of at least one kit."),
    note: z.string().trim().max(1000, "Notes are limited to 1,000 characters.").optional(),
  })
  .refine((v) => v.accountId || v.newAccountName, { message: "Pick a company or add a new one.", path: ["accountId"] });

export type WholesaleOrderInput = z.input<typeof wholesaleOrderInputSchema>;

/** Midnight US Eastern on the order date, so the order counts on that day like the reports' month boundaries. */
export function wholesalePlacedAt(orderDate: string): Date {
  const [y, m, d] = orderDate.split("-").map(Number) as [number, number, number];
  return easternMidnight(y, m - 1, d);
}

/** Spread the total over the kits, so the profit report can split revenue by kit type. */
export function splitTotal(totalCents: number, units: number): number {
  return units > 0 ? Math.round(totalCents / units) : 0;
}

export async function listWholesaleAccounts(ctx: StaffContext) {
  requirePermission(ctx, "wholesale.manage");
  return getDb()
    .select({ id: s.wholesaleAccounts.id, name: s.wholesaleAccounts.name })
    .from(s.wholesaleAccounts)
    .orderBy(asc(sql`lower(${s.wholesaleAccounts.name})`));
}

export async function createWholesaleOrder(ctx: StaffContext, input: unknown) {
  requirePermission(ctx, "wholesale.manage");
  const v = wholesaleOrderInputSchema.parse(input);
  const totalCents = Math.round(v.total * 100);
  const placedAt = wholesalePlacedAt(v.orderDate);
  if (placedAt.getTime() > Date.now()) throw invalid("The order date can't be in the future.");

  return getDb().transaction(async (tx) => {
    // ── Company ──
    let account: { id: string; name: string } | undefined;
    if (v.accountId) {
      account = await tx.query.wholesaleAccounts.findFirst({ where: eq(s.wholesaleAccounts.id, v.accountId), columns: { id: true, name: true } });
      if (!account) throw notFound("Company");
    } else {
      const name = v.newAccountName!;
      account = await tx.query.wholesaleAccounts.findFirst({
        where: sql`lower(${s.wholesaleAccounts.name}) = lower(${name})`,
        columns: { id: true, name: true },
      });
      if (!account) {
        [account] = await tx
          .insert(s.wholesaleAccounts)
          .values({ name, createdByStaffId: ctx.staffId })
          .returning({ id: s.wholesaleAccounts.id, name: s.wholesaleAccounts.name });
        await recordEvent(tx, { entityType: "wholesale_account", entityId: account!.id, type: "wholesale_account.created", ...actorFields(ctx), payload: { name } });
      }
    }

    // ── Kits: the same catalog Shopify orders use ──
    const products = await tx
      .select({ id: s.products.id, species: s.products.species, testType: s.products.testType })
      .from(s.products)
      .where(inArray(s.products.testType, [...PANELS]))
      .orderBy(desc(s.products.active), asc(s.products.createdAt));
    const productFor = (species: Species, panel: Panel) => products.find((p) => p.species === species && p.testType === panel);
    for (const i of v.items) {
      if (!productFor(i.species, i.panel)) throw invalid(`There's no ${kitDisplayName(i.species, i.panel)} in the product catalog yet.`);
    }
    const units = v.items.reduce((sum, i) => sum + i.quantity, 0);
    const unitPriceCents = splitTotal(totalCents, units);

    const [order] = await tx
      .insert(s.orders)
      .values({ wholesaleAccountId: account!.id, source: "wholesale", status: "fulfilled", subtotalCents: totalCents, totalCents, placedAt })
      .returning();
    await tx
      .insert(s.orderItems)
      .values(v.items.map((i) => ({ orderId: order!.id, productId: productFor(i.species, i.panel)!.id, quantity: i.quantity, unitPriceCents })));
    await recordEvent(tx, {
      entityType: "order",
      entityId: order!.id,
      type: "order.wholesale_recorded",
      ...actorFields(ctx),
      payload: { account: account!.name, orderDate: v.orderDate, totalCents, kits: v.items, ...(v.note ? { note: v.note } : {}) },
    });
    return { id: order!.id, number: order!.number, account: account! };
  });
}

/** Remove a wholesale order entered by mistake. The audit log keeps what it was. */
export async function deleteWholesaleOrder(ctx: StaffContext, id: string) {
  requirePermission(ctx, "wholesale.manage");
  await getDb().transaction(async (tx) => {
    const order = await tx.query.orders.findFirst({
      where: and(eq(s.orders.id, id), isNotNull(s.orders.wholesaleAccountId)),
      with: { wholesaleAccount: { columns: { name: true } }, items: { with: { product: { columns: { species: true, testType: true } } } } },
    });
    if (!order) throw notFound("Wholesale order");
    const [linked] = await tx.select({ n: count() }).from(s.kits).where(eq(s.kits.orderId, id));
    if (linked?.n) throw conflict("This order has kits linked to it, so it can't be deleted here.");
    await tx.delete(s.orders).where(eq(s.orders.id, id));
    await recordEvent(tx, {
      entityType: "order",
      entityId: id,
      type: "order.wholesale_deleted",
      ...actorFields(ctx),
      payload: {
        number: order.number,
        account: order.wholesaleAccount?.name,
        placedAt: order.placedAt.toISOString(),
        totalCents: order.totalCents,
        kits: order.items.map((i) => ({ species: i.product.species, panel: i.product.testType, quantity: i.quantity })),
      },
    });
  });
}

const wholesaleListQuerySchema = listQuerySchema.extend({ account: z.uuid().optional().catch(undefined) });

/** Wholesale orders entered by staff, newest first. */
export async function listWholesaleOrders(ctx: StaffContext, input: unknown) {
  requirePermission(ctx, "wholesale.manage");
  const q = wholesaleListQuerySchema.parse(input ?? {});
  const db = getDb();
  const where = and(
    isNotNull(s.orders.wholesaleAccountId),
    q.account ? eq(s.orders.wholesaleAccountId, q.account) : undefined,
    q.q ? or(ilike(s.wholesaleAccounts.name, likePattern(q.q)), sql`${s.orders.number}::text = ${q.q.replace(/^PW-?/i, "")}`) : undefined,
  );

  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: s.orders.id,
        number: s.orders.number,
        placedAt: s.orders.placedAt,
        totalCents: s.orders.totalCents,
        account: { id: s.wholesaleAccounts.id, name: s.wholesaleAccounts.name },
      })
      .from(s.orders)
      .innerJoin(s.wholesaleAccounts, eq(s.orders.wholesaleAccountId, s.wholesaleAccounts.id))
      .where(where)
      .orderBy(desc(s.orders.placedAt), desc(s.orders.number))
      .limit(q.pageSize)
      .offset(offsetOf(q)),
    db
      .select({ total: count(), totalCents: sql<number>`coalesce(sum(${s.orders.totalCents}), 0)::int` })
      .from(s.orders)
      .innerJoin(s.wholesaleAccounts, eq(s.orders.wholesaleAccountId, s.wholesaleAccounts.id))
      .where(where),
  ]);

  const lines = rows.length ? await loadKitLines(rows.map((r) => r.id)) : [];
  const items = rows.map((r) => {
    const kits = lines.filter((l) => l.orderId === r.id);
    return { ...r, kits, kitCount: kits.reduce((sum, k) => sum + k.quantity, 0) };
  });
  return { ...toPage(items, totals?.total ?? 0, q), totalCents: Number(totals?.totalCents ?? 0) };
}

function loadKitLines(orderIds: string[]) {
  return getDb()
    .select({
      orderId: s.orderItems.orderId,
      species: s.products.species,
      panel: sql<Panel>`${s.products.testType}::text`,
      quantity: s.orderItems.quantity,
    })
    .from(s.orderItems)
    .innerJoin(s.products, eq(s.orderItems.productId, s.products.id))
    .where(inArray(s.orderItems.orderId, orderIds))
    .orderBy(asc(s.products.species), asc(s.products.testType));
}

export async function getWholesaleOrder(ctx: StaffContext, id: string) {
  requirePermission(ctx, "wholesale.manage");
  const db = getDb();
  const order = await db.query.orders.findFirst({
    where: and(eq(s.orders.id, id), isNotNull(s.orders.wholesaleAccountId)),
    columns: { id: true, number: true, placedAt: true, totalCents: true, createdAt: true },
    with: { wholesaleAccount: { columns: { id: true, name: true } } },
  });
  if (!order?.wholesaleAccount) throw notFound("Wholesale order");
  const [kits, timeline] = await Promise.all([
    loadKitLines([id]),
    db
      .select()
      .from(s.events)
      .where(and(eq(s.events.entityType, "order"), eq(s.events.entityId, id)))
      .orderBy(desc(s.events.occurredAt)),
  ]);
  const { wholesaleAccount, ...rest } = order;
  return { ...rest, account: wholesaleAccount, kits, kitCount: kits.reduce((sum, k) => sum + k.quantity, 0), timeline };
}
