/**
 * Petwealth database schema.
 *
 * Conventions
 * - Primary keys are UUIDv7-style random UUIDs (`gen_random_uuid()`); human
 *   identifiers (kit codes, order numbers) are separate unique columns.
 * - Money is integer cents. Timestamps are `timestamptz`.
 * - Columns are camelCase in TS and snake_case in SQL (Drizzle `casing`).
 * - `legacy_id` columns hold the primary key from the old AWS database so the
 *   migration is idempotent and traceable.
 * - Status changes are recorded in the append-only `events` table.
 */
import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import {
  AD_PLATFORMS,
  type AdAccountOption,
  KIT_CLOSE_REASONS,
  KIT_STATUSES,
  MEMBERSHIP_PLANS,
  MEMBERSHIP_STATUSES,
  type AcquisitionChannel,
  PANELS,
  PET_LOG_KINDS,
  PET_RECORD_KINDS,
  LOG_REMINDER_FREQUENCIES,
  ROLE_KEYS,
  SALES_CHANNELS,
  SPECIES,
  TEST_TYPES,
  type ControlReading,
  type LabCleanupSummary,
  type LabRunReview,
  type RunControl,
  type SampleGroup,
  type StoredHeldRows,
  type TargetResult,
} from "@petwealth/domain";

// ── Enums ──────────────────────────────────────────────────────────────
export const speciesEnum = pgEnum("species", SPECIES);
export const panelEnum = pgEnum("panel", PANELS);
export const testTypeEnum = pgEnum("test_type", TEST_TYPES);
export const kitStatusEnum = pgEnum("kit_status", KIT_STATUSES);
export const kitCloseReasonEnum = pgEnum("kit_close_reason", KIT_CLOSE_REASONS);
export const roleKeyEnum = pgEnum("role_key", ROLE_KEYS);
export const staffStatusEnum = pgEnum("staff_status", ["invited", "active", "disabled"]);
export const customerStatusEnum = pgEnum("customer_status", ["active", "disabled"]);
export const referralStatusEnum = pgEnum("referral_status", ["joined", "earned", "rewarded", "void"]);
export const customerTypeEnum = pgEnum("customer_type", ["pet_parent", "pet_professional"]);
export const petSexEnum = pgEnum("pet_sex", ["male", "female", "unknown"]);
export const orderStatusEnum = pgEnum("order_status", ["open", "fulfilled", "cancelled", "refunded"]);
export const orderSourceEnum = pgEnum("order_source", ["shopify", "wholesale", "manual", "legacy"]);
export const shipmentDirectionEnum = pgEnum("shipment_direction", ["outbound", "return"]);
export const shipmentStatusEnum = pgEnum("shipment_status", [
  "pending",
  "failed",
  "label_created",
  "in_transit",
  "delivered",
  "exception",
  "voided",
]);
export const labBatchStatusEnum = pgEnum("lab_batch_status", ["uploaded", "reviewed", "released", "rejected"]);
/** pending: waiting for staff review. released: customer can see it. rerun: held, sample re-run. discarded: replaced or not used. */
export const labResultStatusEnum = pgEnum("lab_result_status", ["pending", "released", "rerun", "discarded"]);
export const healthStatusEnum = pgEnum("health_status", ["clean", "needs_attention", "critical"]);
export const rerunStatusEnum = pgEnum("rerun_status", ["active", "escalated", "resolved"]);
export const notificationChannelEnum = pgEnum("notification_channel", ["sms", "email", "push"]);
export const notificationStatusEnum = pgEnum("notification_status", ["queued", "sent", "delivered", "failed", "skipped"]);
export const actorTypeEnum = pgEnum("actor_type", ["staff", "customer", "system", "integration"]);
export const webhookStatusEnum = pgEnum("webhook_status", ["received", "processed", "ignored", "failed"]);
export const adPlatformEnum = pgEnum("ad_platform", AD_PLATFORMS);
export const salesChannelEnum = pgEnum("sales_channel", SALES_CHANNELS);
export const membershipPlanEnum = pgEnum("membership_plan", MEMBERSHIP_PLANS);
export const membershipStatusEnum = pgEnum("membership_status", MEMBERSHIP_STATUSES);
export const petLogKindEnum = pgEnum("pet_log_kind", PET_LOG_KINDS);
export const logReminderFrequencyEnum = pgEnum("log_reminder_frequency", LOG_REMINDER_FREQUENCIES);

const id = () => uuid().primaryKey().default(sql`gen_random_uuid()`);
const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// ── Staff & RBAC ───────────────────────────────────────────────────────
export const roles = pgTable("roles", {
  key: roleKeyEnum().primaryKey(),
  name: text().notNull(),
  description: text(),
});

export const rolePermissions = pgTable(
  "role_permissions",
  {
    role: roleKeyEnum()
      .notNull()
      .references(() => roles.key, { onDelete: "cascade" }),
    permission: text().notNull(),
    grantedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.role, t.permission] })],
);

export const staffUsers = pgTable(
  "staff_users",
  {
    id: id(),
    clerkUserId: text().unique(),
    email: text().notNull(),
    name: text(),
    role: roleKeyEnum()
      .notNull()
      .references(() => roles.key),
    status: staffStatusEnum().notNull().default("invited"),
    lastLoginAt: timestamp({ withTimezone: true }),
    invitedById: uuid(),
    ...timestamps,
  },
  (t) => [uniqueIndex("staff_users_email_idx").on(sql`lower(${t.email})`)],
);

