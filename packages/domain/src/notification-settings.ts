/**
 * What a customer lets the app send them as push notifications (v2 Notifications screen). Emails
 * and texts don't follow these settings (kit and result news always goes out by email), except shot
 * and medicine reminders: turning those off stops both the push and the email.
 *
 * No saved settings means the defaults, which match what we sent before the screen existed.
 */

export const LOG_REMINDER_FREQUENCIES = ["off", "daily", "weekly"] as const;
export type LogReminderFrequency = (typeof LOG_REMINDER_FREQUENCIES)[number];
export const isLogReminderFrequency = (v: unknown): v is LogReminderFrequency => (LOG_REMINDER_FREQUENCIES as readonly unknown[]).includes(v);

export interface NotificationSettings {
  /** The evening "Anything new with Kaia?" push. */
  logReminders: LogReminderFrequency;
  /** Reminders to send back a kit that's waiting at home. */
  kitReminders: boolean;
  /** On the way to the lab, at the lab, results ready. */
  kitUpdates: boolean;
  /** A month before a logged shot's next one is due, by push and email. */
  shotReminders: boolean;
  /** When a dose of a medicine on a schedule is due, by push (and email when doses are a week or more apart). */
  medicineReminders: boolean;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = { logReminders: "daily", kitReminders: true, kitUpdates: true, shotReminders: true, medicineReminders: true };

/** Weekly log reminders go out on this day of the week (0 is Sunday), in the evening. */
export const WEEKLY_LOG_REMINDER_DAY = 0;

/** The choices on the screen, in order, with when each one goes out. */
export const LOG_REMINDER_OPTIONS: { id: Exclude<LogReminderFrequency, "off">; label: string; when: string }[] = [
  { id: "daily", label: "Daily", when: "In the evening, on days nothing has been logged yet." },
  { id: "weekly", label: "Weekly", when: "Sunday evenings, if nothing has been logged that day." },
];

/** Is a log reminder due on this yyyy-mm-dd day (the lab's calendar day, see planDay)? */
export function logReminderDue(frequency: LogReminderFrequency, day: string): boolean {
  if (frequency === "off") return false;
  if (frequency === "daily") return true;
  return new Date(`${day}T12:00:00Z`).getUTCDay() === WEEKLY_LOG_REMINDER_DAY;
}

/** Push templates each setting covers. Anything not listed always goes out. */
const SETTING_FOR_TEMPLATE: Record<string, keyof NotificationSettings> = {
  log_reminder: "logReminders",
  mail_sample_reminder: "kitReminders",
  kit_in_transit: "kitUpdates",
  kit_received: "kitUpdates",
  results_ready: "kitUpdates",
  shot_reminder: "shotReminders",
  medicine_reminder: "medicineReminders",
};

/** May this push template go to a customer with these settings? (How often is checked when queueing.) */
export function pushAllowed(settings: NotificationSettings, template: string): boolean {
  const key = SETTING_FOR_TEMPLATE[template];
  if (!key) return true;
  const value = settings[key];
  return typeof value === "boolean" ? value : value !== "off";
}

/** Read a partial update from a form or the app; unknown or missing fields are left out. */
export function parseNotificationSettings(input: unknown): Partial<NotificationSettings> {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out: Partial<NotificationSettings> = {};
  if (isLogReminderFrequency(o.logReminders)) out.logReminders = o.logReminders;
  if (typeof o.kitReminders === "boolean") out.kitReminders = o.kitReminders;
  if (typeof o.kitUpdates === "boolean") out.kitUpdates = o.kitUpdates;
  if (typeof o.shotReminders === "boolean") out.shotReminders = o.shotReminders;
  if (typeof o.medicineReminders === "boolean") out.medicineReminders = o.medicineReminders;
  return out;
}
