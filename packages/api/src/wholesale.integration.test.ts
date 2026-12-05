/**
 * Wholesale orders against a real (seeded) Postgres. Runs only with RUN_DB_TESTS=1.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS } from "@petwealth/domain";
import { and, count, eq, getDb, inArray, schema as s } from "@petwealth/db";
import type { StaffContext } from "./context";
import { AppError } from "./errors";
import {
  createWholesaleOrder,
  deleteWholesaleOrder,
  getDashboard,
  getMonthlyReport,
  getWholesaleOrder,
  listOrders,
  updateWholesaleOrder,
  listWholesaleAccounts,
  listWholesaleOrders,
} from "./index";

const run = process.env.RUN_DB_TESTS === "1";

// staffId is set to a real seeded staff member in beforeAll (companies record who added them).
const superAdmin: StaffContext = {
  kind: "staff",
  staffId: "00000000-0000-0000-0000-000000000000",
  email: "test@petwealth.com",
  name: "Test",
  role: "super_admin",
  permissions: new Set(ALL_PERMISSIONS),
  via: "api",
};
const labTech = (): StaffContext => ({
  ...superAdmin,
  role: "lab_tech",
  permissions: new Set(DEFAULT_ROLE_PERMISSIONS.lab_tech),
});

const company = `Test Wholesale Co ${randomUUID().slice(0, 8)}`;
const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const TOTAL = 1234.56;
const CENTS = 123456;
const items = [
  { species: "dog", panel: "fecal", quantity: 10 },
  { species: "cat", panel: "oral", quantity: 5 },
] as const;

describe.skipIf(!run)("wholesale orders (db)", () => {
  const db = () => getDb();
  beforeAll(async () => {
    const [staff] = await db().select({ id: s.staffUsers.id }).from(s.staffUsers).limit(1);
    superAdmin.staffId = staff!.id;
  });
  const sideEffects = () =>
    Promise.all([
      db().select({ n: count() }).from(s.customers),
      db().select({ n: count() }).from(s.kits),
      db().select({ n: count() }).from(s.shipments),
      db().select({ n: count() }).from(s.notifications),
    ]).then((rows) => rows.map(([r]) => r!.n));

  afterAll(async () => {
    const accounts = await db()
      .select({ id: s.wholesaleAccounts.id })
      .from(s.wholesaleAccounts)
      .where(eq(s.wholesaleAccounts.name, company));
    if (accounts.length) {
      const ids = accounts.map((a) => a.id);
      await db().delete(s.orders).where(inArray(s.orders.wholesaleAccountId, ids));
      await db().delete(s.wholesaleAccounts).where(inArray(s.wholesaleAccounts.id, ids));
    }
    await db().$client.end();
  });

  it("records an order that counts in this month's revenue and kits, and nothing else", async () => {
    const [dash, report, effects] = await Promise.all([
      getDashboard(superAdmin, { range: "this_month" }),
      getMonthlyReport(superAdmin, {}),
      sideEffects(),
    ]);

    const created = await createWholesaleOrder(superAdmin, {
      newAccountName: company,
      orderDate: today,
      total: String(TOTAL),
      items: [...items],
      note: "PO 1234",
    });
    expect(created.account.name).toBe(company);

    // A record only: no customer, kits, shipments or emails.
    expect(await sideEffects()).toEqual(effects);
    const order = await db().query.orders.findFirst({
      where: eq(s.orders.id, created.id),
      with: { items: true },
    });
    expect(order).toMatchObject({
      source: "wholesale",
      customerId: null,
      wholesaleAccountId: created.account.id,
      totalCents: CENTS,
    });
    expect(order!.items.map((i) => i.quantity).sort((a, b) => a - b)).toEqual([5, 10]);
    const [audit] = await db()
      .select()
      .from(s.events)
      .where(and(eq(s.events.entityId, created.id), eq(s.events.type, "order.wholesale_recorded")));
    expect(audit).toMatchObject({ actorType: "staff", entityType: "order" });

    // Dashboard: revenue, today, orders and kits include it; average order value doesn't move.
    const after = await getDashboard(superAdmin, { range: "this_month" });
    expect(after.kpis.revenueCents.value - dash.kpis.revenueCents.value).toBe(CENTS);
    expect(after.kpis.revenueCents.wholesaleCents - dash.kpis.revenueCents.wholesaleCents).toBe(
      CENTS,
    );
    expect(after.kpis.todayRevenueCents.value - dash.kpis.todayRevenueCents.value).toBe(CENTS);
    expect(after.kpis.orders.value - dash.kpis.orders.value).toBe(1);
    expect(after.kpis.orders.wholesale - dash.kpis.orders.wholesale).toBe(1);
    expect(after.kpis.orders.kits - dash.kpis.orders.kits).toBe(15);
    expect(after.kpis.aovCents).toEqual(dash.kpis.aovCents);
    expect(after.kpis.customers).toEqual(dash.kpis.customers);
    expect(after.series.reduce((sum, b) => sum + b.revenueCents, 0)).toBe(
      after.kpis.revenueCents.value,
    );
    const n = (d: typeof dash, species: string, panel: string) =>
      d.kitsByPanel.find((r) => r.species === species && r.panel === panel)?.n ?? 0;
    expect(n(after, "dog", "fecal") - n(dash, "dog", "fecal")).toBe(10);
    expect(n(after, "cat", "oral") - n(dash, "cat", "oral")).toBe(5);

    // Reports: monthly revenue, the weekly chart, the wholesale channel and kits ordered.
    const r = await getMonthlyReport(superAdmin, {});
    expect(r.kpis.revenueCents.value - report.kpis.revenueCents.value).toBe(CENTS);
    expect(r.kpis.revenueCents.wholesale - report.kpis.revenueCents.wholesale).toBe(CENTS);
    expect(r.weeks.reduce((sum, w) => sum + w.revenueCents, 0)).toBe(r.kpis.revenueCents.value);
    expect(r.channels.find((c) => c.source === "wholesale")!.revenueCents).toBe(
      r.kpis.revenueCents.wholesale,
    );
    expect(r.kpis.kits.value - report.kpis.kits.value).toBe(15);
    expect(r.kpis.kits.wholesale - report.kpis.kits.wholesale).toBe(15);
    expect(r.kpis.newCustomers).toEqual(report.kpis.newCustomers);
    expect(r.journey.steps[0]!.n).toBe(report.journey.steps[0]!.n);

    // Lists: the Wholesale page, and the Orders list by company name.
    const detail = await getWholesaleOrder(superAdmin, created.id);
    expect(detail).toMatchObject({ kitCount: 15, totalCents: CENTS, account: { name: company } });
    const list = await listWholesaleOrders(superAdmin, { account: created.account.id });
    expect(list.items.map((o) => o.id)).toEqual([created.id]);
    const orders = await listOrders(superAdmin, { q: company });
    expect(orders.items).toEqual([
      expect.objectContaining({
        id: created.id,
        customer: null,
        wholesaleAccount: { id: created.account.id, name: company },
      }),
    ]);
  });

  it("reuses a company typed with different capitals", async () => {
    const second = await createWholesaleOrder(superAdmin, {
      newAccountName: company.toUpperCase(),
      orderDate: today,
      total: 10,
      items: [{ species: "dog", panel: "oral", quantity: 1 }],
    });
    const accounts = await listWholesaleAccounts(superAdmin);
    expect(accounts.filter((a) => a.name.toLowerCase() === company.toLowerCase())).toHaveLength(1);
    expect(second.account.name).toBe(company);
  });

  it("leaves wholesale out of today's comparison with yesterday", async () => {
    const yesterday = new Date(Date.now() - 864e5).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    const before = (await getDashboard(superAdmin, {})).kpis.todayRevenueCents;
    const made = [];
    for (const orderDate of [today, yesterday]) {
      made.push(
        await createWholesaleOrder(superAdmin, {
          newAccountName: company,
          orderDate,
          total: 5000,
          items: [{ species: "dog", panel: "fecal", quantity: 100 }],
        }),
      );
    }
    const after = (await getDashboard(superAdmin, {})).kpis.todayRevenueCents;
    // Today's total includes it; yesterday by now and the change don't move.
    expect(after.value - before.value).toBe(500000);
    expect(after.yesterdayWholesaleCents - before.yesterdayWholesaleCents).toBe(500000);
    expect(after.yesterdaySoFar).toBe(before.yesterdaySoFar);
    expect(after.changePct).toBe(before.changePct);
    await Promise.all(made.map((o) => deleteWholesaleOrder(superAdmin, o.id)));
  });

  it("removes a deleted order from revenue", async () => {
    const before = await getDashboard(superAdmin, { range: "this_month" });
    const extra = await createWholesaleOrder(superAdmin, {
      newAccountName: company,
      orderDate: today,
      total: 50,
      items: [{ species: "cat", panel: "fecal", quantity: 2 }],
    });
    await deleteWholesaleOrder(superAdmin, extra.id);
    const after = await getDashboard(superAdmin, { range: "this_month" });
    expect(after.kpis.revenueCents.value).toBe(before.kpis.revenueCents.value);
    await expect(getWholesaleOrder(superAdmin, extra.id)).rejects.toMatchObject({ status: 404 });
  });

  it("moves an edited order's revenue and kits, including to another month", async () => {
    const lastMonthDate = (() => {
      const [y, m] = today.split("-").map(Number) as [number, number];
      const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
      return `${prev}-15`;
    })();
    const lastMonth = lastMonthDate.slice(0, 7);
    const order = await createWholesaleOrder(superAdmin, {
      newAccountName: company,
      orderDate: today,
      total: 100,
      items: [{ species: "dog", panel: "respiratory", quantity: 4 }],
      note: "PO 1",
    });
    const [dash, thisReport, prevReport, effects] = await Promise.all([
      getDashboard(superAdmin, { range: "this_month" }),
      getMonthlyReport(superAdmin, {}),
      getMonthlyReport(superAdmin, { month: lastMonth }),
      sideEffects(),
    ]);

    // Same month: new total and kits replace the old ones.
    await updateWholesaleOrder(superAdmin, order.id, {
      accountId: order.account.id,
      orderDate: today,
      total: "250.50",
      items: [
        { species: "dog", panel: "respiratory", quantity: 1 },
        { species: "cat", panel: "fecal", quantity: 9 },
      ],
      note: "PO 2",
    });
    const after = await getDashboard(superAdmin, { range: "this_month" });
    expect(after.kpis.revenueCents.value - dash.kpis.revenueCents.value).toBe(25050 - 10000);
    expect(after.kpis.orders.value).toBe(dash.kpis.orders.value);
    expect(after.kpis.orders.kits - dash.kpis.orders.kits).toBe(10 - 4);
    const n = (d: typeof dash, species: string, panel: string) =>
      d.kitsByPanel.find((r) => r.species === species && r.panel === panel)?.n ?? 0;
    expect(n(after, "dog", "respiratory") - n(dash, "dog", "respiratory")).toBe(-3);
    expect(n(after, "cat", "fecal") - n(dash, "cat", "fecal")).toBe(9);
    const detail = await getWholesaleOrder(superAdmin, order.id);
    expect(detail).toMatchObject({
      totalCents: 25050,
      kitCount: 10,
      note: "PO 2",
      orderDate: today,
      number: order.number,
    });
    const [event] = detail.timeline;
    expect(event).toMatchObject({ type: "order.wholesale_updated", actorType: "staff" });
    expect(event!.payload).toMatchObject({
      totalCents: 25050,
      before: { totalCents: 10000, orderDate: today, note: "PO 1" },
    });

    // New month: it leaves this month and lands in last month.
    await updateWholesaleOrder(superAdmin, order.id, {
      accountId: order.account.id,
      orderDate: lastMonthDate,
      total: "250.50",
      items: [{ species: "cat", panel: "fecal", quantity: 10 }],
    });
    const [thisAfter, prevAfter] = await Promise.all([
      getMonthlyReport(superAdmin, {}),
      getMonthlyReport(superAdmin, { month: lastMonth }),
    ]);
    expect(thisAfter.kpis.revenueCents.value - thisReport.kpis.revenueCents.value).toBe(-10000);
    expect(thisAfter.kpis.kits.wholesale - thisReport.kpis.kits.wholesale).toBe(-4);
    expect(prevAfter.kpis.revenueCents.value - prevReport.kpis.revenueCents.value).toBe(25050);
    expect(prevAfter.kpis.revenueCents.wholesale - prevReport.kpis.revenueCents.wholesale).toBe(
      25050,
    );
    expect(prevAfter.kpis.kits.wholesale - prevReport.kpis.kits.wholesale).toBe(10);
    expect((await getWholesaleOrder(superAdmin, order.id)).note).toBeNull();

    // Still a record only.
    expect(await sideEffects()).toEqual(effects);
  });

  it("refuses edits with a future date, without the permission, or to customer orders", async () => {
    const order = await createWholesaleOrder(superAdmin, {
      newAccountName: company,
      orderDate: today,
      total: 10,
      items: [...items],
    });
    const tomorrow = new Date(Date.now() + 2 * 86_400_000).toLocaleDateString("en-CA", {
      timeZone: "America/New_York",
    });
    const input = { accountId: order.account.id, orderDate: today, total: 20, items: [...items] };
    await expect(
      updateWholesaleOrder(superAdmin, order.id, { ...input, orderDate: tomorrow }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(updateWholesaleOrder(labTech(), order.id, input)).rejects.toBeInstanceOf(AppError);
    const [shopifyOrder] = await db()
      .select({ id: s.orders.id })
      .from(s.orders)
      .where(eq(s.orders.source, "shopify"))
      .limit(1);
    await expect(updateWholesaleOrder(superAdmin, shopifyOrder!.id, input)).rejects.toMatchObject({
      status: 404,
    });
    expect((await getWholesaleOrder(superAdmin, order.id)).totalCents).toBe(1000);
  });

  it("refuses future dates, staff without the permission, and customer orders", async () => {
    const tomorrow = new Date(Date.now() + 2 * 86_400_000).toLocaleDateString("en-CA", {
      timeZone: "America/New_York",
    });
    await expect(
      createWholesaleOrder(superAdmin, {
        newAccountName: company,
        orderDate: tomorrow,
        total: 10,
        items: [...items],
      }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      createWholesaleOrder(labTech(), {
        newAccountName: company,
        orderDate: today,
        total: 10,
        items: [...items],
      }),
    ).rejects.toBeInstanceOf(AppError);
    const [shopifyOrder] = await db()
      .select({ id: s.orders.id })
      .from(s.orders)
      .where(eq(s.orders.source, "shopify"))
      .limit(1);
    await expect(deleteWholesaleOrder(superAdmin, shopifyOrder!.id)).rejects.toMatchObject({
      status: 404,
    });
  });
});
