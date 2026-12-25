/**
 * The v2 Notifications screen: what a customer lets the app send them. Push senders read these
 * with notificationSettingsFor (see deliverQueuedPushes and queueLogReminders).
 */
import { eq, getDb, schema as s, type DbOrTx } from "@petwealth/db";
import { DEFAULT_NOTIFICATION_SETTINGS, parseNotificationSettings, type NotificationSettings } from "@petwealth/domain";
import { type CustomerContext } from "../context";
import { invalid } from "../errors";
import { getAppV2Home, type AppV2KitAtHome } from "./app-v2";

/** A customer's settings, or the defaults when they've never changed anything. */
export async function notificationSettingsFor(customerId: string, db: DbOrTx = getDb()): Promise<NotificationSettings> {
  const row = await db.query.notificationSettings.findFirst({ where: eq(s.notificationSettings.customerId, customerId) });
  if (!row) return { ...DEFAULT_NOTIFICATION_SETTINGS };
  return { logReminders: row.logReminders, kitReminders: row.kitReminders, kitUpdates: row.kitUpdates, shotReminders: row.shotReminders, medicineReminders: row.medicineReminders };
}

export interface AppV2Notifications {
  settings: NotificationSettings;
  /** Pet names, for "Anything new with Kaia and Miso?". */
  petNames: string[];
  /** The first kit waiting at home, if any, for the kit reminder section. */
  kitAtHome: (AppV2KitAtHome & { petName: string | null }) | null;
}

/** Everything the screen shows. */
export async function getAppV2Notifications(ctx: CustomerContext): Promise<AppV2Notifications> {
  const [settings, home] = await Promise.all([notificationSettingsFor(ctx.customerId), getAppV2Home(ctx)]);
  const kit = home.kitsAtHome[0];
  return {
    settings,
    petNames: home.pets.map((p) => p.name),
    kitAtHome: kit ? { ...kit, petName: home.pets.find((p) => p.id === kit.petId)?.name ?? null } : null,
  };
}

/** Change one or more settings. Returns the settings now saved. */
export async function updateNotificationSettings(ctx: CustomerContext, input: unknown): Promise<NotificationSettings> {
  const change = parseNotificationSettings(input);
  if (!Object.keys(change).length) throw invalid("Nothing to change.");
  const db = getDb();
  const current = await notificationSettingsFor(ctx.customerId, db);
  const next = { ...current, ...change };
  await db
    .insert(s.notificationSettings)
    .values({ customerId: ctx.customerId, ...next })
    .onConflictDoUpdate({ target: s.notificationSettings.customerId, set: { ...change, updatedAt: new Date() } });
  return next;
}
