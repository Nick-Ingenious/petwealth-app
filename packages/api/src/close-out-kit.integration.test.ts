/**
 * Staff "Close out kit" against a real database.
 *   RUN_DB_TESTS=1 pnpm --filter @petwealth/api test
 * Creates its own customers, pets and random kit codes, so it can re-run without reseeding.
 */
import { randomInt } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { ALL_PERMISSIONS } from "@petwealth/domain";
import { and, eq, getDb, schema as s } from "@petwealth/db";
import { TestCarrier } from "@petwealth/integrations/carrier";
import type { CustomerContext, StaffContext } from "./context";
import { freshKitCode } from "./test-kit-codes";
import { changeKitStatus, closeOutKit, deleteKit, getKit, transitionKit } from "./services/kits";
import { MAIL_SAMPLE_REMINDER, queueMailSampleReminders } from "./services/notifications";
import { getMyKit, getPortalHome } from "./services/portal";
import { refreshTracking, registerKitsAsStaff } from "./services/returns";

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
const viewer: StaffContext = { ...staff, role: "lab_tech", permissions: new Set(["kits.view"]) };
const DAY = 24 * 60 * 60 * 1000;

async function makeCustomer() {
  const db = getDb();
  const n = randomInt(1e9);
  const [c] = await db
    .insert(s.customers)
    .values({ email: `close-out.${n}@example.com`, firstName: "Close", lastName: `Test${n}` })
    .returning();
  await db.insert(s.addresses).values({
    customerId: c!.id,
    line1: "1 Test St",
    city: "Austin",
    region: "TX",
    postalCode: "78701",
    isDefault: true,
  });
  const [cat] = await db
    .insert(s.pets)
    .values({ customerId: c!.id, name: "Mochi", species: "cat" })
    .returning();
  const ctx: CustomerContext = {
    kind: "customer",
    customerId: c!.id,
    email: c!.email,
    needsOnboarding: false,
  };
  return { customer: c!, cat: cat!, ctx };
}

/** A registered kit (assigned, with a FedEx return mailer). */
async function registered(customerId: string, petId: string, carrier = new TestCarrier()) {
  const code = await freshKitCode("cat", "fecal");
  const res = await registerKitsAsStaff(
    staff,
    customerId,
    { kits: [{ kitCode: code, petId }] },
    { carrier },
  );
  return { code, shipmentId: res.shipmentId };
}

const kitByCode = async (code: string) =>
  (await getDb().query.kits.findFirst({ where: eq(s.kits.code, code) }))!;

