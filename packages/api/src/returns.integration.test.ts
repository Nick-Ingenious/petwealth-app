/**
 * Kit registration + return shipping against a real database.
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Creates its own customers/pets with random kit codes, so it can re-run without reseeding.
 */
import { randomInt } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, formatRma } from "@petwealth/domain";
import { and, eq, getDb, inArray, schema as s } from "@petwealth/db";
import { CarrierError, RmaInUseError, TestCarrier, type Carrier } from "@petwealth/integrations/carrier";
import type { StaffContext } from "./context";
import { freshKitCode } from "./test-kit-codes";
import { EmailError, TestEmailSender, type EmailSender } from "@petwealth/integrations/email";
import { deliverQueuedEmails, MAIL_SAMPLE_REMINDER, queueMailSampleReminders } from "./services/notifications";
import { receiveKit, transitionKit } from "./services/kits";
import { listReturnShipments, refreshTracking, registerKitsAsStaff, retryReturnLabel, switchMyMailerToPrintedLabel } from "./services/returns";
import { cancelMyPickup, getMyPickupDays, scheduleMyPickup } from "./services/pickups";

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

const code = (species: "dog" | "cat", panel: "fecal" | "respiratory" | "oral") => freshKitCode(species, panel);

async function makeCustomer({ withAddress = true } = {}) {
  const db = getDb();
  const n = randomInt(1e9);
  const [c] = await db.insert(s.customers).values({ email: `returns.${n}@example.com`, firstName: "Ret", lastName: `Test${n}`, phone: "+14155550199" }).returning();
  if (withAddress) {
    await db.insert(s.addresses).values({ customerId: c!.id, line1: "1 Test St", city: "Austin", region: "TX", postalCode: "78701", isDefault: true });
  }
  const [cat, dog] = await db
    .insert(s.pets)
    .values([
      { customerId: c!.id, name: "Felix", species: "cat" },
      { customerId: c!.id, name: "Rex", species: "dog" },
    ])
    .returning();
  // One ordered (uncoded) cat fecal kit, as Shopify intake would create.
  const [orderedKit] = await db.insert(s.kits).values({ customerId: c!.id, species: "cat", panel: "fecal", status: "ordered" }).returning();
  return { customer: c!, cat: cat!, dog: dog!, orderedKit: orderedKit! };
}

const failing: Carrier = {
  name: "fedex",
  createReturnShipment: async () => {
    throw new CarrierError("FedEx /ship/v1/shipments failed — SHIPPER.POSTALSTATE.MISMATCH", false);
  },
  createPrintedReturnShipment: async () => {
    throw new CarrierError("FedEx /ship/v1/shipments failed — SHIPPER.POSTALSTATE.MISMATCH", false);
  },
  track: async () => [],
  quoteRate: async () => {
    throw new CarrierError("FedEx gave no rate", false);
  },
};

