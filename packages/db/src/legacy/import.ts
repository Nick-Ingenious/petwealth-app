/**
 * Import data from the old AWS app into this database (docs/LEGACY_MAPPING.md).
 *
 *   LEGACY_DATABASE_URL=postgres://...  DATABASE_URL=postgres://...  pnpm --filter @petwealth/db legacy:import [--apply] [--manifest <file>]
 *
 * - Reads the old database only (read-only session); never writes to it.
 * - Dry run by default: everything runs in one transaction that is rolled back,
 *   and the report shows what would happen. `--apply` commits.
 * - Safe to run again: rows are matched on legacy_id, so a rerun updates what it
 *   created before. Rows the new app created itself (same email, Shopify order,
 *   kit code, tracking number) are reused, never overwritten.
 * - Files in S3 (pet photos, return QR labels, report PDFs) are listed in a
 *   manifest for the file-copy step.
 */
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { panelsForTestType, type KitStatus, type Panel, type Species, type TestType } from "@petwealth/domain";
import { eq, isNotNull, sql } from "drizzle-orm";
import postgres from "postgres";
import { getDb, type Tx } from "../client";
import * as s from "../schema";
import * as t from "./transform";
import { fetchShopifyOrderStates, type ShopifyOrderState } from "./shopify-status";
import { BatchWriter } from "./writer";

type Row = t.Row;

// ── Report ─────────────────────────────────────────────────────────────

export class Report {
  readonly counts = new Map<string, Map<string, number>>();
  readonly examples = new Map<string, string[]>();

  add(entity: string, outcome: string, n = 1) {
    const m = this.counts.get(entity) ?? new Map<string, number>();
    m.set(outcome, (m.get(outcome) ?? 0) + n);
    this.counts.set(entity, m);
  }

  get(entity: string, outcome: string): number {
    return this.counts.get(entity)?.get(outcome) ?? 0;
  }

  /** Count a skipped row and keep a few examples of why. */
  skip(entity: string, reason: string, example?: string) {
    this.add(entity, `skipped: ${reason}`);
    if (example) {
      const key = `${entity}: ${reason}`;
      const list = this.examples.get(key) ?? [];
      if (list.length < 5) list.push(example);
      this.examples.set(key, list);
    }
  }

  print(title: string) {
    console.log(`\n${title}`);
    for (const [entity, m] of this.counts) {
      console.log(`  ${entity}`);
      for (const [outcome, n] of m) console.log(`    ${outcome.padEnd(64)} ${n}`);
    }
    if (this.examples.size) {
      console.log("\n  Examples of skipped rows (old ids):");
      for (const [key, list] of this.examples) console.log(`    ${key}: ${list.join(", ")}`);
    }
  }
}

// ── Reading the old database ───────────────────────────────────────────

export interface LegacyData {
  users: Row[];
  animal: Row[];
  breeds: Row[];
  orders: Row[];
  order_kits: Row[];
  order_comments: Row[];
  logistic_kits: Row[];
  tests: Row[];
  tests_status_history: Row[];
  pet_score: Row[];
  pdf_reports: Row[];
  fedex_return_shipments: Row[];
  lab_rerun_queue: Row[];
}

export const LEGACY_TABLES: (keyof LegacyData)[] = [
  "users",
  "animal",
  "breeds",
  "orders",
  "order_kits",
  "order_comments",
  "logistic_kits",
  "tests",
  "tests_status_history",
  "pet_score",
  "pdf_reports",
  "fedex_return_shipments",
  "lab_rerun_queue",
];

/** Secrets never leave the old database, even into memory. */
const DROP_COLUMNS: Partial<Record<keyof LegacyData, string[]>> = {
  users: ["password_hash"],
  fedex_return_shipments: ["processing_token", "email_claim_token"],
};

/** Unallocated inventory (most of logistic_kits) is never imported, so it isn't read. */
const WHERE: Partial<Record<keyof LegacyData, string>> = {
  logistic_kits: "t.status is distinct from 'generated'",
};

/**
 * A read replica cancels queries that clash with changes it's replaying
 * ("conflict with recovery", SQLSTATE 40001). Those are safe to retry.
 */
async function withRetry<T>(fn: () => Promise<T>, attempts = 5): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (i >= attempts || (code !== "40001" && code !== "40P01")) throw e;
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

/**
 * Whole rows as JSON (to_jsonb), so a column the old schema lacks reads as
 * undefined instead of failing. Missing tables read as empty.
 */
export async function readLegacy(url: string, log: (m: string) => void = console.log): Promise<LegacyData> {
  const src = postgres(url, { max: 2, connect_timeout: 15, connection: { default_transaction_read_only: true }, onnotice: () => {} });
  try {
    const data = {} as LegacyData;
    for (const table of LEGACY_TABLES) {
      const [exists] = await src`select to_regclass(${`public.${table}`}) is not null as ok`;
      if (!exists?.ok) {
        log(`  old table ${table} not found, treated as empty`);
        data[table] = [];
        continue;
      }
      const drop = (DROP_COLUMNS[table] ?? []).map((c) => ` - '${c}'`).join("");
      const where = WHERE[table] ? ` where ${WHERE[table]}` : "";
      const rows = await withRetry(() => src.unsafe(`select (to_jsonb(t.*)${drop}) as r from public.${table} t${where}`));
      data[table] = rows.map((x) => x.r as Row);
      log(`  read ${table.padEnd(24)} ${rows.length}`);
    }
    return data;
  } finally {
    await src.end();
  }
}

// ── Import ─────────────────────────────────────────────────────────────

export interface FileToCopy {
  kind: "pet_photo" | "return_label" | "report_pdf";
  targetId: string;
  legacyId: string;
  source: string;
}

class Rollback extends Error {}

export interface ImportResult {
  report: Report;
  files: FileToCopy[];
}

type LegacyTable =
  | typeof s.customers
  | typeof s.addresses
  | typeof s.pets
  | typeof s.orders
  | typeof s.orderItems
  | typeof s.kits
  | typeof s.shipments
  | typeof s.labResults
  | typeof s.aiReports
  | typeof s.rerunQueue;

/** Map of legacy_id → id for one table. */
async function legacyIds(tx: Tx, table: LegacyTable): Promise<Map<string, string>> {
  const rows = await tx.select({ id: table.id, legacyId: table.legacyId }).from(table).where(isNotNull(table.legacyId));
  return new Map(rows.map((r) => [r.legacyId!, r.id]));
}