describe.skipIf(!run)("close out kit (db)", () => {
  afterAll(async () => {
    await getDb().$client.end();
  });

  it("closes a kit stuck in transit, links the replacement both ways, and records who and why", async () => {
    const { customer, cat, ctx } = await makeCustomer();
    const damaged = await registered(customer.id, cat.id);
    const replacement = await registered(customer.id, cat.id);
    await getDb().transaction(async (tx) =>
      changeKitStatus(tx, await kitByCode(damaged.code), "in_transit", {
        actorType: "system",
        actorLabel: "test",
      }),
    );

    const res = await closeOutKit(staff, {
      kitCode: damaged.code,
      reason: "damaged_in_transit",
      note: "Tube cracked in the mailer",
      replacementKitCode: replacement.code,
    });
    expect(res).toMatchObject({
      status: "closed",
      closeReason: "damaged_in_transit",
      completedAt: null,
      replacement: { code: replacement.code },
    });
    expect(res.closedAt).toBeInstanceOf(Date);

    const closed = await getKit(staff, damaged.code);
    expect(closed.replacedBy?.code).toBe(replacement.code);
    const event = closed.timeline.find(
      (e) => e.type === "kit.status_changed" && e.payload.to === "closed",
    );
    expect(event).toMatchObject({
      actorType: "staff",
      actorLabel: "test@petwealth.com",
      payload: {
        from: "in_transit",
        to: "closed",
        reason: "damaged_in_transit",
        note: "Tube cracked in the mailer",
        replacementKitCode: replacement.code,
      },
    });

    const other = await getKit(staff, replacement.code);
    expect(other.replaces.map((k) => k.code)).toEqual([damaged.code]);
    expect(other.timeline[0]).toMatchObject({
      type: "kit.replacement_linked",
      payload: { replacesKitCode: damaged.code, reason: "damaged_in_transit" },
    });

    // The customer sees it as closed, calmly, with the replacement; never as in progress.
    const home = await getPortalHome(ctx);
    expect(home.activeKits.map((k) => k.code)).toEqual([replacement.code]);
    expect(home.closedKits.map((k) => k.code)).toEqual([damaged.code]);
    const mine = await getMyKit(ctx, damaged.code);
    expect(mine.closeOut).toMatchObject({
      reason: "damaged_in_transit",
      title: "This kit was damaged in the mail",
      replacementCode: replacement.code,
    });
  });

  it("closes without a replacement after the lab received it, and drops unsent news about the kit", async () => {
    const { customer, cat, ctx } = await makeCustomer();
    const kit = await registered(customer.id, cat.id);
    await transitionKit(staff, { kitCode: kit.code, to: "received_at_lab" });
    const kitId = (await kitByCode(kit.code)).id;
    const queued = () =>
      getDb()
        .select()
        .from(s.notifications)
        .where(and(eq(s.notifications.kitId, kitId), eq(s.notifications.status, "queued")));
    expect((await queued()).length).toBeGreaterThan(0); // "kit received" email waiting to go

    const res = await closeOutKit(staff, {
      kitCode: kit.code,
      reason: "unable_to_process",
      replacementKitCode: "",
    });
    expect(res).toMatchObject({
      status: "closed",
      closeReason: "unable_to_process",
      replacedByKitId: null,
      replacement: null,
    });
    expect(await queued()).toHaveLength(0);
    expect((await getMyKit(ctx, kit.code)).closeOut).toMatchObject({
      reason: "unable_to_process",
      replacementCode: null,
    });
  });

  it("adds a replacement kit from stock that isn't in the system yet, ready for the customer to register", async () => {
    const { customer, cat, ctx } = await makeCustomer();
    const lost = await registered(customer.id, cat.id);
    const spare = await freshKitCode("cat", "fecal");

    const closed = await closeOutKit(staff, {
      kitCode: lost.code,
      reason: "lost_in_transit",
      replacementKitCode: spare.toLowerCase(),
    });
    expect(closed.replacement?.code).toBe(spare);

    const added = await kitByCode(spare);
    expect(added).toMatchObject({
      customerId: customer.id,
      species: "cat",
      panel: "fecal",
      status: "shipped",
    });
    expect(added.shippedAt).toBeInstanceOf(Date);
    const created = await getDb()
      .select()
      .from(s.events)
      .where(and(eq(s.events.entityId, added.id), eq(s.events.type, "kit.created")));
    expect(created[0]?.payload).toMatchObject({
      source: "replacement",
      replacesKitCode: lost.code,
    });

    // The customer registers it like any kit they were sent.
    await registerKitsAsStaff(
      staff,
      customer.id,
      { kits: [{ kitCode: spare, petId: cat.id }] },
      { carrier: new TestCarrier() },
    );
    expect((await kitByCode(spare)).status).toBe("assigned");
    expect((await getMyKit(ctx, spare)).code).toBe(spare);
  });

  it("refuses completed and already-closed kits, bad replacements, missing permission, and the plain status change", async () => {
    const { customer, cat } = await makeCustomer();
    const a = await registered(customer.id, cat.id);
    const b = await registered(customer.id, cat.id);

    await expect(transitionKit(staff, { kitCode: a.code, to: "closed" })).rejects.toThrow(
      /Close out kit/,
    );
    await expect(
      closeOutKit(viewer, { kitCode: a.code, reason: "lost_in_transit" }),
    ).rejects.toThrow();
    await expect(
      closeOutKit(staff, {
        kitCode: a.code,
        reason: "lost_in_transit",
        replacementKitCode: a.code,
      }),
    ).rejects.toThrow(/own replacement/);

    const stranger = await makeCustomer();
    const theirs = await registered(stranger.customer.id, stranger.cat.id);
    await expect(
      closeOutKit(staff, {
        kitCode: a.code,
        reason: "lost_in_transit",
        replacementKitCode: theirs.code,
      }),
    ).rejects.toThrow(/different customer/);
    expect((await kitByCode(a.code)).status).toBe("assigned"); // nothing changed

    await closeOutKit(staff, { kitCode: a.code, reason: "lost_in_transit" });
    await expect(
      closeOutKit(staff, { kitCode: a.code, reason: "lost_in_transit" }),
    ).rejects.toThrow(/already closed out/);
    await expect(
      closeOutKit(staff, {
        kitCode: b.code,
        reason: "lost_in_transit",
        replacementKitCode: a.code,
      }),
    ).rejects.toThrow(/can't be the replacement/);
    await expect(
      transitionKit(staff, { kitCode: a.code, to: "received_at_lab" }),
    ).rejects.toThrow();
    await expect(deleteKit(staff, a.code)).rejects.toThrow(/kept for the record/);

    await transitionKit(staff, { kitCode: b.code, to: "received_at_lab" });
    await transitionKit(staff, { kitCode: b.code, to: "processing" });
    await getDb().insert(s.labResults).values({ kitId: (await kitByCode(b.code)).id, status: "released", releasedAt: new Date(), reportedAt: new Date(), raw: {} });
    await transitionKit(staff, { kitCode: b.code, to: "completed" });
    await expect(
      closeOutKit(staff, { kitCode: b.code, reason: "unable_to_process" }),
    ).rejects.toThrow(/Completed/);
  });

  it("sends no mail reminder and stops FedEx tracking once a mailer's only kit is closed out", async () => {
    const db = getDb();
    const { customer, cat } = await makeCustomer();
    const now = Date.now();
    const carrier = new TestCarrier(() => now);
    const kit = await registered(customer.id, cat.id, carrier);
    await db
      .update(s.shipments)
      .set({ createdAt: new Date(now - 4 * DAY), lastTrackedAt: null })
      .where(eq(s.shipments.id, kit.shipmentId));
    await closeOutKit(staff, { kitCode: kit.code, reason: "lost_in_transit" });

    await queueMailSampleReminders({ now: () => now });
    const reminders = await db
      .select()
      .from(s.notifications)
      .where(
        and(
          eq(s.notifications.customerId, customer.id),
          eq(s.notifications.template, MAIL_SAMPLE_REMINDER),
        ),
      );
    expect(reminders).toHaveLength(0);

    await refreshTracking({ carrier, now: new Date(now + 60 * 60_000), limit: 10_000 });
    expect(
      (await db.query.shipments.findFirst({ where: eq(s.shipments.id, kit.shipmentId) }))
        ?.lastTrackedAt,
    ).toBeNull();
    expect((await kitByCode(kit.code)).status).toBe("closed");
  });

  it("keeps tracking a shared mailer for its open kits, without moving the closed one", async () => {
    const db = getDb();
    const { customer, cat } = await makeCustomer();
    const [dog] = await db
      .insert(s.pets)
      .values({ customerId: customer.id, name: "Biscuit", species: "dog" })
      .returning();
    let now = Date.now();
    const carrier = new TestCarrier(() => now);
    const catCode = await freshKitCode("cat", "oral");
    const dogCode = await freshKitCode("dog", "oral");
    await registerKitsAsStaff(
      staff,
      customer.id,
      {
        kits: [
          { kitCode: catCode, petId: cat.id },
          { kitCode: dogCode, petId: dog!.id },
        ],
      },
      { carrier },
    );
    await closeOutKit(staff, { kitCode: catCode, reason: "damaged_in_transit" });

    now += 11 * 60_000; // picked up
    await refreshTracking({ carrier, now: new Date(now), limit: 10_000 });
    expect((await kitByCode(dogCode)).status).toBe("in_transit");
    expect((await kitByCode(catCode)).status).toBe("closed");
  });
});