// ── Customers & pets ───────────────────────────────────────────────────
export const customers = pgTable(
  "customers",
  {
    id: id(),
    /** Human-friendly reference shown to staff, e.g. CUS-938. */
    number: integer().generatedAlwaysAsIdentity({ startWith: 1000 }).unique(),
    clerkUserId: text().unique(),
    shopifyCustomerId: text().unique(),
    email: text().notNull(),
    firstName: text(),
    lastName: text(),
    phone: text(),
    smsOptIn: boolean().notNull().default(false),
    status: customerStatusEnum().notNull().default("active"),
    /** Set when the customer deleted their account: personal details are wiped, orders and kit records kept. */
    deletedAt: timestamp({ withTimezone: true }),
    /** Chosen at portal onboarding; null for customers who haven't signed in yet (e.g. Shopify-only). */
    customerType: customerTypeEnum(),
    onboardedAt: timestamp({ withTimezone: true }),
    legacyId: text().unique(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("customers_email_idx").on(sql`lower(${t.email})`),
    index("customers_name_idx").on(t.lastName, t.firstName),
  ],
);

export const addresses = pgTable("addresses", {
  id: id(),
  customerId: uuid()
    .notNull()
    .references(() => customers.id, { onDelete: "cascade" }),
  line1: text().notNull(),
  line2: text(),
  city: text().notNull(),
  region: text().notNull(),
  postalCode: text().notNull(),
  country: text().notNull().default("US"),
  isDefault: boolean().notNull().default(false),
  legacyId: text().unique(),
  ...timestamps,
});

export const pets = pgTable(
  "pets",
  {
    id: id(),
    number: integer().generatedAlwaysAsIdentity({ startWith: 1000 }).unique(),
    customerId: uuid()
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    name: text().notNull(),
    species: speciesEnum().notNull(),
    breed: text(),
    dateOfBirth: date(),
    sex: petSexEnum(),
    spayedNeutered: boolean(),
    weightLbs: real(),
    photoUrl: text(),
    microchip: text(),
    /** Notes from the pet's vet, carried over from the old app. */
    vetNotes: text(),
    notes: text(),
    legacyId: text().unique(),
    ...timestamps,
  },
  (t) => [index("pets_customer_idx").on(t.customerId), index("pets_species_idx").on(t.species)],
);

// ── Catalog & orders ───────────────────────────────────────────────────
/**
 * A pet's yearly membership, sold as a Shopify subscription (Shopify Subscriptions app). The order
 * webhook creates it from a membership SKU plus the `_pet_id` line property, and each renewal
 * order moves the period on a year. The month 6 kit is a $0 draft order the app creates once per
 * period: `month6KitPeriodStart` records which period it was made for, which keeps it idempotent.
 * The customer can pick which test it is (`month6PanelChoice`) until then.
 */
export const memberships = pgTable(
  "memberships",
  {
    id: id(),
    customerId: uuid()
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    /** Null only after the customer deleted their account (pets go, the record stays). */
    petId: uuid().references(() => pets.id, { onDelete: "set null" }),
    plan: membershipPlanEnum().notNull(),
    species: speciesEnum().notNull(),
    /** Essentials: the kit the member started with (and repeats at month 6). Null for Complete. */
    firstPanel: panelEnum(),
    status: membershipStatusEnum().notNull().default("active"),
    startedAt: timestamp({ withTimezone: true }).notNull(),
    currentPeriodStart: timestamp({ withTimezone: true }).notNull(),
    renewsAt: timestamp({ withTimezone: true }).notNull(),
    cancelledAt: timestamp({ withTimezone: true }),
    cancelReason: text(),
    /** The order that started the membership, and the newest (renewal) order. */
    shopifyOrderId: text().notNull().unique(),
    lastShopifyOrderId: text().notNull(),
    /** Shopify subscription contract, when Shopify tells us (see services/memberships.ts). */
    shopifySubscriptionContractId: text().unique(),
    /**
     * Set when the customer deleted their account with this membership active: the app can't cancel
     * a Shopify Subscriptions contract, so the team cancels it in Shopify. Cleared when Shopify tells
     * us the contract is cancelled.
     */
    shopifyCancelPendingAt: timestamp({ withTimezone: true }),
    /** When the team was emailed to cancel it (see alertTeamOfShopifyCancels). */
    shopifyCancelAlertedAt: timestamp({ withTimezone: true }),
    /**
     * The test the customer picked for this year's month 6 kit. Null means the default (see
     * month6Panel). Changeable until the kit is claimed for the period; a renewal clears it.
     */
    month6PanelChoice: panelEnum(),
    month6KitPeriodStart: timestamp({ withTimezone: true }),
    month6KitDraftOrderId: text(),
    month6KitShopifyOrderId: text(),
    month6KitCreatedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("memberships_customer_idx").on(t.customerId),
    index("memberships_pet_idx").on(t.petId),
    // One current membership per pet; a renewal moves the same row on.
    uniqueIndex("memberships_active_pet_idx").on(t.petId).where(sql`${t.status} = 'active'`),
  ],
);

/**
 * Refer a friend. Each customer gets one code (`referral_codes`), which Shopify knows as a 20%
 * once-per-customer discount. An order that used it becomes a `referrals` row: "joined" when it comes in,
 * "earned" when it ships, "rewarded" once the referrer's $20 code exists, or "void" if it was
 * cancelled or refunded before shipping. See services/referrals.ts.
 */
export const referralCodes = pgTable(
  "referral_codes",
  {
    id: id(),
    customerId: uuid()
      .notNull()
      .unique()
      .references(() => customers.id, { onDelete: "cascade" }),
    code: text().notNull(),
    /** Shopify's DiscountCodeNode id once the code exists there; null until then. */
    shopifyDiscountId: text(),
    ...timestamps,
  },
  (t) => [uniqueIndex("referral_codes_code_idx").on(sql`upper(${t.code})`)],
);

export const referrals = pgTable(
  "referrals",
  {
    id: id(),
    referrerCustomerId: uuid()
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    /** A friend is referred once: their first order. */
    referredCustomerId: uuid()
      .notNull()
      .unique()
      .references(() => customers.id, { onDelete: "cascade" }),
    orderId: uuid()
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: "cascade" }),
    code: text().notNull(),
    status: referralStatusEnum().notNull().default("joined"),
    earnedAt: timestamp({ withTimezone: true }),
    voidedAt: timestamp({ withTimezone: true }),
    voidReason: text(),
    /** The referrer's single-use reward code, and Shopify's id for it. */
    rewardCode: text().unique(),
    rewardShopifyDiscountId: text(),
    rewardIssuedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("referrals_referrer_idx").on(t.referrerCustomerId), index("referrals_status_idx").on(t.status)],
);

