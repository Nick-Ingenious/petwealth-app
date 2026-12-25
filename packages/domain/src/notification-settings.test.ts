import { describe, expect, it } from "vitest";
import { DEFAULT_NOTIFICATION_SETTINGS, logReminderDue, parseNotificationSettings, pushAllowed } from "./notification-settings";

describe("logReminderDue", () => {
  it("daily is due every day, off never", () => {
    expect(logReminderDue("daily", "2026-12-15")).toBe(true);
    expect(logReminderDue("off", "2026-12-13")).toBe(false);
  });

  it("weekly is due on Sundays only", () => {
    expect(logReminderDue("weekly", "2026-12-13")).toBe(true); // Sunday
    expect(logReminderDue("weekly", "2026-12-14")).toBe(false);
    expect(logReminderDue("weekly", "2026-12-19")).toBe(false);
  });
});

describe("pushAllowed", () => {
  it("allows everything by default", () => {
    for (const t of ["log_reminder", "mail_sample_reminder", "kit_in_transit", "kit_received", "results_ready"]) {
      expect(pushAllowed(DEFAULT_NOTIFICATION_SETTINGS, t)).toBe(true);
    }
  });

  it("follows each setting", () => {
    const off = { logReminders: "off", kitReminders: false, kitUpdates: false, shotReminders: false, medicineReminders: false } as const;
    expect(pushAllowed(off, "log_reminder")).toBe(false);
    expect(pushAllowed(off, "mail_sample_reminder")).toBe(false);
    expect(pushAllowed(off, "kit_in_transit")).toBe(false);
    expect(pushAllowed(off, "results_ready")).toBe(false);
    expect(pushAllowed(off, "shot_reminder")).toBe(false);
    expect(pushAllowed(off, "medicine_reminder")).toBe(false);
    expect(pushAllowed({ ...off, logReminders: "weekly" }, "log_reminder")).toBe(true);
    expect(pushAllowed(off, "something_new")).toBe(true);
  });
});

describe("parseNotificationSettings", () => {
  it("keeps only valid fields", () => {
    expect(parseNotificationSettings({ logReminders: "weekly", kitReminders: false, kitUpdates: "no", extra: 1 })).toEqual({ logReminders: "weekly", kitReminders: false });
    expect(parseNotificationSettings({ logReminders: "monthly" })).toEqual({});
    expect(parseNotificationSettings(null)).toEqual({});
  });
});