export interface ImportOptions {
  apply: boolean;
  /**
   * Where each Shopify order stands in Shopify (by Shopify order id). The old app
   * never recorded shipping, so without this every old order imports as fulfilled.
   */
  shopify?: Map<string, ShopifyOrderState>;
  /**
   * Without Shopify access: Shopify orders placed since this date (and not yet tracked
   * here) import as open with kits waiting to ship. The admin's Sync shipping then asks
   * Shopify about each one and closes those that shipped.
   */
  openSince?: Date;
}

export async function runImport(data: LegacyData, opts: ImportOptions): Promise<ImportResult> {
  const report = new Report();
  const files: FileToCopy[] = [];
  try {
    await getDb().transaction(async (tx) => {
      await importAll(tx, data, report, files, opts.shopify ?? new Map(), opts.openSince);
      if (!opts.apply) throw new Rollback();
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
  return { report, files };
}

const upper = (v: unknown) => String(v ?? "").trim().toUpperCase();

async function importAll(tx: Tx, d: LegacyData, report: Report, files: FileToCopy[], shopify: Map<string, ShopifyOrderState>, openSince?: Date) {
  // Writes are queued and sent in batches at the end (see writer.ts).
  const w = new BatchWriter();
  const ids = {
    customers: await legacyIds(tx, s.customers),
    addresses: await legacyIds(tx, s.addresses),
    pets: await legacyIds(tx, s.pets),
    orders: await legacyIds(tx, s.orders),
    orderItems: await legacyIds(tx, s.orderItems),
    kits: await legacyIds(tx, s.kits),
    shipments: await legacyIds(tx, s.shipments),
    labResults: await legacyIds(tx, s.labResults),
    aiReports: await legacyIds(tx, s.aiReports),
    rerunQueue: await legacyIds(tx, s.rerunQueue),
  };

  // Customers this import created before, by email (their merged group's smallest id can change between runs).
  const importedByEmail = new Map(
    (await tx.select({ id: s.customers.id, email: s.customers.email, legacyId: s.customers.legacyId }).from(s.customers).where(isNotNull(s.customers.legacyId))).map(
      (c) => [c.email.toLowerCase(), c.id],
    ),
  );
  // Rows the new app created itself, by natural key: reused, never overwritten.
  const native = {
    customerByEmail: new Map(
      (await tx.select({ id: s.customers.id, email: s.customers.email, legacyId: s.customers.legacyId }).from(s.customers))
        .filter((c) => !c.legacyId)
        .map((c) => [c.email.toLowerCase(), c.id]),
    ),
    orderByShopifyId: new Map(
      (await tx.select({ id: s.orders.id, sid: s.orders.shopifyOrderId, legacyId: s.orders.legacyId }).from(s.orders).where(isNotNull(s.orders.shopifyOrderId)))
        .filter((o) => !o.legacyId)
        .map((o) => [o.sid!, o.id]),
    ),
    kitByCode: new Map(
      (await tx.select({ id: s.kits.id, code: s.kits.code, legacyId: s.kits.legacyId }).from(s.kits).where(isNotNull(s.kits.code)))
        .filter((k) => !k.legacyId)
        .map((k) => [k.code!, k.id]),
    ),
    shipmentByKey: new Map<string, string>(
      (
        await tx
          .select({ id: s.shipments.id, carrier: s.shipments.carrier, tn: s.shipments.trackingNumber, rma: s.shipments.rmaNumber, legacyId: s.shipments.legacyId })
          .from(s.shipments)
      )
        .filter((x) => !x.legacyId)
        .flatMap((x) => [...(x.tn ? [[`${x.carrier}|${x.tn}`, x.id] as const] : []), ...(x.rma ? [[`rma|${x.rma}`, x.id] as const] : [])]),
    ),
  };
  // Kits already on each order line (by line and panel), and orders with kits still waiting to ship.
  const kitsOnLine = new Map<string, number>();
  const waitingToShip = new Set<string>();
  const ordersWithKits = new Set<string>();
  for (const k of await tx
    .select({ orderId: s.kits.orderId, orderItemId: s.kits.orderItemId, panel: s.kits.panel, status: s.kits.status, code: s.kits.code })
    .from(s.kits)
    .where(isNotNull(s.kits.orderId))) {
    ordersWithKits.add(k.orderId!);
    if (k.orderItemId) kitsOnLine.set(`${k.orderItemId}:${k.panel}`, (kitsOnLine.get(`${k.orderItemId}:${k.panel}`) ?? 0) + 1);
    if (!k.code && (k.status === "ordered" || k.status === "label_created")) waitingToShip.add(k.orderId!);
  }
  const legacyEvents = new Set(
    (await tx.execute<{ k: string }>(sql`select payload->>'legacyId' as k from events where payload ? 'legacyId'`)).map((r) => r.k),
  );

  // ── Customers (decision 1: merge accounts that share an email) ───────
  const customerByAuth0 = new Map<string, string>();
  const customerByUserId = new Map<string, string>();
  const customerByEmail = new Map<string, string>();
  const groups = new Map<string, Row[]>();
  // Staff are added by hand, but a staff member who is also a pet parent in
  // the old app (their own pets or kits) still comes in as a customer.
  const owners = new Set(
    [
      ...d.animal.map((p) => p.owner_user_id),
      ...d.tests.map((x) => x.owner_id),
      ...d.orders.map((o) => o.user_id),
      ...d.fedex_return_shipments.map((r) => r.owner_user_id),
    ]
      .map(t.str)
      .filter(Boolean),
  );
  for (const u of d.users) {
    const kind = t.userKind(u);
    if (kind === "staff" && t.lowerEmail(u.email) && (owners.has(String(u.id)) || owners.has(t.str(u.auth0_user_id) ?? ""))) {
      report.add("customers", "staff who are also pet parents (imported as customers)");
    } else if (kind === "staff") {
      report.add("customers", "skipped: staff (added by hand)");
      continue;
    }
    if (kind === "skip") {
      report.skip("customers", "placeholder, seed or no email", String(u.id));
      continue;
    }
    const email = t.lowerEmail(u.email)!;
    groups.set(email, [...(groups.get(email) ?? []), u]);
  }
  for (const [email, group] of groups) {
    if (group.length > 1) report.add("customers", "old accounts merged into another (same email)", group.length - 1);
    const u = t.mergeUsers(group);
    const legacyId = t.groupLegacyId(group);
    const values = {
      email,
      firstName: t.str(u.first_name),
      lastName: t.str(u.last_name),
      phone: t.str(u.phone),
      smsOptIn: t.smsOptIn(u),
      status: u.is_active === false ? ("disabled" as const) : ("active" as const),
      customerType: t.customerType(u),
      onboardedAt: t.bool(u.first_time_login) === false || t.str(u.last_login) ? (t.utc(u.last_login) ?? t.utc(u.created_at)) : null,
    };
    let id = ids.customers.get(legacyId) ?? importedByEmail.get(email);
    if (id) {
      w.update(s.customers, id, { ...values, legacyId });
      report.add("customers", "updated");
    } else if ((id = native.customerByEmail.get(email))) {
      report.add("customers", "already in new app (reused)");
    } else {
      id = w.insert(s.customers, { ...values, legacyId, createdAt: t.utc(u.created_at) ?? new Date() });
      ids.customers.set(legacyId, id);
      report.add("customers", "created");
    }
    customerByEmail.set(email, id);
    for (const g of group) {
      customerByUserId.set(String(g.id), id);
      const a0 = t.str(g.auth0_user_id);
      if (a0) customerByAuth0.set(a0, id);
    }
  }
  const ownerOf = (auth0OrId: unknown): string | null => {
    const k = t.str(auth0OrId);
    return k ? (customerByAuth0.get(k) ?? customerByUserId.get(k) ?? null) : null;
  };

  // ── Addresses ────────────────────────────────────────────────────────
  const addressKeys = new Map<string, Map<string, string>>(); // customer id → address key → address id
  for (const a of await tx.select().from(s.addresses)) {
    const m = addressKeys.get(a.customerId) ?? new Map<string, string>();
    m.set(t.addressKey(a), a.id);
    addressKeys.set(a.customerId, m);
  }
  const putAddress = async (customerId: string, raw: unknown, legacyId: string, makeDefault: boolean): Promise<string | null> => {
    const a = t.normalizeAddress(raw);
    if (!a) {
      if (t.json(raw)) report.skip("addresses", "incomplete (needs street, city, state and ZIP)", legacyId);
      return null;
    }
    const m = addressKeys.get(customerId) ?? new Map<string, string>();
    addressKeys.set(customerId, m);
    const known = ids.addresses.get(legacyId) ?? m.get(t.addressKey(a));
    if (known) return known;
    const id = w.insert(s.addresses, { ...a, customerId, legacyId, isDefault: makeDefault && m.size === 0 });
    ids.addresses.set(legacyId, id);
    m.set(t.addressKey(a), id);
    report.add("addresses", "created");
    return id;
  };
  for (const u of d.users) {
    const customerId = customerByUserId.get(String(u.id));
    if (!customerId) continue;
    await putAddress(customerId, u.shipping_address, `u:${u.id}:ship`, true);
    await putAddress(customerId, u.billing_address, `u:${u.id}:bill`, false);
  }

  // ── Pets ─────────────────────────────────────────────────────────────
  const breedName = new Map(d.breeds.map((b) => [String(b.id), t.str(b.name)]));
  const referencedPets = new Set(
    [...d.tests.map((x) => t.str(x.animal_id)), ...d.pet_score.map((x) => t.str(x.pet_id))].filter((x): x is string => x !== null),
  );
  const petByOldId = new Map<string, { id: string; species: Species }>();
  for (const p of d.animal) {
    const oldId = String(p.id);
    const customerId = ownerOf(p.owner_user_id);
    if (!customerId) {
      report.skip("pets", "no owner (decision 2)", oldId);
      continue;
    }
    if (t.petDeleted(p) && !referencedPets.has(oldId)) {
      report.skip("pets", "deleted in old app", oldId);
      continue;
    }
    const species = t.petSpecies(p);
    if (!species) {
      report.skip("pets", `not a dog or cat (decision 3)`, `${oldId} (${t.str(p.species) ?? t.str(p.type) ?? "blank"})`);
      continue;
    }
    const weight = Number(p.weight_pounds);
    const values = {
      customerId,
      name: t.str(p.name) ?? "Pet",
      species,
      breed: breedName.get(String(p.breed_id)) ?? t.str(p.breed),
      dateOfBirth: t.petDateOfBirth(p),
      sex: t.petSex(p.gender),
      spayedNeutered: t.bool(p.spayed), // decision 6: as stored
      weightLbs: t.str(p.weight_pounds) !== null && Number.isFinite(weight) ? weight : null,
      microchip: t.str(p.microchip),
      vetNotes: t.str(p.vet_notes),
      notes: t.str(p.additional_notes),
    };
    let id = ids.pets.get(oldId);
    if (id) {
      w.update(s.pets, id, values);
      report.add("pets", "updated");
    } else {
      id = w.insert(s.pets, { ...values, legacyId: oldId, createdAt: t.utc(p.created_at) ?? new Date() });
      ids.pets.set(oldId, id);
      report.add("pets", "created");
    }
    petByOldId.set(oldId, { id, species });
    if (t.isCustomPhoto(p)) files.push({ kind: "pet_photo", targetId: id, legacyId: oldId, source: t.str(p.photo_url)! });
  }

  // ── Products (one per species and test type) ─────────────────────────
  const products = await tx.select().from(s.products);
  const productFor = async (species: Species, testType: TestType, name: string | null, priceCents: number) => {
    const found =
      products.find((p) => p.species === species && p.testType === testType && p.active) ??
      products.find((p) => p.species === species && p.testType === testType);
    if (found) return found;
    const [row] = await tx
      .insert(s.products)
      .values({
        sku: `LEGACY-${species === "dog" ? "C" : "F"}-${testType.toUpperCase()}`,
        name: name ?? `${species} ${testType} kit`,
        species,
        testType,
        priceCents,
      })
      .returning();
    products.push(row!);
    report.add("products", "created for old orders");
    return row!;
  };

  // ── Orders and line items ────────────────────────────────────────────
  interface OrderRef {
    id: string;
    customerId: string;
    legacy: boolean;
    row: Row;
    status: "open" | "fulfilled" | "cancelled";
  }
  const cancelledOrders: string[] = [];
  const orderByOldId = new Map<string, OrderRef>();
  const itemByKey = new Map<string, { id: string; species: Species; testType: TestType; quantity: number }>();
  const orderKitsByOrder = new Map<string, Row[]>();
  for (const ok of d.order_kits) orderKitsByOrder.set(String(ok.order_id), [...(orderKitsByOrder.get(String(ok.order_id)) ?? []), ok]);

  const importedShopify = new Map<string, OrderRef>();
  const ordersOldestFirst = [...d.orders].sort((a, b) => Number(a.id) - Number(b.id));
  for (const o of ordersOldestFirst) {
    const oldId = String(o.id);
    const email = t.lowerEmail(o.user_email);
    let customerId = ownerOf(o.user_id) ?? (email ? (customerByEmail.get(email) ?? native.customerByEmail.get(email) ?? null) : null);
    if (!customerId && email) {
      // Guest Shopify order: create the customer from the order.
      const ship = t.json<Row>(o.shipping_address) ?? {};
      const legacyId = `guest:${email}`;
      // Also by email: a guest who later made an account was imported under that account.
      customerId = ids.customers.get(legacyId) ?? importedByEmail.get(email) ?? null;
      if (!customerId) {
        customerId = w.insert(s.customers, {
            email,
            firstName: t.str(ship.first_name),
            lastName: t.str(ship.last_name),
            phone: t.str(ship.phone),
            legacyId,
            createdAt: t.utc(o.created_at) ?? new Date(),
          });
        ids.customers.set(legacyId, customerId);
        report.add("customers", "created from a guest order");
      }
      customerByEmail.set(email, customerId);
    }
    if (!customerId) {
      report.skip("orders", "no customer and no email (decision 2)", oldId);
      continue;
    }

    const shopifyOrderId = t.str(o.shopify_order_id);
    // The old app never recorded shipping, so Shopify says which orders still have kits to ship.
    // An order with kits still waiting stays open until a Shopify fulfilment ships them.
    let status: OrderRef["status"] = t.orderStatus(o.status);
    const inShopify = shopifyOrderId ? shopify.get(shopifyOrderId) : undefined;
    const existingId = ids.orders.get(oldId);
    const placed = t.utc(o.created_at);
    if (status !== "cancelled" && inShopify) status = inShopify;
    else if (status !== "cancelled" && existingId && ordersWithKits.has(existingId)) status = waitingToShip.has(existingId) ? "open" : "fulfilled";
    else if (status !== "cancelled" && shopifyOrderId && openSince && placed && placed >= openSince) status = "open";
    if (status === "fulfilled" && existingId && waitingToShip.has(existingId)) status = "open";
    // The old app sometimes stored the same Shopify order twice: keep the first.
    const firstCopy = shopifyOrderId ? importedShopify.get(shopifyOrderId) : undefined;
    if (firstCopy) {
      report.skip("orders", "same Shopify order stored twice in the old app (kept the first)", oldId);
      orderByOldId.set(oldId, { ...firstCopy, legacy: false });
      continue;
    }
    const nativeId = shopifyOrderId ? native.orderByShopifyId.get(shopifyOrderId) : undefined;
    if (nativeId && !ids.orders.get(oldId)) {
      report.add("orders", "already in new app (reused)");
      orderByOldId.set(oldId, { id: nativeId, customerId, legacy: false, row: o, status });
      importedShopify.set(shopifyOrderId!, orderByOldId.get(oldId)!);
      continue;
    }

    const lines = t.orderLines(o);
    const total = t.cents(o.total_amount);
    const shipping = t.cents(o.shipping_cost);
    const tax = t.cents(o.tax_amount);
    const discount = t.cents(o.discount_amount);
    const linesSum = lines.reduce((n, l) => n + l.unitPriceCents * l.quantity, 0);
    const subtotal = Math.max(0, total - shipping - tax + discount);
    if (lines.length && Math.abs(linesSum - subtotal) > 1) report.skip("orders", "line items don't add up to the order total (kept the total)", oldId);
    const shippingAddressId = await putAddress(customerId, o.shipping_address, `o:${oldId}:ship`, false);
    const placedAt = t.utc(o.created_at) ?? new Date();
    const values = {
      customerId,
      status,
      source: t.orderSource(o),
      subtotalCents: subtotal,
      discountCents: discount,
      shippingCents: shipping,
      taxCents: tax,
      totalCents: total,
      shippingAddressId,
      placedAt,
      cancelledAt: status === "cancelled" ? (t.utc(o.updated_at) ?? placedAt) : null,
      shopifyOrderId,
      legacyOrderNumber: t.str(o.order_id),
    };
    let id = existingId;
    if (id) {
      w.update(s.orders, id, values);
      report.add("orders", "updated");
    } else {
      id = w.insert(s.orders, { ...values, legacyId: oldId, createdAt: placedAt });
      ids.orders.set(oldId, id);
      report.add("orders", "created");
    }
    orderByOldId.set(oldId, { id, customerId, legacy: true, row: o, status });
    if (shopifyOrderId) importedShopify.set(shopifyOrderId, orderByOldId.get(oldId)!);
    if (status === "cancelled") cancelledOrders.push(id);

    // Lines that don't name the species: take it from the order's kit codes.
    const kitSpecies = (orderKitsByOrder.get(oldId) ?? []).map((k) => t.parseLegacyKitCode(upper(k.kit_number)).species).find((x) => x !== null) ?? null;
    for (const line of lines) {
      const key = `${oldId}:${line.index}`;
      const species = line.species ?? kitSpecies;
      if (!species || !line.testType) {
        report.skip("order items", "product not recognised as a dog or cat kit", `${oldId}#${line.index} ${line.name ?? line.sku ?? ""}`.trim());
        continue;
      }
      const product = await productFor(species, line.testType, line.name, line.unitPriceCents);
      const itemValues = { orderId: id, productId: product.id, quantity: line.quantity, unitPriceCents: line.unitPriceCents };
      let itemId = ids.orderItems.get(key);
      if (itemId) {
        w.update(s.orderItems, itemId, itemValues);
        report.add("order items", "updated");
      } else {
        itemId = w.insert(s.orderItems, { ...itemValues, legacyId: key });
        ids.orderItems.set(key, itemId);
        report.add("order items", "created");
      }
      itemByKey.set(key, { id: itemId, species, testType: line.testType, quantity: line.quantity });

      // Open order: one kit per panel per unit waiting to ship, as the new app creates for a Shopify
      // order. A Shopify fulfilment then ships them, and the customer's registration fills in the code.
      if (status !== "open") continue;
      for (const panel of panelsForTestType(line.testType)) {
        for (let n = kitsOnLine.get(`${itemId}:${panel}`) ?? 0; n < line.quantity; n++) {
          const legacyId = `ph:${key}:${panel}:${n}`;
          const kitId = w.insert(s.kits, { orderId: id, orderItemId: itemId, customerId, species, panel, status: "ordered", statusChangedAt: placedAt, legacyId, createdAt: placedAt });
          w.insert(s.events, {
            entityType: "kit",
            entityId: kitId,
            type: "kit.created",
            actorType: "system",
            actorLabel: "Old app",
            payload: { source: "Shopify order from the old app, not shipped yet", legacyId },
            occurredAt: placedAt,
          });
          kitsOnLine.set(`${itemId}:${panel}`, n + 1);
          report.add("kits", "waiting to ship (open Shopify order)");
        }
      }
    }
  }

  // ── Kits ─────────────────────────────────────────────────────────────
  const testByCode = new Map(d.tests.map((x) => [upper(x.kit_code), x]));
  const orderKitByCode = new Map(d.order_kits.filter((x) => t.str(x.kit_number)).map((x) => [upper(x.kit_number), x]));
  const logisticByCode = new Map(d.logistic_kits.filter((x) => t.str(x.kit_id)).map((x) => [upper(x.kit_id), x]));
  const scoreByCode = new Map(d.pet_score.map((x) => [upper(x.test_id), x]));
  const historyByCode = new Map<string, Row[]>();
  for (const h of d.tests_status_history) historyByCode.set(upper(h.kit_code), [...(historyByCode.get(upper(h.kit_code)) ?? []), h]);
  const kitByCode = new Map<string, string>();
  const usersByAuth0 = new Map(d.users.filter((u) => t.str(u.auth0_user_id)).map((u) => [t.str(u.auth0_user_id)!, u]));
  // Who made each already-imported change, to correct labels from earlier runs.
  const historyActors: { key: string; actorType: string; actorLabel: string }[] = [];
  // Codes that reached a customer or an order. Unallocated inventory isn't imported.
  const codes = new Set([...testByCode.keys(), ...orderKitByCode.keys()].filter(Boolean));

  for (const code of codes) {
    const test = testByCode.get(code);
    const ok = orderKitByCode.get(code);
    const order = ok ? orderByOldId.get(String(ok.order_id)) : undefined;
    const lk = logisticByCode.get(code);
    const pet = test ? petByOldId.get(String(test.animal_id)) : undefined;
    const customerId = (test ? ownerOf(test.owner_id) : null) ?? order?.customerId ?? null;
    if (!customerId) {
      report.skip("kits", "no owner (decision 2)", code);
      continue;
    }
    const parsed = t.parseLegacyKitCode(code);
    const itemKey = ok ? `${ok.order_id}:${ok.order_product_index}` : null;
    const item = itemKey ? itemByKey.get(itemKey) : undefined;
    const lkSpecies = t.str(lk?.species)?.toLowerCase();
    const species: Species | null =
      parsed.species ?? (lkSpecies === "canine" ? "dog" : lkSpecies === "feline" ? "cat" : null) ?? pet?.species ?? item?.species ?? null;
    const panel: Panel | null =
      parsed.panel ??
      t.panelFromText(test?.kit_type) ??
      t.panelFromText(ok?.kit_type) ??
      (item && item.testType !== "complete" ? item.testType : null);
    if (!species || !panel) {
      report.skip("kits", "not a dog or cat fecal, oral or respiratory kit (decision 3)", code);
      continue;
    }
    const fromTest = test ? t.kitStatusFromTest(test.status) : null;
    if (test && !fromTest) report.skip("kits", "unknown old status, imported as activated", `${code} (${t.str(test.status)})`);
    let status: KitStatus = test ? (fromTest ?? "activated") : t.kitStatusFromOrder(order?.row);
    const score = scoreByCode.get(code);
    if (score && status !== "cancelled" && status !== "rerun") status = "completed";
    const history = [...(historyByCode.get(code) ?? [])].sort((a, b) => (t.utc(a.changed_at)?.getTime() ?? 0) - (t.utc(b.changed_at)?.getTime() ?? 0));
    const values = {
      code,
      orderId: order?.id ?? null,
      orderItemId: item?.id ?? null,
      customerId,
      petId: pet?.id ?? null,
      species,
      panel,
      status,
      statusChangedAt: t.utc(history.at(-1)?.changed_at) ?? t.utc(test?.updated_at) ?? t.utc(order?.row.updated_at) ?? new Date(),
      shippedAt: t.utc(order?.row.shipped_at),
      activatedAt: t.utc(test?.created_at),
      receivedAt: t.utc(test?.received_at_lab_at),
      completedAt: score ? t.utc(score.created_at) : null,
    };
    const legacyId = `kit:${code}`;
    let id = ids.kits.get(legacyId);
    if (id) {
      // Don't clear an order link or ship date found earlier (a matched Shopify kit, below).
      // Or put back a wrong ID staff have replaced (replaceKitCode): the legacy ID already matched it.
      const { code: _code, orderId, orderItemId, shippedAt, ...rest } = values;
      w.update(s.kits, id, { ...rest, ...(orderId ? { orderId, orderItemId } : {}), ...(shippedAt ? { shippedAt } : {}) });
      report.add("kits", "updated");
    } else if ((id = native.kitByCode.get(code))) {
      report.add("kits", "already in new app (reused)");
    } else {
      id = w.insert(s.kits, { ...values, legacyId, createdAt: t.utc(test?.created_at) ?? t.utc(ok?.created_at) ?? values.statusChangedAt });
      ids.kits.set(legacyId, id);
      report.add("kits", "created");
    }
    kitByCode.set(code, id);

    // Kit history → timeline events (decision 8).
    for (const h of history) {
      const key = `tsh:${h.id}`;
      const actor = t.actorFor(h.changed_by, usersByAuth0);
      if (legacyEvents.has(key)) {
        historyActors.push({ key, ...actor });
        continue;
      }
      w.insert(s.events, {
        entityType: "kit",
        entityId: id,
        type: "kit.status_changed",
        ...actor,
        payload: { to: t.kitStatusFromTest(h.status) ?? t.str(h.status), legacyStatus: t.str(h.status), legacyId: key },
        occurredAt: t.utc(h.changed_at) ?? new Date(),
      });
      legacyEvents.add(key);
      report.add("history", "kit status changes");
    }
  }

  // ── Shipments ────────────────────────────────────────────────────────
  const touchedShipments = new Set<string>();
  const putShipment = async (legacyId: string, naturalKeys: string[], values: Omit<typeof s.shipments.$inferInsert, "legacyId">, kitIds: string[]) => {
    let id = ids.shipments.get(legacyId);
    if (id && touchedShipments.has(legacyId)) {
      // Several kits returned in one mailer share a shipment: just link this kit.
    } else if (id) {
      w.update(s.shipments, id, values);
      report.add("shipments", "updated");
    } else if ((id = naturalKeys.map((k) => native.shipmentByKey.get(k)).find(Boolean))) {
      report.add("shipments", "already in new app (reused)");
      return id;
    } else {
      id = w.insert(s.shipments, { ...values, legacyId });
      ids.shipments.set(legacyId, id);
      for (const k of naturalKeys) native.shipmentByKey.set(k, id);
      report.add("shipments", `created (${values.direction})`);
    }
    touchedShipments.add(legacyId);
    for (const kitId of kitIds) w.link(s.shipmentKits, { shipmentId: id!, kitId });
    return id;
  };

  const kitsOfOrder = new Map<string, string[]>();
  for (const [code, kitId] of kitByCode) {
    const ok = orderKitByCode.get(code);
    if (ok) kitsOfOrder.set(String(ok.order_id), [...(kitsOfOrder.get(String(ok.order_id)) ?? []), kitId]);
  }
  for (const [oldId, order] of orderByOldId) {
    const o = order.row;
    const tn = t.str(o.tracking_number);
    if (!tn || !order.legacy) continue;
    const carrier = t.carrierName(o.carrier);
    await putShipment(
      `o:${oldId}`,
      [`${carrier}|${tn}`],
      {
        direction: "outbound",
        carrier,
        trackingNumber: tn,
        trackingUrl: t.str(o.tracking_url),
        customerId: order.customerId,
        orderId: order.id,
        status: t.trackingStatus(o.tracking_status, o.delivered_at),
        pickedUpAt: t.utc(o.shipped_at),
        deliveredAt: t.utc(o.delivered_at),
        createdAt: t.utc(o.shipped_at) ?? t.utc(o.updated_at) ?? new Date(),
      },
      kitsOfOrder.get(oldId) ?? [],
    );
  }

  const kitsOfReturn = new Map<string, string[]>();
  for (const test of d.tests) {
    const rid = t.str(test.fedex_return_shipment_id);
    const kitId = kitByCode.get(upper(test.kit_code));
    if (rid && kitId) kitsOfReturn.set(rid, [...(kitsOfReturn.get(rid) ?? []), kitId]);
  }
  for (const r of d.fedex_return_shipments) {
    const rid = String(r.id);
    const customerId = ownerOf(r.owner_user_id) ?? customerByEmail.get(t.lowerEmail(r.customer_email) ?? "") ?? null;
    if (!customerId) {
      report.skip("shipments", "return with no owner (decision 2)", rid);
      continue;
    }
    const tn = t.str(r.tracking_number);
    const rma = t.str(r.rma_number);
    const label = t.str(r.qr_image_url);
    const id = await putShipment(
      `f:${rid}`,
      [...(tn ? [`fedex|${tn}`] : []), ...(rma ? [`rma|${rma}`] : [])],
      {
        direction: "return",
        carrier: "fedex",
        rmaNumber: rma,
        trackingNumber: tn,
        customerId,
        status: t.returnShipmentStatus(r.status),
        statusDetail: t.str(r.fedex_status),
        error: t.str(r.last_error),
        labelFormat: label ? "qr_png" : null,
        pickedUpAt: t.utc(r.first_scan_at),
        lastTrackedAt: t.utc(r.last_synced_at),
        createdAt: t.utc(r.created_at) ?? new Date(),
      },
      kitsOfReturn.get(rid) ?? [],
    );
    if (label) files.push({ kind: "return_label", targetId: id, legacyId: `f:${rid}`, source: label });
  }
  // Older returns (before FedEx returns): tracking stored on the kit itself.
  for (const test of d.tests) {
    const tn = t.str(test.tracking_number);
    if (!tn || t.str(test.fedex_return_shipment_id)) continue;
    const kitId = kitByCode.get(upper(test.kit_code));
    const customerId = ownerOf(test.owner_id);
    if (!kitId || !customerId) continue;
    const carrier = t.carrierName(test.carrier);
    await putShipment(
      `r:${carrier}:${tn}`,
      [`${carrier}|${tn}`],
      {
        direction: "return",
        carrier,
        trackingNumber: tn,
        trackingUrl: t.str(test.tracking_url),
        customerId,
        status: t.trackingStatus(test.tracking_status, test.delivered_at),
        pickedUpAt: t.utc(test.shipped_at),
        deliveredAt: t.utc(test.delivered_at),
        createdAt: t.utc(test.shipped_at) ?? t.utc(test.updated_at) ?? new Date(),
      },
      [kitId],
    );
  }

  // ── Lab results and AI summaries ─────────────────────────────────────
  const pdfByCode = new Map(d.pdf_reports.map((p) => [upper(p.test_id ?? p.kit_code), t.str(p.s3_url) ?? t.str(p.pdf_url)]));
  for (const score of d.pet_score) {
    const code = upper(score.test_id);
    const kitId = kitByCode.get(code);
    if (!kitId) {
      report.skip("lab results", "kit not imported (no owner, or not a supported panel)", code);
      continue;
    }
    const legacyId = `ps:${score.id}`;
    const reportedAt = t.utc(score.created_at) ?? new Date();
    const values = {
      kitId,
      status: "released" as const,
      healthStatus: t.healthStatus(score.health_status),
      panelCode: t.str(score.kit_type),
      targets: t.targetsFromScore(score),
      raw: t.withoutPii(score),
      reportedAt,
      releasedAt: reportedAt,
    };
    let id = ids.labResults.get(legacyId);
    if (id) {
      w.update(s.labResults, id, values);
      report.add("lab results", "updated");
    } else {
      id = w.insert(s.labResults, { ...values, legacyId, createdAt: reportedAt });
      ids.labResults.set(legacyId, id);
      report.add("lab results", "created");
    }
    const pdf = t.str(score.pdf_s3_url) ?? pdfByCode.get(code) ?? null;
    if (pdf) files.push({ kind: "report_pdf", targetId: id, legacyId, source: pdf });

    // The old app showed its AI text to customers, so it's imported as approved.
    const summary = t.legacySummary(score);
    if (summary) {
      const aiValues = { labResultId: id, version: 1, model: "legacy", content: summary, reviewedAt: reportedAt };
      const aiId = ids.aiReports.get(legacyId);
      if (aiId) {
        w.update(s.aiReports, aiId, aiValues);
        report.add("AI summaries", "updated");
      } else {
        ids.aiReports.set(legacyId, w.insert(s.aiReports, { ...aiValues, legacyId, createdAt: reportedAt }));
        report.add("AI summaries", "created");
      }
    }
  }

  // ── Rerun queue (open items only) ────────────────────────────────────
  for (const q of d.lab_rerun_queue) {
    const status = t.rerunStatus(q.status);
    if (status === "resolved") {
      report.add("reruns", "skipped: already resolved");
      continue;
    }
    const kitId = kitByCode.get(upper(q.kit_code));
    if (!kitId) {
      report.skip("reruns", "kit not imported", String(q.id));
      continue;
    }
    const legacyId = `rq:${q.id}`;
    const values = {
      kitId,
      target: t.str(q.target_key) ?? "unknown",
      reason: [t.str(q.reason_code), t.str(q.reason_note)].filter(Boolean).join(": ") || null,
      attempts: Number(q.attempt_count) || 1,
      status,
    };
    const id = ids.rerunQueue.get(legacyId);
    if (id) {
      w.update(s.rerunQueue, id, values);
      report.add("reruns", "updated");
    } else {
      ids.rerunQueue.set(legacyId, w.insert(s.rerunQueue, { ...values, legacyId, createdAt: t.utc(q.created_at) ?? new Date() }));
      report.add("reruns", "created");
    }
  }

  // ── Order comments → order notes (decision 8) ────────────────────────
  for (const c of d.order_comments) {
    const order = orderByOldId.get(String(c.order_id));
    if (!order?.legacy) continue;
    const list = t.json<unknown[]>(c.comments) ?? [];
    for (const [i, item] of list.entries()) {
      const note = t.json<Row>(item) ?? {};
      const message = t.str(note.message);
      const key = `oc:${c.id}:${i}`;
      if (!message || legacyEvents.has(key)) continue;
      w.insert(s.events, {
        entityType: "order",
        entityId: order.id,
        type: "order.note",
        actorType: "staff",
        actorLabel: t.str(note.author) ?? "Old app",
        payload: { note: message, legacyId: key },
        occurredAt: t.utc(note.created_at) ?? t.utc(c.created_at) ?? new Date(),
      });
      legacyEvents.add(key);
      report.add("history", "order notes");
    }
  }

  await w.flush(tx, [
    s.customers,
    s.addresses,
    s.pets,
    s.orders,
    s.orderItems,
    s.kits,
    s.events,
    s.shipments,
    s.shipmentKits,
    s.labResults,
    s.aiReports,
    s.rerunQueue,
  ]);
  // History imported by earlier runs showed old login ids: correct who made each change.
  // Only the actor of imported events changes, never what happened or when.
  if (historyActors.length) {
    const fixed = await tx.execute<{ n: string }>(sql`
      with v as (
        select * from jsonb_to_recordset(${JSON.stringify(historyActors.map((a) => ({ k: a.key, actor_type: a.actorType, label: a.actorLabel })))}::jsonb) as v(k text, actor_type text, label text)
      ), u as (
        update events e set actor_type = v.actor_type::actor_type, actor_label = v.label
        from v where e.payload->>'legacyId' = v.k and (e.actor_label is distinct from v.label or e.actor_type::text <> v.actor_type)
        returning 1
      ) select count(*)::text as n from u`);
    const n = Number(fixed[0]?.n ?? 0);
    if (n) report.add("history", "who made the change corrected", n);
  }
  await matchWaitingKits(tx, report);
  if (cancelledOrders.length) {
    const cancelled = await tx.execute(sql`
      update kits set status = 'cancelled', status_changed_at = now()
      where code is null and status in ('ordered', 'label_created') and order_id in (${sql.join(cancelledOrders.map((id) => sql`${id}::uuid`), sql`, `)})
      returning id`);
    if (cancelled.length) report.add("kits", "waiting kits cancelled with their order", cancelled.length);
  }
  await reconcile(tx, d, report, [...orderByOldId.values()].map((o) => o.id));
}

/**
 * A Shopify order's kits start without a code; the customer's registration adds it.
 * In the old app the registration made a separate kit, so pair each waiting kit with
 * the kit the same customer registered later (same species and panel, oldest first),
 * as the portal's registration does, and keep one kit: the registered one, now linked
 * to the order, its shipment, notifications and timeline. Covers orders the new app
 * took from Shopify itself too. Safe to rerun: matched kits no longer qualify.
 */
async function matchWaitingKits(tx: Tx, report: Report) {
  const waiting = await tx.execute<{ id: string; customer_id: string; species: string; panel: string; placed_at: string }>(sql`
    select k.id, k.customer_id, k.species::text, k.panel::text, o.placed_at::text
    from kits k join orders o on o.id = k.order_id
    where k.code is null and k.pet_id is null and k.customer_id is not null and o.status <> 'cancelled'
      and k.status in ('ordered', 'label_created', 'shipped', 'delivered')
    order by o.placed_at, k.created_at, k.id`);
  const registered = await tx.execute<{ id: string; customer_id: string; species: string; panel: string; at: string }>(sql`
    select id, customer_id, species::text, panel::text, coalesce(activated_at, created_at)::text as at
    from kits where code is not null and legacy_id like 'kit:%' and order_id is null and customer_id is not null
    order by 5, id`);
  const used = new Set<string>();
  const pairs: { w: string; r: string }[] = [];
  for (const k of waiting) {
    // Registered after the order was placed (a kit can't be registered before it's bought).
    const match = registered.find(
      (r) => !used.has(r.id) && r.customer_id === k.customer_id && r.species === k.species && r.panel === k.panel && new Date(r.at) >= new Date(k.placed_at),
    );
    if (!match) continue;
    used.add(match.id);
    pairs.push({ w: k.id, r: match.id });
  }
  if (!pairs.length) return;
  const v = sql`(select * from jsonb_to_recordset(${JSON.stringify(pairs)}::jsonb) as v(w uuid, r uuid))`;
  await tx.execute(sql`
    update kits r set order_id = w.order_id, order_item_id = w.order_item_id, shipped_at = coalesce(r.shipped_at, w.shipped_at)
    from ${v} v join kits w on w.id = v.w where r.id = v.r`);
  await tx.execute(sql`
    delete from shipment_kits sk using ${v} v
    where sk.kit_id = v.w and exists (select 1 from shipment_kits x where x.shipment_id = sk.shipment_id and x.kit_id = v.r)`);
  await tx.execute(sql`update shipment_kits sk set kit_id = v.r from ${v} v where sk.kit_id = v.w`);
  await tx.execute(sql`update notifications n set kit_id = v.r from ${v} v where n.kit_id = v.w`);
  await tx.execute(sql`update events e set entity_id = v.r from ${v} v where e.entity_type = 'kit' and e.entity_id = v.w`);
  await tx.execute(sql`delete from kits k using ${v} v where k.id = v.w`);
  report.add("kits", "waiting kit matched to the kit the customer registered (merged)", pairs.length);
}

/** Totals to compare old against new. */
async function reconcile(tx: Tx, d: LegacyData, report: Report, orderIds: string[]) {
  const oldOrders = d.orders.filter((o) => t.orderStatus(o.status) !== "cancelled");
  const oldRevenue = oldOrders.reduce((n, o) => n + t.cents(o.total_amount), 0);
  // Every new order an old one maps to: imported, or reused because the new app already had it from Shopify.
  const ids = [...new Set(orderIds)];
  const [rev] = ids.length
    ? await tx.execute<{ cents: string | null; n: string }>(
        sql`select coalesce(sum(total_cents), 0)::text as cents, count(*)::text as n from orders where status <> 'cancelled' and id in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})`,
      )
    : [{ cents: "0", n: "0" }];
  report.add("reconciliation", "old orders, not cancelled", oldOrders.length);
  report.add("reconciliation", "new orders they map to (imported or reused), not cancelled", Number(rev?.n ?? 0));
  report.add("reconciliation", "old revenue, not cancelled ($)", Math.round(oldRevenue / 100));
  report.add("reconciliation", "revenue of those new orders ($)", Math.round(Number(rev?.cents ?? 0) / 100));
  const kitCounts = await tx.execute<{ status: string; n: string }>(
    sql`select status::text, count(*)::text as n from kits where legacy_id like 'kit:%' group by status order by status`,
  );
  for (const k of kitCounts) report.add("reconciliation", `imported kits: ${k.status}`, Number(k.n));
}

// ── CLI ────────────────────────────────────────────────────────────────

function sameDatabase(a: string, b: string): boolean {
  const x = new URL(a);
  const y = new URL(b);
  return x.hostname === y.hostname && x.port === y.port && x.pathname === y.pathname;
}

/**
 * Which recent Shopify orders are still unfulfilled, when Shopify Admin API access is set
 * (SHOPIFY_SHOP_DOMAIN plus SHOPIFY_CLIENT_ID/SECRET or SHOPIFY_ADMIN_ACCESS_TOKEN, as the admin app uses).
 * LEGACY_SHOPIFY_DAYS sets how far back to look (default 120).
 */
async function shopifyStates(): Promise<Map<string, ShopifyOrderState>> {
  const shopDomain = process.env.SHOPIFY_SHOP_DOMAIN?.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const clientId = process.env.SHOPIFY_CLIENT_ID;
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET;
  const accessToken = process.env.SHOPIFY_ADMIN_ACCESS_TOKEN;
  if (!shopDomain || (!(clientId && clientSecret) && !accessToken)) {
    console.log("Shopify Admin API access not set here.");
    return new Map();
  }
  const days = Number(process.env.LEGACY_SHOPIFY_DAYS ?? 120);
  console.log(`Asking Shopify which orders from the last ${days} days are fulfilled…`);
  const states = await fetchShopifyOrderStates(
    { shopDomain, clientId, clientSecret, accessToken, apiVersion: process.env.SHOPIFY_API_VERSION || undefined },
    new Date(Date.now() - days * 86_400_000),
  );
  const count = (x: ShopifyOrderState) => [...states.values()].filter((v) => v === x).length;
  console.log(`  ${states.size} Shopify orders: ${count("open")} not fulfilled yet, ${count("fulfilled")} fulfilled, ${count("cancelled")} cancelled`);
  return states;
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const m = args.indexOf("--manifest");
  const manifestAt = m >= 0 && args[m + 1] ? args[m + 1]! : "legacy-files.json";
  const source = process.env.LEGACY_DATABASE_URL;
  const target = process.env.DATABASE_URL;
  if (!source) throw new Error("Set LEGACY_DATABASE_URL to the old database (read replica).");
  if (!target) throw new Error("Set DATABASE_URL to the database to import into.");
  if (sameDatabase(source, target)) throw new Error("LEGACY_DATABASE_URL and DATABASE_URL point at the same database.");

  console.log("Reading the old database (read-only)…");
  const data = await readLegacy(source);
  console.log(`\nImporting into ${new URL(target).hostname}${new URL(target).pathname}${apply ? "" : " (dry run: nothing is saved)"}…`);
  const shopify = await shopifyStates();
  // Without Shopify access, recent Shopify orders open; the admin's Sync shipping settles them.
  const openDays = Number(process.env.LEGACY_OPEN_DAYS ?? 30);
  const openSince = shopify.size ? undefined : new Date(Date.now() - openDays * 86_400_000);
  if (openSince) console.log(`Shopify orders from the last ${openDays} days import as open; run Sync shipping on the admin Orders page afterwards.`);
  const { report, files } = await runImport(data, { apply, shopify, openSince });
  report.print(apply ? "Imported:" : "Dry run, would import:");
  writeFileSync(manifestAt, JSON.stringify(files, null, 2));
  console.log(`\n${files.length} files to copy from S3 listed in ${manifestAt}`);
  if (!apply) console.log("Nothing was saved. Run again with --apply to import.");
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
