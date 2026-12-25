import { describe, expect, it } from "vitest";
import { shotReminderEmail } from "./shot-reminder";

const base = { firstName: "Sam", logUrl: "https://app.petwealth.com/v2/plan/log?pet=1", settingsUrl: "https://app.petwealth.com/v2/notifications" };
const rabies = { petName: "Kaia", label: "Rabies shot", dueOn: "2027-01-24" };

describe("shotReminderEmail", () => {
  it("says what is due and when, with the log and the off switch", () => {
    const e = shotReminderEmail({ ...base, shots: [rabies] });
    expect(e.subject).toBe("Kaia's next Rabies shot");
    expect(e.text).toContain("Kaia: Rabies shot. Due Jan 24, 2027");
    expect(e.html).toContain('href="https://app.petwealth.com/v2/plan/log?pet=1"');
    expect(e.html).toContain('href="https://app.petwealth.com/v2/notifications"');
  });

  it("lists several shots in one email, and escapes names", () => {
    const e = shotReminderEmail({ ...base, firstName: null, shots: [rabies, { petName: "<b>Bo</b>", label: "DHPP shot", dueOn: "2027-01-25" }] });
    expect(e.text).toContain("These shots are coming up");
    expect(e.html).toContain("&lt;b&gt;Bo&lt;/b&gt;: DHPP shot");
    expect(e.html).not.toContain("<b>Bo</b>");
    expect(e.html + e.text + e.subject).not.toMatch(/[\u2013\u2014]/);
  });
});