// ── Plan (v2 app) ──────────────────────────────────────────────────────
/**
 * Action plan items a customer ticked off for a pet (the v2 Plan screen). Items aren't stored:
 * they come from the pet's results (see planItems in @petwealth/domain), and `itemKey` names one,
 * e.g. "PW-ABC123:read". A row means checked; unticking deletes it.
 */
export const petPlanChecks = pgTable(
  "pet_plan_checks",
  {
    id: id(),
    customerId: uuid()
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    petId: uuid()
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    itemKey: text().notNull(),
    checkedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("pet_plan_checks_pet_item_idx").on(t.petId, t.itemKey)],
);

/**
 * A pet's daily log: brushing (one per day, drives the streak), symptoms and notes. `day` is the
 * calendar day in the lab's time zone (see planDay), so the streak and the evening reminder agree.
 */
export const petLogs = pgTable(
  "pet_logs",
  {
    id: id(),
    customerId: uuid()
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    petId: uuid()
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    kind: petLogKindEnum().notNull(),
    day: date({ mode: "string" }).notNull(),
    /** Symptom id from PET_SYMPTOMS (kind "symptom" only). */
    symptom: text(),
    note: text(),
    ...timestamps,
  },
  (t) => [
    index("pet_logs_pet_day_idx").on(t.petId, t.day),
    // One brush a day per pet: logging twice is the same as once.
    uniqueIndex("pet_logs_brush_day_idx").on(t.petId, t.day).where(sql`${t.kind} = 'brush'`),
  ],
);

/**
 * The photo on a log entry, stored small (resized on the phone or in the browser) and served only
 * to the pet's owner. Its own table, so reading the log never loads the pictures.
 */
export const petLogPhotos = pgTable("pet_log_photos", {
  logId: uuid()
    .primaryKey()
    .references(() => petLogs.id, { onDelete: "cascade" }),
  mimeType: text().notNull(),
  contentBase64: text().notNull(),
  ...timestamps,
});

/**
 * What a "shot" log entry adds: which shot, and when the next one is due. `type` is an id from
 * SHOT_TYPES (text, so the list can grow without a migration); `customName` is for "other" only.
 */
export const petShots = pgTable(
  "pet_shots",
  {
    logId: uuid()
      .primaryKey()
      .references(() => petLogs.id, { onDelete: "cascade" }),
    type: text().notNull(),
    customName: text(),
    nextDueOn: date({ mode: "string" }),
    ...timestamps,
  },
  (t) => [index("pet_shots_next_due_idx").on(t.nextDueOn)],
);

/**
 * One row per pet, shot and due date once its reminder is queued, which is what keeps it to one
 * reminder even if the entry is deleted and logged again. `shotKey` comes from shotKey() in domain.
 */
export const petShotReminders = pgTable(
  "pet_shot_reminders",
  {
    petId: uuid()
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    shotKey: text().notNull(),
    dueOn: date({ mode: "string" }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.petId, t.shotKey, t.dueOn] })],
);

/**
 * A medicine on a schedule (see domain/medicines.ts). Days and times are on the owner's clock in
 * `timeZone`. Doses due before `activeFrom` don't count. Stopping sets `stoppedAt`; the doses
 * already given stay on the log.
 */
export const petMedicines = pgTable(
  "pet_medicines",
  {
    id: id(),
    customerId: uuid()
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    petId: uuid()
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    name: text().notNull(),
    /** As the owner wrote it: "1 chew". */
    dose: text(),
    every: integer().notNull(),
    /** "day", "week" or "month". */
    unit: text().notNull(),
    /** "HH:MM", earliest first. */
    times: text().array().notNull(),
    startsOn: date({ mode: "string" }).notNull(),
    endsOn: date({ mode: "string" }),
    timeZone: text().notNull(),
    activeFrom: timestamp({ withTimezone: true }).notNull(),
    stoppedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("pet_medicines_pet_idx").on(t.petId), index("pet_medicines_active_idx").on(t.customerId).where(sql`${t.stoppedAt} is null`)],
);

/**
 * What a "medicine" log entry adds: what was given, as it was called then. For a dose of a medicine
 * on a schedule, also which dose, so each can be given once.
 */
export const petMedicineDoses = pgTable(
  "pet_medicine_doses",
  {
    logId: uuid()
      .primaryKey()
      .references(() => petLogs.id, { onDelete: "cascade" }),
    medicineId: uuid().references(() => petMedicines.id, { onDelete: "set null" }),
    name: text().notNull(),
    dose: text(),
    dueDay: date({ mode: "string" }),
    dueTime: text(),
    ...timestamps,
  },
  (t) => [uniqueIndex("pet_medicine_doses_slot_idx").on(t.medicineId, t.dueDay, t.dueTime)],
);

/** One row per dose once its reminder is queued, which is what keeps it to one reminder. */
export const petMedicineReminders = pgTable(
  "pet_medicine_reminders",
  {
    medicineId: uuid()
      .notNull()
      .references(() => petMedicines.id, { onDelete: "cascade" }),
    dueDay: date({ mode: "string" }).notNull(),
    dueTime: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.medicineId, t.dueDay, t.dueTime] })],
);

/**
 * Paperwork on a pet's profile (certifications, shot records and so on). `logId` is set when it was
 * attached to a shot on the log, and it is deleted with that entry. The file is in pet_record_files.
 */
export const petRecords = pgTable(
  "pet_records",
  {
    id: id(),
    customerId: uuid()
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    petId: uuid()
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    logId: uuid().references(() => petLogs.id, { onDelete: "cascade" }),
    kind: text({ enum: PET_RECORD_KINDS }).notNull(),
    title: text().notNull(),
    mimeType: text().notNull(),
    sizeBytes: integer().notNull(),
    ...timestamps,
  },
  (t) => [index("pet_records_pet_idx").on(t.petId, t.createdAt), index("pet_records_log_idx").on(t.logId)],
);