describe.skipIf(!run)("kit registration & returns (db)", () => {
  afterAll(async () => {
    await getDb().$client.end();
  });

  it("registers kits together into one mailer with an RMA and QR code", async () => {
    const { customer, cat, dog, orderedKit } = await makeCustomer();
    const catCode = await code("cat", "fecal");
    const dogCode = await code("dog", "respiratory");
    const mail = new TestEmailSender();
    const res = await registerKitsAsStaff(
      staff,
      customer.id,
      { kits: [{ kitCode: catCode.toLowerCase(), petId: cat.id }, { kitCode: dogCode, petId: dog.id }] },
      { carrier: new TestCarrier(), email: mail },
    );

    expect(res.label).toEqual({ status: "label_created" });
    expect(res.rmaNumber).toMatch(/^PWR\d{7}$/);
    expect(res.kits).toEqual([{ code: catCode, petName: "Felix" }, { code: dogCode, petName: "Rex" }]);

    const db = getDb();
    const matched = await db.query.kits.findFirst({ where: eq(s.kits.id, orderedKit.id) });
    expect(matched).toMatchObject({ code: catCode, petId: cat.id, status: "assigned" }); // linked to the Shopify-ordered kit
    const standalone = await db.query.kits.findFirst({ where: eq(s.kits.code, dogCode) });
    expect(standalone).toMatchObject({ customerId: customer.id, petId: dog.id, status: "assigned", orderId: null });

    const shipment = await db.query.shipments.findFirst({ where: eq(s.shipments.id, res.shipmentId), with: { kits: true, label: true } });
    expect(shipment).toMatchObject({ direction: "return", status: "label_created", carrier: "test", labelFormat: "qr_png", rmaNumber: res.rmaNumber });
    expect(shipment!.kits).toHaveLength(2);
    expect(shipment!.label?.mimeType).toBe("image/png");

    const email = await db.select().from(s.notifications).where(and(eq(s.notifications.customerId, customer.id), eq(s.notifications.template, "return_label_ready")));
    expect(email).toHaveLength(1);
    expect(email[0]).toMatchObject({ status: "sent", providerMessageId: expect.stringMatching(/^test_/), error: null });
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]).toMatchObject({ to: customer.email, subject: "Your FedEx code is ready", idempotencyKey: `notification-${email[0]!.id}` });
    // Kit order in the sentence follows the query, so accept either.
    expect(mail.sent[0]!.text).toMatch(/Felix's Fecal test and Rex's Respiratory test|Rex's Respiratory test and Felix's Fecal test/);
    expect(mail.sent[0]!.attachments?.map((a) => a.contentId)).toEqual(["fedex-code"]);
  });

  it("keeps the email queued through a Resend outage and fails it on a bad request", async () => {
    const { customer, cat } = await makeCustomer();
    const outage: EmailSender = { name: "test", send: async () => Promise.reject(new EmailError("Resend rejected the email: busy", true)) };
    const res = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: await code("cat", "oral"), petId: cat.id }] }, { carrier: new TestCarrier(), email: outage });
    expect(res.label).toEqual({ status: "label_created" }); // email trouble never undoes the label
    const [row] = await getDb().select().from(s.notifications).where(eq(s.notifications.customerId, customer.id));
    expect(row).toMatchObject({ status: "queued", error: "Resend rejected the email: busy" });

    const rejected: EmailSender = { name: "test", send: async () => Promise.reject(new EmailError("Resend rejected the email: domain not verified", false)) };
    expect(await deliverQueuedEmails({ ids: [row!.id], sender: rejected })).toMatchObject({ failed: 1 });
    expect((await getDb().query.notifications.findFirst({ where: eq(s.notifications.id, row!.id) }))?.status).toBe("failed");
  });

  it("rejects the wrong species, duplicate registration and other customers' kits", async () => {
    const a = await makeCustomer();
    const b = await makeCustomer();
    await expect(registerKitsAsStaff(staff, a.customer.id, { kits: [{ kitCode: await code("cat", "oral"), petId: a.dog.id }] })).rejects.toMatchObject({
      status: 422,
      message: expect.stringContaining("is a cat kit, but Rex is a dog"),
    });

    const taken = await code("dog", "fecal");
    await registerKitsAsStaff(staff, a.customer.id, { kits: [{ kitCode: taken, petId: a.dog.id }] }, { carrier: new TestCarrier() });
    await expect(registerKitsAsStaff(staff, a.customer.id, { kits: [{ kitCode: taken, petId: a.dog.id }] })).rejects.toMatchObject({ status: 409 });
    await expect(registerKitsAsStaff(staff, b.customer.id, { kits: [{ kitCode: taken, petId: b.dog.id }] })).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("another account"),
    });
    await expect(registerKitsAsStaff(staff, a.customer.id, { kits: [{ kitCode: await code("dog", "oral"), petId: b.dog.id }] })).rejects.toMatchObject({ status: 422 });
  });

  it("requires a shipping address", async () => {
    const { customer, cat } = await makeCustomer({ withAddress: false });
    await expect(registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: await code("cat", "fecal"), petId: cat.id }] })).rejects.toMatchObject({
      status: 422,
      message: expect.stringContaining("shipping address"),
    });
  });

  it("saves the address sent with the registration when none is on file", async () => {
    const { customer, cat } = await makeCustomer({ withAddress: false });
    const address = { line1: "1 Main St", city: "Austin", region: "tx", postalCode: "78701" };
    await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: await code("cat", "oral"), petId: cat.id }], address }, { carrier: new TestCarrier() });
    const saved = await getDb().query.addresses.findMany({ where: eq(s.addresses.customerId, customer.id) });
    expect(saved).toEqual([expect.objectContaining({ line1: "1 Main St", region: "TX", isDefault: true })]);
  });

  it("keeps the registration when FedEx fails, and retries cleanly", async () => {
    const { customer, cat } = await makeCustomer();
    const kitCode = await code("cat", "respiratory");
    const res = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode, petId: cat.id }] }, { carrier: failing });
    expect(res.label).toMatchObject({ status: "failed", error: expect.stringContaining("POSTALSTATE") });
    const kit = await getDb().query.kits.findFirst({ where: eq(s.kits.code, kitCode) });
    expect(kit?.status).toBe("assigned");
    expect((await getDb().query.shipments.findFirst({ where: eq(s.shipments.id, res.shipmentId) }))?.status).toBe("failed");

    expect(await retryReturnLabel(staff, res.shipmentId, { carrier: new TestCarrier() })).toEqual({ status: "label_created" });
    await expect(retryReturnLabel(staff, res.shipmentId, { carrier: new TestCarrier() })).rejects.toMatchObject({ status: 409 });
  });

  it("swaps the QR code for a printable label, only for the customer's own mailer before it ships", async () => {
    const { customer, cat } = await makeCustomer();
    const res = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: await code("cat", "oral"), petId: cat.id }] }, { carrier: new TestCarrier() });
    const before = await getDb().query.shipments.findFirst({ where: eq(s.shipments.id, res.shipmentId) });
    expect(before?.labelFormat).toBe("qr_png");

    const other = await makeCustomer();
    const otherCtx = { kind: "customer", customerId: other.customer.id, email: other.customer.email } as never;
    await expect(switchMyMailerToPrintedLabel(otherCtx, res.shipmentId, { carrier: new TestCarrier() })).rejects.toMatchObject({ status: 404 });

    const ctx = { kind: "customer", customerId: customer.id, email: customer.email } as never;
    // Off until FedEx approves our production labels.
    delete process.env.PRINTABLE_LABELS_ENABLED;
    await expect(switchMyMailerToPrintedLabel(ctx, res.shipmentId, { carrier: new TestCarrier() })).rejects.toMatchObject({ status: 409 });
    process.env.PRINTABLE_LABELS_ENABLED = "true";
    expect(await switchMyMailerToPrintedLabel(ctx, res.shipmentId, { carrier: new TestCarrier() })).toEqual({ status: "label_created" });
    const after = await getDb().query.shipments.findFirst({ where: eq(s.shipments.id, res.shipmentId), with: { label: true } });
    expect(after).toMatchObject({ labelFormat: "pdf", rmaNumber: before!.rmaNumber });
    expect(after?.trackingNumber).not.toBe(before?.trackingNumber);
    expect(after?.label?.mimeType).toBe("application/pdf");
    expect(Buffer.from(after!.label!.contentBase64, "base64").subarray(0, 5).toString()).toBe("%PDF-");

    await getDb().update(s.shipments).set({ status: "in_transit" }).where(eq(s.shipments.id, res.shipmentId));
    await expect(switchMyMailerToPrintedLabel(ctx, res.shipmentId, { carrier: new TestCarrier() })).rejects.toMatchObject({ status: 409 });
    delete process.env.PRINTABLE_LABELS_ENABLED;
  });

  it("books a FedEx pickup on a printed label, and cancels it", async () => {
    const { customer, cat } = await makeCustomer();
    const res = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: await code("cat", "fecal"), petId: cat.id }] }, { carrier: new TestCarrier() });
    const ctx = { kind: "customer", customerId: customer.id, email: customer.email } as never;
    const carrier = new TestCarrier();
    const env = { FEDEX_PICKUPS_ENABLED: "true", PRINTABLE_LABELS_ENABLED: "true" };

    // Off until it's switched on.
    await expect(getMyPickupDays(ctx, res.shipmentId, { carrier, env: {} })).rejects.toMatchObject({ status: 409 });
    const other = await makeCustomer();
    const otherCtx = { kind: "customer", customerId: other.customer.id, email: other.customer.email } as never;
    await expect(getMyPickupDays(otherCtx, res.shipmentId, { carrier, env })).rejects.toMatchObject({ status: 404 });

    const { address, days } = await getMyPickupDays(ctx, res.shipmentId, { carrier, env });
    expect(address).toBe("1 Test St, Austin, TX 78701");
    expect(days.length).toBeGreaterThan(0);
    const day = days[0]!;
    await expect(scheduleMyPickup(ctx, res.shipmentId, { date: day.date, readyTime: "15:00", latestTime: "12:00" }, { carrier, env })).rejects.toThrow(/after the ready time/);

    // The QR code becomes a printed label: a driver can't scan a counter code.
    process.env.PRINTABLE_LABELS_ENABLED = "true";
    const pickup = await scheduleMyPickup(ctx, res.shipmentId, { date: day.date, readyTime: "09:00", latestTime: "17:00", instructions: " Front porch " }, { carrier, env });
    expect(pickup).toMatchObject({ date: day.date, readyTime: "09:00", latestTime: "17:00", instructions: "Front porch", confirmationCode: expect.stringMatching(/^TEST/) });
    const booked = await getDb().query.shipments.findFirst({ where: eq(s.shipments.id, res.shipmentId) });
    expect(booked).toMatchObject({ labelFormat: "pdf", pickup: { confirmationCode: pickup.confirmationCode } });
    await expect(scheduleMyPickup(ctx, res.shipmentId, { date: day.date, readyTime: "09:00", latestTime: "17:00" }, { carrier, env })).rejects.toMatchObject({ status: 409 });

    expect(await cancelMyPickup(ctx, res.shipmentId, { carrier, env })).toEqual({ ok: true });
    const cancelled = await getDb().query.shipments.findFirst({ where: eq(s.shipments.id, res.shipmentId) });
    expect(cancelled).toMatchObject({ labelFormat: "pdf", pickup: null });
    const events = await getDb().select({ type: s.events.type }).from(s.events).where(eq(s.events.entityId, res.shipmentId));
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(["shipment.switched_to_printed_label", "shipment.pickup_scheduled", "shipment.pickup_cancelled"]));

    // Once FedEx has it, no more pickups.
    await getDb().update(s.shipments).set({ status: "in_transit" }).where(eq(s.shipments.id, res.shipmentId));
    await expect(scheduleMyPickup(ctx, res.shipmentId, { date: day.date, readyTime: "09:00", latestTime: "17:00" }, { carrier, env })).rejects.toMatchObject({ status: 409 });
    delete process.env.PRINTABLE_LABELS_ENABLED;
  });

  it("takes a fresh RMA when the old system already used the number", async () => {
    const { customer, cat } = await makeCustomer();
    const sent: string[] = [];
    // FedEx refuses the first number for this mailer, as it does for the old system's RMAs.
    const test = new TestCarrier();
    const oldSystemClash: Carrier = {
      name: "test",
      track: (n) => test.track(n),
      quoteRate: (r) => test.quoteRate(r),
      createPrintedReturnShipment: (req) => test.createPrintedReturnShipment(req),
      async createReturnShipment(req) {
        sent.push(req.rmaNumber);
        if (sent.length === 1) throw new RmaInUseError(req.rmaNumber);
        return test.createReturnShipment(req);
      },
    };
    const res = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: await code("cat", "fecal"), petId: cat.id }] }, { carrier: oldSystemClash });
    expect(res.label).toEqual({ status: "label_created" });
    const shipment = await getDb().query.shipments.findFirst({ where: eq(s.shipments.id, res.shipmentId) });
    expect(sent).toHaveLength(2);
    expect(sent[0]).toBe(res.rmaNumber);
    expect(shipment?.rmaNumber).toBe(sent[1]);
    expect(shipment?.rmaNumber).not.toBe(res.rmaNumber);
    expect(shipment?.rmaNumber).toBe(formatRma(shipment!.number!));
  });

  it("lists return mailers with search and status filter for the FedEx Returns page", async () => {
    const { customer, cat } = await makeCustomer();
    const kitCode = await code("cat", "oral");
    const res = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode, petId: cat.id }] }, { carrier: failing });

    const byKit = await listReturnShipments(staff, { q: kitCode });
    expect(byKit.items).toHaveLength(1);
    expect(byKit.items[0]).toMatchObject({ id: res.shipmentId, status: "failed", customerEmail: customer.email, kitCodes: [kitCode], failedAttempts: 1 });

    expect((await listReturnShipments(staff, { q: customer.email, status: "failed" })).items.map((r) => r.id)).toEqual([res.shipmentId]);
    expect((await listReturnShipments(staff, { q: customer.email, status: "delivered" })).items).toHaveLength(0);

    await retryReturnLabel(staff, res.shipmentId, { carrier: new TestCarrier() });
    const after = await listReturnShipments(staff, { q: kitCode });
    expect(after.items[0]).toMatchObject({ status: "label_created", rmaNumber: expect.stringMatching(/^PWR/) });
    expect((await listReturnShipments(staff, { q: after.items[0]!.rmaNumber! })).items.map((r) => r.id)).toEqual([res.shipmentId]);
  });

  it("reminds the customer to mail their sample at 3 and 10 days, then stops", async () => {
    const db = getDb();
    const DAY = 24 * 60 * 60 * 1000;
    const { customer, cat } = await makeCustomer();
    const kitCode = await code("cat", "fecal");
    const res = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode, petId: cat.id }] }, { carrier: new TestCarrier(), email: new TestEmailSender() });
    const start = Date.now();
    await db.update(s.shipments).set({ createdAt: new Date(start) }).where(eq(s.shipments.id, res.shipmentId));
    const mine = () =>
      db.select().from(s.notifications).where(and(eq(s.notifications.customerId, customer.id), eq(s.notifications.template, MAIL_SAMPLE_REMINDER))).orderBy(s.notifications.createdAt);
    const at = (days: number) => () => start + days * DAY;

    await queueMailSampleReminders({ now: at(2) });
    expect(await mine()).toHaveLength(0); // too early

    await queueMailSampleReminders({ now: at(3.1) });
    await queueMailSampleReminders({ now: at(3.2) }); // running again doesn't double up
    const first = await mine();
    expect(first).toHaveLength(1);

    const mail = new TestEmailSender();
    expect(await deliverQueuedEmails({ sender: mail, ids: [first[0]!.id], now: at(3.2) })).toMatchObject({ sent: 1 });
    expect(mail.sent[0]).toMatchObject({ to: customer.email, subject: "Ready to mail your sample?" });
    expect(mail.sent[0]!.text).toContain("our lab is ready for Felix's Fecal test");
    expect(mail.sent[0]!.attachments?.map((a) => a.contentId)).toEqual(["fedex-code"]);

    await queueMailSampleReminders({ now: at(8) });
    expect(await mine()).toHaveLength(1); // second one waits for day 10

    await queueMailSampleReminders({ now: at(10.5) });
    const second = await mine();
    expect(second).toHaveLength(2);
    expect(await deliverQueuedEmails({ sender: mail, ids: [second[1]!.id], now: at(10.5) })).toMatchObject({ sent: 1 });
    expect(mail.sent[1]!.subject).toBe("Your FedEx code is still waiting");

    await queueMailSampleReminders({ now: at(18) });
    expect(await mine()).toHaveLength(2); // never more than two
  });

  it("skips the reminder once the sample is on its way", async () => {
    const db = getDb();
    const DAY = 24 * 60 * 60 * 1000;
    const { customer, cat } = await makeCustomer();
    const res = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: await code("cat", "oral"), petId: cat.id }] }, { carrier: new TestCarrier(), email: new TestEmailSender() });
    const start = Date.now();
    await db.update(s.shipments).set({ createdAt: new Date(start) }).where(eq(s.shipments.id, res.shipmentId));
    await queueMailSampleReminders({ now: () => start + 4 * DAY });
    const [row] = await db.select().from(s.notifications).where(and(eq(s.notifications.customerId, customer.id), eq(s.notifications.template, MAIL_SAMPLE_REMINDER)));
    expect(row).toBeDefined();

    // FedEx picks it up before the cron sends the reminder.
    await db.update(s.shipments).set({ status: "in_transit" }).where(eq(s.shipments.id, res.shipmentId));
    const mail = new TestEmailSender();
    expect(await deliverQueuedEmails({ sender: mail, ids: [row!.id], now: () => start + 4 * DAY })).toMatchObject({ skipped: 1 });
    expect(mail.sent).toHaveLength(0);
    expect((await db.query.notifications.findFirst({ where: eq(s.notifications.id, row!.id) }))?.error).toBe("The sample is already on its way");
  });

  it("leaves shipments imported from the old app alone until switchover", async () => {
    const db = getDb();
    const DAY = 24 * 60 * 60 * 1000;
    const { customer, cat } = await makeCustomer();
    let now = Date.now();
    const carrier = new TestCarrier(() => now);
    const res = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: await code("cat", "oral"), petId: cat.id }] }, { carrier });
    await db.update(s.shipments).set({ legacyId: `f:test-${res.shipmentId}`, createdAt: new Date(now) }).where(eq(s.shipments.id, res.shipmentId));
    const reminders = () => db.select().from(s.notifications).where(and(eq(s.notifications.customerId, customer.id), eq(s.notifications.template, MAIL_SAMPLE_REMINDER)));

    now += 4 * DAY;
    await queueMailSampleReminders({ now: () => now });
    expect(await reminders()).toHaveLength(0);
    await refreshTracking({ carrier, now: new Date(now), limit: 10_000 });
    expect((await db.query.shipments.findFirst({ where: eq(s.shipments.id, res.shipmentId) }))?.lastTrackedAt).toBeNull();

    process.env.IMPORTED_SHIPMENTS_ACTIVE = "true";
    try {
      await queueMailSampleReminders({ now: () => now });
      expect((await reminders()).length).toBeGreaterThan(0);
      await refreshTracking({ carrier, now: new Date(now), limit: 10_000 });
      expect((await db.query.shipments.findFirst({ where: eq(s.shipments.id, res.shipmentId) }))?.lastTrackedAt).not.toBeNull();
    } finally {
      delete process.env.IMPORTED_SHIPMENTS_ACTIVE;
    }
  });

  it("moves kits to In Transit when the mailer is picked up, and handles delivery", async () => {
    const { customer, cat, dog } = await makeCustomer();
    let now = Date.now();
    const carrier = new TestCarrier(() => now);
    const res = await registerKitsAsStaff(
      staff,
      customer.id,
      { kits: [{ kitCode: await code("cat", "oral"), petId: cat.id }, { kitCode: await code("dog", "oral"), petId: dog.id }] },
      { carrier },
    );
    const db = getDb();
    const kitIds = (await db.select().from(s.shipmentKits).where(eq(s.shipmentKits.shipmentId, res.shipmentId))).map((r) => r.kitId);

    now += 11 * 60_000; // picked up
    const r1 = await refreshTracking({ carrier, now: new Date(now) });
    expect(r1.errors).toEqual([]);
    const sh1 = await db.query.shipments.findFirst({ where: eq(s.shipments.id, res.shipmentId) });
    expect(sh1).toMatchObject({ status: "in_transit" });
    expect(sh1!.pickedUpAt).not.toBeNull();
    const kits1 = await db.select().from(s.kits).where(inArray(s.kits.id, kitIds));
    expect(kits1.map((k) => k.status)).toEqual(["in_transit", "in_transit"]);

    now += 1 * 60_000; // too soon to poll again
    await refreshTracking({ carrier, now: new Date(now) });
    expect((await db.query.shipments.findFirst({ where: eq(s.shipments.id, res.shipmentId) }))?.status).toBe("in_transit");

    now += 30 * 60_000; // delivered to the lab
    await refreshTracking({ carrier, now: new Date(now) });
    const sh2 = await db.query.shipments.findFirst({ where: eq(s.shipments.id, res.shipmentId) });
    expect(sh2).toMatchObject({ status: "delivered" });
    const kits2 = await db.select().from(s.kits).where(inArray(s.kits.id, kitIds));
    expect(kits2.every((k) => k.status === "in_transit")).toBe(true); // lab scan does "received"
  });
  it("emails once per mailer as kits travel, reach the lab and get results", async () => {
    const { customer, cat, dog } = await makeCustomer();
    let now = Date.now();
    const carrier = new TestCarrier(() => now);
    const catCode = await code("cat", "oral");
    const dogCode = await code("dog", "oral");
    const res = await registerKitsAsStaff(staff, customer.id, { kits: [{ kitCode: catCode, petId: cat.id }, { kitCode: dogCode, petId: dog.id }] }, { carrier, email: new TestEmailSender() });
    const db = getDb();
    const queued = async (template: string) =>
      db.select().from(s.notifications).where(and(eq(s.notifications.customerId, customer.id), eq(s.notifications.template, template)));
    const later = () => Date.now() + 3 * 60_000; // past the settle window

    now += 11 * 60_000; // picked up: both kits go In Transit together
    await refreshTracking({ carrier, now: new Date(now) });
    const transit = await queued("kit_in_transit");
    expect(transit.map((n) => [n.channel, n.status])).toEqual([["email", "queued"], ["email", "queued"]]);

    const mail = new TestEmailSender();
    const ids = transit.map((n) => n.id);
    expect(await deliverQueuedEmails({ ids, sender: mail })).toMatchObject({ waiting: 2, sent: 0 }); // still settling
    expect(await deliverQueuedEmails({ ids, sender: mail, now: later })).toMatchObject({ sent: 2 });
    expect(mail.sent).toHaveLength(1); // one email for the mailer
    const shipment = await db.query.shipments.findFirst({ where: eq(s.shipments.id, res.shipmentId) });
    expect(mail.sent[0]).toMatchObject({ to: customer.email, subject: "Your samples are on the way to our lab", idempotencyKey: expect.stringMatching(/^notifications-/) });
    expect(mail.sent[0]!.text).toMatch(/the mailer with (Felix's Oral test and Rex's Oral test|Rex's Oral test and Felix's Oral test)\./);
    expect(mail.sent[0]!.text).toContain(`FedEx tracking number: ${shipment!.trackingNumber}`);
    const sentRows = await queued("kit_in_transit");
    expect(new Set(sentRows.map((n) => `${n.status}:${n.providerMessageId}`)).size).toBe(1);

    await receiveKit(staff, { kitCode: catCode });
    const received = await queued("kit_received");
    expect(await deliverQueuedEmails({ ids: received.map((n) => n.id), sender: mail, now: later })).toMatchObject({ sent: 1 });
    expect(mail.sent[1]).toMatchObject({ subject: "Felix's sample is at our lab" });
    expect(mail.sent[1]!.text).toContain("We'll email you when Felix's results are ready.");

    await transitionKit(staff, { kitCode: catCode, to: "processing" });
    const [catKit] = await db.select({ id: s.kits.id }).from(s.kits).where(eq(s.kits.code, catCode));
    await db.insert(s.labResults).values({ kitId: catKit!.id, status: "released", releasedAt: new Date(), reportedAt: new Date(), raw: {} });
    await transitionKit(staff, { kitCode: catCode, to: "completed" });
    const ready = await queued("results_ready");
    expect(await deliverQueuedEmails({ ids: ready.map((n) => n.id), sender: mail, now: later })).toMatchObject({ sent: 1 });
    expect(mail.sent[2]).toMatchObject({ subject: "Felix's results are ready" });
    expect(mail.sent[2]!.html).toContain(`/kits/${catCode}`);

    // Results pulled back for a rerun before the email went out: no email.
    await transitionKit(staff, { kitCode: catCode, to: "rerun" });
    await transitionKit(staff, { kitCode: catCode, to: "processing" });
    await transitionKit(staff, { kitCode: catCode, to: "completed" });
    await transitionKit(staff, { kitCode: catCode, to: "rerun" });
    const again = (await queued("results_ready")).filter((n) => n.status === "queued");
    expect(await deliverQueuedEmails({ ids: again.map((n) => n.id), sender: mail, now: later })).toMatchObject({ skipped: 1, sent: 0 });
    expect(mail.sent).toHaveLength(3);
  });
});
