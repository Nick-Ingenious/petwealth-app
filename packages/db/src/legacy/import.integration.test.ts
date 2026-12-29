/**
 * End-to-end test of the legacy import against a made-up old database
 * (fixtures/legacy-sample.sql). Needs a local Postgres it can create databases on:
 *
 *   LEGACY_IT_ADMIN_URL=postgres://petwealth:petwealth@localhost:54329/postgres pnpm --filter @petwealth/db test
 *
 * Skipped when LEGACY_IT_ADMIN_URL isn't set (e.g. CI without a database).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { eq, isNotNull } from "drizzle-orm";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../client";
import * as s from "../schema";
import sharp from "sharp";
import { copyFiles, type ObjectReader } from "./copy-files";
import { readLegacy, runImport, type FileToCopy, type LegacyData } from "./import";

const ADMIN_URL = process.env.LEGACY_IT_ADMIN_URL;
const SRC = "petwealth_legacy_it_src";
const DST = "petwealth_legacy_it_dst";
const urlFor = (db: string) => {
  const u = new URL(ADMIN_URL!);
  u.pathname = `/${db}`;
  return u.toString();
};

describe.skipIf(!ADMIN_URL)("legacy import (end to end)", () => {
  let data: LegacyData;
  let manifest: FileToCopy[] = [];

  beforeAll(async () => {
    const admin = postgres(ADMIN_URL!, { max: 1, onnotice: () => {} });
    for (const db of [SRC, DST]) {
      await admin.unsafe(`drop database if exists ${db} with (force)`);
      await admin.unsafe(`create database ${db}`);
    }
    await admin.end();

    const src = postgres(urlFor(SRC), { max: 1, onnotice: () => {} });
    await src.unsafe(readFileSync(fileURLToPath(new URL("./fixtures/legacy-sample.sql", import.meta.url)), "utf8"));
    await src.end();

    process.env.DATABASE_URL = urlFor(DST);
    await migrate(getDb(), { migrationsFolder: fileURLToPath(new URL("../../migrations", import.meta.url)) });
    data = await readLegacy(urlFor(SRC), () => {});
  }, 60_000);

  afterAll(async () => {
    if (ADMIN_URL) await getDb().$client.end();
  });

  it("never reads secrets from the old database", () => {
    expect(data.users.every((u) => !("password_hash" in u))).toBe(true);
    expect(data.fedex_return_shipments.every((r) => !("processing_token" in r))).toBe(true);
  });

  it("saves nothing on a dry run", async () => {
    const { report } = await runImport(data, { apply: false });
    expect(report.get("customers", "created")).toBe(3);
    expect(await getDb().select().from(s.customers)).toHaveLength(0);
  });

  it("imports the old data", async () => {
    const { report, files } = await runImport(data, { apply: true });
    manifest = files;
    const db = getDb();

    // Customers: Alex's two accounts merged, the vet, the guest from a Shopify order, and the staff member
    // who is also a pet parent. Other staff and placeholders left out.
    const customers = await db.select().from(s.customers);
    expect(customers.map((c) => c.email).sort()).toEqual(["alex@example.com", "guest@shopper.example", "pat@petwealth.com", "vet@clinic.example"]);
    const alex = customers.find((c) => c.email === "alex@example.com")!;
    expect(alex).toMatchObject({ firstName: "Alexandra", lastName: "Rivers", phone: "5125550100", smsOptIn: true, customerType: "pet_parent", legacyId: "1" });
    expect(customers.find((c) => c.email === "vet@clinic.example")!.customerType).toBe("pet_professional");
    expect(report.get("customers", "skipped: staff (added by hand)")).toBe(1);
    expect(report.get("customers", "staff who are also pet parents (imported as customers)")).toBe(1);
    const pat = customers.find((c) => c.email === "pat@petwealth.com")!;

    // Pets: dog with the new fields, cat with a birth date from its age; bird and deleted pet left out.
    const pets = await db.select().from(s.pets);
    expect(pets.map((p) => p.name).sort()).toEqual(["Biscuit", "Mochi", "Suki"]);
    expect(pets.find((p) => p.name === "Suki")!.customerId).toBe(pat.id);
    expect(pets.find((p) => p.name === "Biscuit")).toMatchObject({
      breed: "Labrador Retriever",
      microchip: "985112003",
      vetNotes: "Allergic to chicken",
      notes: "Loves fetch",
      spayedNeutered: true,
      customerId: alex.id,
    });
    expect(pets.find((p) => p.name === "Mochi")!.dateOfBirth).toBe("2023-06-01");

    // Orders: money in cents, old number kept; the order with no owner left out.
    const orders = await db.select().from(s.orders);
    expect(orders).toHaveLength(3);
    const delivered = orders.find((o) => o.legacyOrderNumber === "ORDER-GCS-000100-001")!;
    expect(delivered).toMatchObject({ status: "fulfilled", source: "shopify", totalCents: 20642, taxCents: 1842, discountCents: 1000, subtotalCents: 19800 });
    expect(orders.find((o) => o.legacyOrderNumber === "ORDER-GCS-000102-003")!.status).toBe("cancelled");
    // The old app left every order "placed"; they're history now.
    expect(orders.find((o) => o.legacyOrderNumber === "ORDER-GCS-000101-002")!.status).toBe("fulfilled");

    // Kits: real ones by code, no placeholders for old orders (they're history); SKIN and ownerless kits left out.
    const kits = await db.select().from(s.kits);
    const byCode = new Map(kits.filter((k) => k.code).map((k) => [k.code!, k]));
    expect([...byCode.keys()].sort()).toEqual(["CFEC-001-001", "CORA-003-003", "FORA-001-002", "RES-000-050"]);
    expect(byCode.get("CORA-003-003")!.customerId).toBe(pat.id);
    expect(byCode.get("CFEC-001-001")).toMatchObject({ status: "completed", species: "dog", panel: "fecal" });
    expect(byCode.get("FORA-001-002")).toMatchObject({ status: "delivered", species: "cat", panel: "oral" });
    expect(byCode.get("RES-000-050")).toMatchObject({ status: "rerun", species: "cat", panel: "respiratory" });
    expect(kits.filter((k) => !k.code)).toHaveLength(0);
    expect(report.get("kits", "skipped: no owner (decision 2)")).toBe(1);
    expect(report.get("kits", "skipped: not a dog or cat fecal, oral or respiratory kit (decision 3)")).toBe(1);

    // Shipments: outbound, the FedEx return with its RMA, an older return tracked on the kit.
    const shipments = await db.select().from(s.shipments);
    expect(shipments.map((x) => `${x.direction}:${x.trackingNumber}:${x.status}`).sort()).toEqual([
      "outbound:7712345:delivered",
      "return:7700001:in_transit",
      "return:7799001:delivered",
    ]);
    expect(shipments.find((x) => x.rmaNumber === "PWR0100007")).toBeTruthy();

    // Result, approved AI summary, open rerun, history.
    const [result] = await db.select().from(s.labResults);
    expect(result).toMatchObject({ status: "released", healthStatus: "needs_attention", kitId: byCode.get("CFEC-001-001")!.id });
    expect(result!.targets.map((x) => `${x.name}:${x.call}`)).toEqual(["Giardia spp.:detected", "Salmonella spp.:not_detected"]);
    expect(result!.raw).not.toHaveProperty("customer_email");
    const [summary] = await db.select().from(s.aiReports);
    expect(summary).toMatchObject({
      model: "legacy",
      content: { vetUrgency: "soon", nextSteps: ["Share these results with your vet", "Pick up after Biscuit promptly"] },
    });
    expect(summary!.reviewedAt).not.toBeNull();
    expect(await db.select().from(s.rerunQueue)).toHaveLength(1);
    const history = await db.select().from(s.events).where(eq(s.events.type, "kit.status_changed")).orderBy(s.events.occurredAt);
    // Who made each change: nobody (system), a staff member by name, an unknown old login (never shown raw).
    expect(history.map((e) => `${e.actorType}:${e.actorLabel}`)).toEqual(["system:Old app", "staff:Olive Ops", "staff:Old app staff"]);
    expect(await db.select().from(s.events).where(eq(s.events.type, "order.note"))).toHaveLength(1);

    // Files to copy: the custom pet photo (not the AI one), the return QR, the report PDF.
    expect(files.map((f) => `${f.kind}:${f.source}`).sort()).toEqual([
      "pet_photo:pets/biscuit.jpg",
      "report_pdf:reports/CFEC-001-001.pdf",
      "return_label:returns/PWR0100007.png",
    ]);
  });

  it("can run again without duplicating anything", async () => {
    const db = getDb();
    const count = async () => ({
      customers: (await db.select().from(s.customers)).length,
      kits: (await db.select().from(s.kits)).length,
      events: (await db.select().from(s.events)).length,
      shipments: (await db.select().from(s.shipments)).length,
      addresses: (await db.select().from(s.addresses)).length,
    });
    const before = await count();
    const { report } = await runImport(data, { apply: true });
    expect(await count()).toEqual(before);
    for (const [entity, m] of report.counts) {
      if (entity !== "reconciliation") expect([entity, m.get("created") ?? 0]).toEqual([entity, 0]);
    }
  });

  it("a rerun picks up changes made in the old app", async () => {
    const db = getDb();
    const changed: LegacyData = {
      ...data,
      animal: data.animal.map((p) => (p.name === "Biscuit" ? { ...p, name: "Biscuit Jr", weight_pounds: "64.0" } : p)),
      orders: data.orders.map((o) => (o.order_id === "ORDER-GCS-000102-003" ? { ...o, status: "placed" } : o)),
    };
    const { report } = await runImport(changed, { apply: true });
    expect(report.get("pets", "updated")).toBe(3);
    const [pet] = await db.select().from(s.pets).where(eq(s.pets.legacyId, "10"));
    expect(pet).toMatchObject({ name: "Biscuit Jr", weightLbs: 64, microchip: "985112003", spayedNeutered: true });
    const [order] = await db.select().from(s.orders).where(eq(s.orders.legacyId, "102"));
    expect(order).toMatchObject({ status: "fulfilled", cancelledAt: null, totalCents: 9900 });
    await runImport(data, { apply: true }); // back to the original for the next test
  });

  it("corrects who made a change in history imported by an earlier run", async () => {
    const db = getDb();
    await db.update(s.events).set({ actorLabel: "auth0|staff" }).where(eq(s.events.actorLabel, "Olive Ops"));
    const { report } = await runImport(data, { apply: true });
    expect(report.get("history", "who made the change corrected")).toBe(1);
    expect(await db.select().from(s.events).where(eq(s.events.actorLabel, "Olive Ops"))).toHaveLength(1);
  });

  it("never overwrites what the new app created itself", async () => {
    const db = getDb();
    await db.update(s.kits).set({ legacyId: null, status: "processing" }).where(eq(s.kits.code, "FORA-001-002"));
    const { report } = await runImport(data, { apply: true });
    expect(report.get("kits", "already in new app (reused)")).toBe(1);
    const [kit] = await db.select().from(s.kits).where(eq(s.kits.code, "FORA-001-002"));
    expect(kit!.status).toBe("processing");
    expect((await db.select().from(s.kits).where(isNotNull(s.kits.code))).length).toBe(4);
  });

  it("keeps a kit ID staff have replaced", async () => {
    const db = getDb();
    const [kit] = await db.select().from(s.kits).where(isNotNull(s.kits.legacyId)).limit(1);
    const kits = await db.$count(s.kits);
    await db.update(s.kits).set({ code: "FRES-499-999" }).where(eq(s.kits.id, kit!.id));
    await runImport(data, { apply: true });
    expect((await db.select().from(s.kits).where(eq(s.kits.id, kit!.id)))[0]!.code).toBe("FRES-499-999");
    expect(await db.$count(s.kits)).toBe(kits);
    await db.update(s.kits).set({ code: kit!.code }).where(eq(s.kits.id, kit!.id));
  });

  it("copies pet photos and return labels from S3", async () => {
    const db = getDb();
    const bigPhoto = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: "#c8a27a" } }).jpeg().toBuffer();
    const qr = await sharp({ create: { width: 300, height: 300, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const store: Record<string, Buffer> = { "pets/biscuit.jpg": bigPhoto, "returns/PWR0100007.png": qr };
    const read: ObjectReader = async (key, { bodyNeeded }) => (store[key] ? (bodyNeeded ? store[key]! : "exists") : null);

    const dry = await copyFiles(manifest, read, { apply: false });
    expect(dry.get("pet photos", "would copy")).toBe(1);
    expect(await db.select().from(s.petPhotos)).toHaveLength(0);

    const report = await copyFiles(manifest, read, { apply: true });
    expect(report.get("pet photos", "copied")).toBe(1);
    expect(report.get("return labels", "copied")).toBe(1);
    expect(report.get("report PDFs", "not copied (stay in the old S3 bucket)")).toBe(1);
    const [photo] = await db.select().from(s.petPhotos);
    const meta = await sharp(Buffer.from(photo!.contentBase64, "base64")).metadata();
    expect([meta.width, meta.height, photo!.mimeType]).toEqual([600, 450, "image/jpeg"]);
    const [pet] = await db.select().from(s.pets).where(eq(s.pets.id, photo!.petId));
    expect(pet!.photoUrl).toMatch(new RegExp(`^/api/pets/${pet!.id}/photo\\?v=`));
    const [label] = await db.select().from(s.shipmentLabels);
    expect(label!.mimeType).toBe("image/png");

    // Rerun: nothing copied twice; a missing file is reported, not fatal.
    const again = await copyFiles([...manifest, { kind: "pet_photo", targetId: pet!.id, legacyId: "x", source: "pets/gone.jpg" }], read, { apply: true });
    expect(again.get("pet photos", "copied")).toBe(0);
    expect(again.get("pet photos", "already has one (left alone)")).toBe(2);
  });

  it("orders Shopify hasn't fulfilled stay open, with kits waiting to ship", async () => {
    const db = getDb();
    const guestOrder = async () => (await db.select().from(s.orders).where(eq(s.orders.legacyId, "101")))[0]!;
    const kitsOf = async (orderId: string) => db.select().from(s.kits).where(eq(s.kits.orderId, orderId));

    // The guest's Complete kit hasn't shipped: open, one waiting kit per panel, no codes yet.
    const open = new Map([["5550002", "open" as const]]);
    let { report } = await runImport(data, { apply: true, shopify: open });
    expect(report.get("kits", "waiting to ship (open Shopify order)")).toBe(3);
    let order = await guestOrder();
    expect(order.status).toBe("open");
    let kits = await kitsOf(order.id);
    expect(kits.map((k) => `${k.panel}:${k.status}:${k.code}`).sort()).toEqual(["fecal:ordered:null", "oral:ordered:null", "respiratory:ordered:null"]);
    expect((await runImport(data, { apply: true, shopify: open })).report.get("kits", "waiting to ship (open Shopify order)")).toBe(0);

    // The guest then registers the fecal tube in the old app: it takes the waiting kit's place.
    const registered: LegacyData = {
      ...data,
      users: [...data.users, { id: 7, auth0_user_id: "auth0|guest", email: "guest@shopper.example", first_name: "Gus", role: "PET_PARENT", created_at: "2026-02-11 00:00:00" }],
      animal: [...data.animal, { id: 15, pet_id: "p15", owner_user_id: "auth0|guest", name: "Rover", species: "Dog", status: "active", spayed: true, updated_at: "2026-02-20 00:00:00" }],
      tests: [...data.tests, { id: 205, kit_code: "CFEC-005-005", animal_id: 15, owner_id: "auth0|guest", kit_type: "Canine Fecal Kit", status: "activated", created_at: "2026-02-20 10:00:00", updated_at: "2026-02-20 10:00:00" }],
    };
    ({ report } = await runImport(registered, { apply: true, shopify: open }));
    expect(report.get("kits", "waiting kit matched to the kit the customer registered (merged)")).toBe(1);
    kits = await kitsOf(order.id);
    expect(kits.map((k) => `${k.panel}:${k.code}`).sort()).toEqual(["fecal:CFEC-005-005", "oral:null", "respiratory:null"]);
    const fecal = kits.find((k) => k.code)!;
    expect(fecal).toMatchObject({ status: "activated", legacyId: "kit:CFEC-005-005" });
    expect(await db.select().from(s.events).where(eq(s.events.entityId, fecal.id))).not.toHaveLength(0);
    // Rerun: nothing new, the registered kit keeps its order.
    ({ report } = await runImport(registered, { apply: true, shopify: open }));
    expect([report.get("kits", "waiting to ship (open Shopify order)"), report.get("kits", "waiting kit matched to the kit the customer registered (merged)")]).toEqual([0, 0]);
    expect((await kitsOf(order.id)).length).toBe(3);

    // Fulfilled in Shopify but its fulfilment not synced yet: stays open until the kits ship.
    await runImport(registered, { apply: true, shopify: new Map([["5550002", "fulfilled"]]) });
    expect((await guestOrder()).status).toBe("open");

    // Cancelled in Shopify: the order and its waiting kits are cancelled.
    ({ report } = await runImport(registered, { apply: true, shopify: new Map([["5550002", "cancelled"]]) }));
    order = await guestOrder();
    expect(order.status).toBe("cancelled");
    expect(report.get("kits", "waiting kits cancelled with their order")).toBe(2);
  });

  it("without Shopify access, recent Shopify orders open and later follow their kits", async () => {
    const db = getDb();
    const order = async (legacyId: string) => (await db.select().from(s.orders).where(eq(s.orders.legacyId, legacyId)))[0]!;
    // Order 100 already has its kits (shipped long ago), so it stays fulfilled; nothing else is recent.
    await runImport(data, { apply: true, openSince: new Date("2026-01-01") });
    expect((await order("100")).status).toBe("fulfilled");
    // A recent Shopify order with no kits yet opens with kits waiting to ship.
    const recent: LegacyData = { ...data, orders: data.orders.map((o) => (o.id === 101 ? { ...o, shopify_order_id: "5550099" } : o)) };
    await db.update(s.orders).set({ shopifyOrderId: "5550099" }).where(eq(s.orders.legacyId, "101"));
    await db.delete(s.kits).where(eq(s.kits.orderId, (await order("101")).id));
    const { report } = await runImport(recent, { apply: true, openSince: new Date("2026-02-01") });
    expect((await order("101")).status).toBe("open");
    expect(report.get("kits", "waiting to ship (open Shopify order)")).toBe(3);
    // Once Sync shipping has shipped its kits, a rerun keeps it fulfilled.
    await db.update(s.kits).set({ status: "shipped" }).where(eq(s.kits.orderId, (await order("101")).id));
    await db.update(s.orders).set({ status: "fulfilled" }).where(eq(s.orders.legacyId, "101"));
    await runImport(recent, { apply: true, openSince: new Date("2026-02-01") });
    expect((await order("101")).status).toBe("fulfilled");
  });
});
