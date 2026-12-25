import { describe, expect, it } from "vitest";
import { medicineReminderEmail } from "./medicine-reminder";

const base = { firstName: "Sam", logUrl: "https://app.petwealth.com/v2/plan/log?pet=1", settingsUrl: "https://app.petwealth.com/v2/notifications" };
const chew = { petName: "Kaia", name: "Heartgard", dose: "1 chew", time: "08:00" };

describe("medicineReminderEmail", () => {
  it("says what is due and when, with the log and the off switch", () => {
    const e = medicineReminderEmail({ ...base, due: [chew] });
    expect(e.subject).toBe("Kaia's Heartgard is due");
    expect(e.text).toContain("Kaia: Heartgard. 1 chew, due at 8:00 AM");
    expect(e.html).toContain('href="https://app.petwealth.com/v2/plan/log?pet=1"');
    expect(e.html).toContain('href="https://app.petwealth.com/v2/notifications"');
  });

  it("lists several in one email, and escapes what the owner wrote", () => {
    const e = medicineReminderEmail({ ...base, firstName: null, due: [chew, { petName: "Bo", name: "<b>x</b>", dose: "<i>2</i>", time: "20:00" }] });
    expect(e.text).toContain("These are due today");
    expect(e.html).not.toMatch(/<b>x<\/b>|<i>2<\/i>/);
    expect(e.html + e.text + e.subject).not.toMatch(/[\u2013\u2014]/);
  });
});