/** A record's file, served only to the pet's owner. Its own table, so lists never load the files. */
export const petRecordFiles = pgTable("pet_record_files", {
  recordId: uuid()
    .primaryKey()
    .references(() => petRecords.id, { onDelete: "cascade" }),
  contentBase64: text().notNull(),
});

export const products = pgTable("products", {
  id: id(),
  sku: text().notNull().unique(),
  shopifyVariantId: text().unique(),
  name: text().notNull(),
  species: speciesEnum().notNull(),
  testType: testTypeEnum().notNull(),
  priceCents: integer().notNull(),
  active: boolean().notNull().default(true),
  ...timestamps,
});

/**
 * Companies we sell to wholesale (e.g. a pet retailer). Staff add them when
 * recording a wholesale order; they are not customers and have no login.
 */
export const wholesaleAccounts = pgTable(
  "wholesale_accounts",
  {
    id: id(),
    name: text().notNull(),
    /** Which revenue plan line this company's orders count towards (Chewy is retail). */
    channel: salesChannelEnum().notNull().default("independents"),
    createdByStaffId: uuid().references(() => staffUsers.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [uniqueIndex("wholesale_accounts_name_idx").on(sql`lower(${t.name})`)],
);

export const orders = pgTable(
  "orders",
  {
    id: id(),
    /** Display number, e.g. PW-10234. Shopify's name is kept separately. */
    number: integer().generatedAlwaysAsIdentity({ startWith: 10000 }).unique(),
    shopifyOrderId: text().unique(),
    shopifyOrderName: text(),
    /** Null only on wholesale orders entered by staff, which belong to a wholesale account instead. */
    customerId: uuid().references(() => customers.id, { onDelete: "restrict" }),
    /** The company a wholesale order entered by staff is for. */
    wholesaleAccountId: uuid().references(() => wholesaleAccounts.id, { onDelete: "restrict" }),
    status: orderStatusEnum().notNull().default("open"),
    source: orderSourceEnum().notNull(),
    subtotalCents: integer().notNull(),
    discountCents: integer().notNull().default(0),
    shippingCents: integer().notNull().default(0),
    taxCents: integer().notNull().default(0),
    totalCents: integer().notNull(),
    shippingAddressId: uuid().references(() => addresses.id),
    placedAt: timestamp({ withTimezone: true }).notNull(),
    cancelledAt: timestamp({ withTimezone: true }),
    cancelReason: text(),
    /** The old app's order number, e.g. ORDER-GCS-123456-789. Customers may still quote it. */
    legacyOrderNumber: text().unique(),
    legacyId: text().unique(),
    /**
     * First-visit attribution from Shopify (landing page and referrer), set when
     * the order comes in. Null on orders from before it was recorded.
     */
    acquisitionChannel: text().$type<AcquisitionChannel>(),
    landingSite: text(),
    referringSite: text(),
    utmSource: text(),
    utmMedium: text(),
    utmCampaign: text(),
    gclid: text(),
    fbclid: text(),
    /** Shopify order tags (Faire orders are tagged "Wholesale") and sales channel, for the Revenue report. */
    shopifyTags: text().array(),
    shopifySourceName: text(),
    ...timestamps,
  },
  (t) => [
    index("orders_customer_idx").on(t.customerId),
    index("orders_placed_at_idx").on(t.placedAt),
    index("orders_wholesale_account_idx").on(t.wholesaleAccountId),
    check("orders_customer_or_wholesale_account", sql`${t.customerId} is not null or ${t.wholesaleAccountId} is not null`),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid()
      .notNull()
      .references(() => products.id),
    quantity: integer().notNull().default(1),
    unitPriceCents: integer().notNull(),
    /** Shopify line item id, so fulfilments can be matched to the kits they shipped. */
    shopifyLineItemId: text(),
    legacyId: text().unique(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

// ── Kits & shipping ────────────────────────────────────────────────────
export const kits = pgTable(
  "kits",
  {
    id: id(),
    /** Printed code, e.g. FFEC-002-946. Null until a physical kit is allocated. */
    code: text().unique(),
    orderId: uuid().references(() => orders.id, { onDelete: "restrict" }),
    orderItemId: uuid().references(() => orderItems.id, { onDelete: "restrict" }),
    customerId: uuid().references(() => customers.id, { onDelete: "restrict" }),
    petId: uuid().references(() => pets.id, { onDelete: "set null" }),
    species: speciesEnum().notNull(),
    panel: panelEnum().notNull(),
    status: kitStatusEnum().notNull().default("ordered"),
    statusChangedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    shippedAt: timestamp({ withTimezone: true }),
    activatedAt: timestamp({ withTimezone: true }),
    receivedAt: timestamp({ withTimezone: true }),
    completedAt: timestamp({ withTimezone: true }),
    /** Set with status "closed": why staff closed the kit out instead of completing it. */
    closeReason: kitCloseReasonEnum(),
    closedAt: timestamp({ withTimezone: true }),
    /** The kit sent to the customer in place of this closed-out one. */
    replacedByKitId: uuid().references((): AnyPgColumn => kits.id, { onDelete: "set null" }),
    legacyId: text().unique(),
    ...timestamps,
  },
  (t) => [
    index("kits_status_idx").on(t.status),
    index("kits_replaced_by_idx").on(t.replacedByKitId),
    index("kits_order_idx").on(t.orderId),
    index("kits_customer_idx").on(t.customerId),
    index("kits_pet_idx").on(t.petId),
  ],
);

/**
 * Kit ID generation. Staff generate a batch of printed codes for one species
 * and test; the files go to the manufacturer. Codes live here until a customer
 * registers the tube, which creates or fills the `kits` row (see returns.ts).
 *
 * Serials come from one sequence per species+test, starting at 500000 so they
 * never meet the old app's sequences (about 30,000 printed in total).
 */
export const KIT_SERIAL_START = 500_000;
const kitSerialSequence = (name: string) =>
  pgSequence(name, { startWith: KIT_SERIAL_START, minValue: KIT_SERIAL_START, maxValue: 999_999, increment: 1, cache: 1 });
// drizzle-kit only sees top-level exports, so each sequence is exported on its own.
export const kitSerialCfec = kitSerialSequence("kit_serial_cfec");
export const kitSerialCora = kitSerialSequence("kit_serial_cora");
export const kitSerialCres = kitSerialSequence("kit_serial_cres");
export const kitSerialFfec = kitSerialSequence("kit_serial_ffec");
export const kitSerialFora = kitSerialSequence("kit_serial_fora");
export const kitSerialFres = kitSerialSequence("kit_serial_fres");
/** Sequence name per species and test, e.g. `dog:fecal` → `kit_serial_cfec`. */
export const KIT_SERIAL_SEQUENCES = {
  "dog:fecal": "kit_serial_cfec",
  "dog:oral": "kit_serial_cora",
  "dog:respiratory": "kit_serial_cres",
  "cat:fecal": "kit_serial_ffec",
  "cat:oral": "kit_serial_fora",
  "cat:respiratory": "kit_serial_fres",
} as const;

export const kitBatches = pgTable(
  "kit_batches",
  {
    id: id(),
    number: integer().generatedAlwaysAsIdentity({ startWith: 1 }).unique(),
    species: speciesEnum().notNull(),
    panel: panelEnum().notNull(),
    quantity: integer().notNull(),
    firstCode: text().notNull(),
    lastCode: text().notNull(),
    lotNumber: text(),
    mfgDate: date(),
    notes: text(),
    createdById: uuid().references(() => staffUsers.id, { onDelete: "set null" }),
    createdByLabel: text(),
    ...timestamps,
  },
  (t) => [index("kit_batches_created_idx").on(t.createdAt)],
);

export const kitCodes = pgTable(
  "kit_codes",
  {
    code: text().primaryKey(),
    batchId: uuid()
      .notNull()
      .references(() => kitBatches.id, { onDelete: "cascade" }),
    /** Marked unusable by staff (misprint, lost box). Still accepted at registration for now. */
    voidedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("kit_codes_batch_idx").on(t.batchId, t.code)],
);

/**
 * A physical FedEx shipment. Return shipments group every kit a customer
 * registered together (one mailer, up to 10 tubes, one QR code / label) and
 * carry the customer-facing RMA number, e.g. PWR0100000.
 *
 * Lifecycle: pending (label being created) → label_created → in_transit →
 * delivered, or failed (carrier error — retry from admin) / exception / voided.
 */
/** A booked carrier pickup. Dates and times are local to the pickup address. */
export interface ShipmentPickup {
  confirmationCode: string;
  /** Carrier dispatch location, needed to cancel. */
  location: string;
  /** "YYYY-MM-DD" */
  date: string;
  /** "HH:MM" */
  readyTime: string;
  /** "HH:MM" */
  latestTime: string;
  instructions: string | null;
  /** ISO timestamp. */
  scheduledAt: string;
}

export const shipments = pgTable(
  "shipments",
  {
    id: id(),
    number: integer().generatedAlwaysAsIdentity({ startWith: 100000 }).unique(),
    direction: shipmentDirectionEnum().notNull(),
    carrier: text().notNull().default("fedex"),
    rmaNumber: text().unique(),
    /** Outbound shipments come from Shopify fulfilments (ShipStation / Defender). */
    shopifyFulfillmentId: text().unique(),
    trackingUrl: text(),
    customerId: uuid().references(() => customers.id, { onDelete: "set null" }),
    orderId: uuid().references(() => orders.id, { onDelete: "set null" }),
    /** Null until the carrier has created the shipment. */
    trackingNumber: text(),
    /** "qr_png" (show at the FedEx counter) or "pdf" (printable label). */
    labelFormat: text(),
    labelUrl: text(),
    /** No DB default: set explicitly ("pending" when the row is created before calling the carrier). */
    status: shipmentStatusEnum().notNull(),
    statusDetail: text(),
    error: text(),
    pickedUpAt: timestamp({ withTimezone: true }),
    deliveredAt: timestamp({ withTimezone: true }),
    lastTrackedAt: timestamp({ withTimezone: true }),
    lastCarrierEventAt: timestamp({ withTimezone: true }),
    /**
     * What this shipment cost us, from FedEx at our account rates: the price
     * on a printed label ("fedex_label"), or a rate quote for the service,
     * weight and ZIP codes FedEx tracking reports ("fedex_quote"). Null until
     * priced; the profit report then falls back to the unit cost estimate.
     */
    costCents: integer(),
    costSource: text(),
    /** Service, weight and ZIP codes the cost was quoted for. */
    costDetail: jsonb().$type<Record<string, unknown>>(),
    /** Last pricing attempt, so a shipment FedEx can't price is retried daily, not every run. */
    costCheckedAt: timestamp({ withTimezone: true }),
    costError: text(),
    /**
     * A FedEx driver pickup the customer booked for this return mailer (it then
     * carries a printed label). Null when they drop it off themselves or cancelled.
     */
    pickup: jsonb().$type<ShipmentPickup>(),
    legacyId: text().unique(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("shipments_tracking_idx").on(t.carrier, t.trackingNumber),
    index("shipments_tracking_poll_idx").on(t.status, t.lastTrackedAt),
    index("shipments_customer_idx").on(t.customerId),
  ],
);

/** A pet's profile photo, stored small (resized in the browser) and served only to the pet's owner. */
export const petPhotos = pgTable("pet_photos", {
  petId: uuid()
    .primaryKey()
    .references(() => pets.id, { onDelete: "cascade" }),
  mimeType: text().notNull(),
  contentBase64: text().notNull(),
  ...timestamps,
});

/**
 * AI-generated picture of a breed, shared by every pet of that species and
 * breed that has no photo of its own. Only breeds from the picker list.
 */
export const breedAvatars = pgTable(
  "breed_avatars",
  {
    id: id(),
    species: speciesEnum().notNull(),
    breed: text().notNull(),
    mimeType: text().notNull(),
    contentBase64: text().notNull(),
    /** Image model that drew it, e.g. "bfl/flux-3-image". */
    model: text().notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("breed_avatars_species_breed_idx").on(t.species, t.breed)],
);

/** Which kits travel in which shipment (a kit can have an outbound and a return, or a replacement). */
export const shipmentKits = pgTable(
  "shipment_kits",
  {
    shipmentId: uuid()
      .notNull()
      .references(() => shipments.id, { onDelete: "cascade" }),
    kitId: uuid()
      .notNull()
      .references(() => kits.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.shipmentId, t.kitId] }), index("shipment_kits_kit_idx").on(t.kitId)],
);

/**
 * The label/QR image the carrier returned, stored so customers can re-open it
 * and staff can re-send it. Base64; served only through authenticated routes.
 */
export const shipmentLabels = pgTable("shipment_labels", {
  shipmentId: uuid()
    .primaryKey()
    .references(() => shipments.id, { onDelete: "cascade" }),
  mimeType: text().notNull(),
  contentBase64: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// ── Lab ────────────────────────────────────────────────────────────────
export const labBatches = pgTable("lab_batches", {
  id: id(),
  number: integer().generatedAlwaysAsIdentity().unique(),
  filename: text().notNull(),
  blobUrl: text(),
  status: labBatchStatusEnum().notNull().default("uploaded"),
  rowCount: integer().notNull().default(0),
  /** Positive / negative control checks per panel. */
  runControls: jsonb().$type<RunControl[]>().notNull().default([]),
  /** Samples whose code didn't match a kit (typos, unknown kits). Staff can assign them. */
  unmatched: jsonb().$type<(SampleGroup & { reason: string })[]>().notNull().default([]),
  /** Rows with no kit ID, grouped by panel, held for a person (never guessed). */
  held: jsonb().$type<StoredHeldRows[]>().notNull().default([]),
  /** What cleanup did to the file (IDs uppercased, controls and off-panel rows set aside). */
  cleanup: jsonb().$type<LabCleanupSummary>(),
  /** AI review of the upload: plain-English notes and checked kit suggestions. */
  aiReview: jsonb().$type<LabRunReview>(),
  /** The uploaded file, kept for traceability. */
  sourceCsv: text(),
  uploadedById: uuid().references(() => staffUsers.id),
  releasedById: uuid().references(() => staffUsers.id),
  releasedAt: timestamp({ withTimezone: true }),
  ...timestamps,
});

export const labResults = pgTable(
  "lab_results",
  {
    id: id(),
    kitId: uuid()
      .notNull()
      .references(() => kits.id, { onDelete: "restrict" }),
    batchId: uuid().references(() => labBatches.id, { onDelete: "set null" }),
    status: labResultStatusEnum().notNull().default("pending"),
    healthStatus: healthStatusEnum(),
    /** Sample name as written in the lab file. */
    sample: text(),
    panelCode: text(),
    targets: jsonb().$type<TargetResult[]>().notNull().default([]),
    controls: jsonb().$type<ControlReading[]>().notNull().default([]),
    /** Review warnings from the upload (omitted wells, failed controls, ...). */
    flags: jsonb().$type<string[]>().notNull().default([]),
    /** Parsed lab row(s), stored verbatim for traceability. */
    raw: jsonb().$type<Record<string, unknown>>().notNull(),
    reviewedById: uuid().references(() => staffUsers.id),
    reviewedAt: timestamp({ withTimezone: true }),
    pdfUrl: text(),
    reportedAt: timestamp({ withTimezone: true }).notNull(),
    releasedAt: timestamp({ withTimezone: true }),
    legacyId: text().unique(),
    ...timestamps,
  },
  (t) => [
    index("lab_results_kit_idx").on(t.kitId),
    index("lab_results_batch_idx").on(t.batchId),
    index("lab_results_status_idx").on(t.status),
    index("lab_results_health_idx").on(t.healthStatus),
  ],
);

export const aiReports = pgTable("ai_reports", {
  id: id(),
  labResultId: uuid()
    .notNull()
    .references(() => labResults.id, { onDelete: "cascade" }),
  version: integer().notNull().default(1),
  model: text().notNull(),
  content: jsonb().$type<Record<string, unknown>>().notNull(),
  reviewedById: uuid().references(() => staffUsers.id),
  reviewedAt: timestamp({ withTimezone: true }),
  legacyId: text().unique(),
  ...timestamps,
});

export const rerunQueue = pgTable("rerun_queue", {
  id: id(),
  kitId: uuid()
    .notNull()
    .references(() => kits.id, { onDelete: "cascade" }),
  target: text().notNull(),
  reason: text(),
  attempts: integer().notNull().default(1),
  status: rerunStatusEnum().notNull().default("active"),
  legacyId: text().unique(),
  ...timestamps,
});

// ── Communications & audit ─────────────────────────────────────────────
export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    customerId: uuid()
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    kitId: uuid().references(() => kits.id, { onDelete: "set null" }),
    /** The shot a shot reminder is about; null again once that entry is deleted, which stops the reminder. */
    petLogId: uuid().references(() => petLogs.id, { onDelete: "set null" }),
    /** The medicine a medicine reminder is about; null again once its pet is removed, which stops the reminder. */
    petMedicineId: uuid().references(() => petMedicines.id, { onDelete: "set null" }),
    channel: notificationChannelEnum().notNull(),
    template: text().notNull(),
    status: notificationStatusEnum().notNull().default("queued"),
    providerMessageId: text(),
    error: text(),
    /** Email subject as sent (null for texts and for emails sent before Dec 2026). */
    subject: text(),
    /** What the customer received: the email HTML, or the text message body. */
    body: text(),
    sentAt: timestamp({ withTimezone: true }),
    /** From the provider's delivery receipt (Resend webhook for email, Twilio for texts). */
    deliveredAt: timestamp({ withTimezone: true }),
    /** First time the email was opened, when Resend open tracking is on. */
    openedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("notifications_status_idx").on(t.status),
    index("notifications_customer_idx").on(t.customerId),
    index("notifications_kit_idx").on(t.kitId),
    index("notifications_pet_log_idx").on(t.petLogId),
    index("notifications_pet_medicine_idx").on(t.petMedicineId),
    index("notifications_provider_idx").on(t.providerMessageId),
    index("notifications_created_idx").on(t.createdAt),
  ],
);

/**
 * Devices signed in to the Petwealth mobile app, for push notifications. A token
 * belongs to whoever signed in on that device last; tokens Expo reports as no
 * longer registered (app deleted) are removed when a push to them fails.
 */
export const pushTokens = pgTable(
  "push_tokens",
  {
    id: id(),
    customerId: uuid()
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    /** Expo push token, e.g. ExponentPushToken[xxxxxxxx]. */
    token: text().notNull().unique(),
    platform: text().notNull(),
    /** The app's version ("1.0.2") when it last registered; null for builds before 1.0.2 sent it. */
    appVersion: text(),
    lastSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [index("push_tokens_customer_idx").on(t.customerId)],
);

/**
 * What the customer lets the app send as push notifications (v2 Notifications screen). One row per
 * customer, written the first time they change something; no row means the defaults (see
 * DEFAULT_NOTIFICATION_SETTINGS), which match what we sent before the screen existed.
 */
export const notificationSettings = pgTable("notification_settings", {
  customerId: uuid()
    .primaryKey()
    .references(() => customers.id, { onDelete: "cascade" }),
  logReminders: logReminderFrequencyEnum().notNull().default("daily"),
  kitReminders: boolean().notNull().default(true),
  kitUpdates: boolean().notNull().default(true),
  shotReminders: boolean().notNull().default(true),
  medicineReminders: boolean().notNull().default(true),
  ...timestamps,
});

/** Append-only audit log. Never update or delete rows. */
export const events = pgTable(
  "events",
  {
    id: id(),
    entityType: text().notNull(),
    entityId: uuid().notNull(),
    type: text().notNull(),
    actorType: actorTypeEnum().notNull(),
    actorId: text(),
    actorLabel: text(),
    payload: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    // clock_timestamp(), not now(): now() is fixed for the whole transaction, which
    // would give several steps of one action identical timestamps and scramble the timeline.
    occurredAt: timestamp({ withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  },
  (t) => [index("events_entity_idx").on(t.entityType, t.entityId, t.occurredAt)],
);

/**
 * Every inbound webhook delivery (Shopify, later FedEx/Twilio). Gives us
 * idempotency (providers retry and may deliver twice), an audit trail, and a
 * way to replay failures. Payloads can contain customer PII — keep access
 * staff-only and prune old rows.
 */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: id(),
    source: text().notNull(),
    /** Provider's delivery id, e.g. X-Shopify-Webhook-Id. */
    externalId: text().notNull(),
    topic: text().notNull(),
    shopDomain: text(),
    payload: jsonb().$type<Record<string, unknown>>().notNull(),
    status: webhookStatusEnum().notNull().default("received"),
    result: jsonb().$type<Record<string, unknown>>(),
    error: text(),
    attempts: integer().notNull().default(1),
    receivedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex("webhook_events_source_external_idx").on(t.source, t.externalId),
    index("webhook_events_status_idx").on(t.status, t.receivedAt),
  ],
);

// ── Ad spend ───────────────────────────────────────────────────────────

/**
 * Daily spend per campaign, pulled from Google Ads and Meta by the hourly
 * cron. Re-pulled days are upserted, because both platforms revise recent
 * days. Dates are the ad account's own day (set accounts to US Eastern).
 */
export const adSpendDaily = pgTable(
  "ad_spend_daily",
  {
    id: id(),
    platform: adPlatformEnum().notNull(),
    accountId: text().notNull(),
    campaignId: text().notNull(),
    campaignName: text().notNull(),
    date: date({ mode: "string" }).notNull(),
    spendCents: integer().notNull(),
    impressions: integer().notNull().default(0),
    clicks: integer().notNull().default(0),
    /** What the platform claims; shown only beside our own Shopify numbers. */
    platformConversions: real().notNull().default(0),
    platformConversionValueCents: integer().notNull().default(0),
    currency: text().notNull().default("USD"),
    syncedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("ad_spend_daily_campaign_day_idx").on(t.platform, t.accountId, t.campaignId, t.date),
    index("ad_spend_daily_date_idx").on(t.date),
  ],
);

export const unitCostComponentEnum = pgEnum("unit_cost_component", ["unit", "air_freight", "ship_to_customer", "return_ship", "lab_processing"]);

/**
 * What a kit costs us, edited on the admin Costs page. `item` is a test type
 * (complete, fecal, oral, respiratory) for kit and shipping costs, or a panel
 * (fecal, oral, respiratory) for lab processing. Each row applies to orders
 * placed on or after `effectiveFrom`, so a price change is a new row and past
 * months keep their old cost. Kept out of code because the repo is public.
 */
export const unitCosts = pgTable(
  "unit_costs",
  {
    id: id(),
    item: text().notNull(),
    component: unitCostComponentEnum().notNull(),
    effectiveFrom: date({ mode: "string" }).notNull(),
    cents: integer().notNull(),
    createdByStaffId: uuid().references(() => staffUsers.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [uniqueIndex("unit_costs_item_component_from_idx").on(t.item, t.component, t.effectiveFrom)],
);

/**
 * Monthly revenue targets per sales channel, edited on the admin Revenue plan
 * page and read by the Revenue report. Kept out of code because the repo is
 * public. `month` is the first of the month.
 */
export const revenuePlan = pgTable(
  "revenue_plan",
  {
    id: id(),
    month: date({ mode: "string" }).notNull(),
    channel: salesChannelEnum().notNull(),
    cents: integer().notNull(),
    updatedByStaffId: uuid().references(() => staffUsers.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("revenue_plan_month_channel_idx").on(t.month, t.channel),
    check("revenue_plan_first_of_month", sql`extract(day from ${t.month}) = 1`),
  ],
);

/** Last sync per platform, so the page can say how fresh the numbers are. */
export const adSyncState = pgTable("ad_sync_state", {
  platform: adPlatformEnum().primaryKey(),
  lastAttemptAt: timestamp({ withTimezone: true }),
  lastSuccessAt: timestamp({ withTimezone: true }),
  lastError: text(),
  /** Rows written by the last successful sync. */
  rows: integer().notNull().default(0),
});

/**
 * An ad platform connected from the admin ("Connect Google Ads") rather than
 * with credentials pasted into env vars. The refresh token is encrypted with
 * AD_TOKEN_ENCRYPTION_KEY (packages/api/src/secret-box.ts).
 */
export const adConnections = pgTable("ad_connections", {
  platform: adPlatformEnum().primaryKey(),
  refreshTokenEnc: text().notNull(),
  /** The Google account that signed in. */
  accountEmail: text(),
  /** Every ad account that sign-in can reach, as of the last refresh. */
  availableAccounts: jsonb().$type<AdAccountOption[]>().notNull().default([]),
  /** The accounts the sync reads. */
  selectedAccounts: jsonb().$type<AdAccountOption[]>().notNull().default([]),
  connectedByStaffId: uuid().references(() => staffUsers.id, { onDelete: "set null" }),
  connectedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  ...timestamps,
});

// ── Relations (for the relational query API) ──────────────────────────
export const customersRelations = relations(customers, ({ many }) => ({
  pets: many(pets),
  orders: many(orders),
  kits: many(kits),
  addresses: many(addresses),
}));
export const petsRelations = relations(pets, ({ one, many }) => ({
  customer: one(customers, { fields: [pets.customerId], references: [customers.id] }),
  kits: many(kits),
  memberships: many(memberships),
  planChecks: many(petPlanChecks),
  logs: many(petLogs),
}));
export const petPlanChecksRelations = relations(petPlanChecks, ({ one }) => ({
  pet: one(pets, { fields: [petPlanChecks.petId], references: [pets.id] }),
}));
export const petLogsRelations = relations(petLogs, ({ one }) => ({
  pet: one(pets, { fields: [petLogs.petId], references: [pets.id] }),
}));
export const membershipsRelations = relations(memberships, ({ one }) => ({
  customer: one(customers, { fields: [memberships.customerId], references: [customers.id] }),
  pet: one(pets, { fields: [memberships.petId], references: [pets.id] }),
}));
export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, { fields: [orders.customerId], references: [customers.id] }),
  wholesaleAccount: one(wholesaleAccounts, { fields: [orders.wholesaleAccountId], references: [wholesaleAccounts.id] }),
  items: many(orderItems),
  kits: many(kits),
  shippingAddress: one(addresses, { fields: [orders.shippingAddressId], references: [addresses.id] }),
}));
export const wholesaleAccountsRelations = relations(wholesaleAccounts, ({ many }) => ({
  orders: many(orders),
}));
export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  product: one(products, { fields: [orderItems.productId], references: [products.id] }),
}));
export const kitsRelations = relations(kits, ({ one, many }) => ({
  order: one(orders, { fields: [kits.orderId], references: [orders.id] }),
  customer: one(customers, { fields: [kits.customerId], references: [customers.id] }),
  pet: one(pets, { fields: [kits.petId], references: [pets.id] }),
  shipmentLinks: many(shipmentKits),
  labResults: many(labResults),
  replacedBy: one(kits, { fields: [kits.replacedByKitId], references: [kits.id], relationName: "kit_replacement" }),
  replaces: many(kits, { relationName: "kit_replacement" }),
}));
export const kitBatchesRelations = relations(kitBatches, ({ one, many }) => ({
  codes: many(kitCodes),
  createdBy: one(staffUsers, { fields: [kitBatches.createdById], references: [staffUsers.id] }),
}));
export const kitCodesRelations = relations(kitCodes, ({ one }) => ({
  batch: one(kitBatches, { fields: [kitCodes.batchId], references: [kitBatches.id] }),
}));
export const shipmentsRelations = relations(shipments, ({ one, many }) => ({
  kits: many(shipmentKits),
  customer: one(customers, { fields: [shipments.customerId], references: [customers.id] }),
  order: one(orders, { fields: [shipments.orderId], references: [orders.id] }),
  label: one(shipmentLabels, { fields: [shipments.id], references: [shipmentLabels.shipmentId] }),
}));
export const shipmentKitsRelations = relations(shipmentKits, ({ one }) => ({
  shipment: one(shipments, { fields: [shipmentKits.shipmentId], references: [shipments.id] }),
  kit: one(kits, { fields: [shipmentKits.kitId], references: [kits.id] }),
}));
export const shipmentLabelsRelations = relations(shipmentLabels, ({ one }) => ({
  shipment: one(shipments, { fields: [shipmentLabels.shipmentId], references: [shipments.id] }),
}));
export const labResultsRelations = relations(labResults, ({ one }) => ({
  kit: one(kits, { fields: [labResults.kitId], references: [kits.id] }),
  batch: one(labBatches, { fields: [labResults.batchId], references: [labBatches.id] }),
}));
export const labBatchesRelations = relations(labBatches, ({ many }) => ({
  results: many(labResults),
}));
export const addressesRelations = relations(addresses, ({ one }) => ({
  customer: one(customers, { fields: [addresses.customerId], references: [customers.id] }),
}));
export const staffUsersRelations = relations(staffUsers, ({ one }) => ({
  roleRef: one(roles, { fields: [staffUsers.role], references: [roles.key] }),
}));
