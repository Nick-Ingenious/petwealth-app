import { describe, expect, it } from "vitest";
import {
  clockIn, doseToMark, doseToRemind, doseWhen, medicineEmails, medicineReminderCopy, medicineState, scheduleLine, scheduleProblem, slotInstant,
  type DoseSlot, type MedicineSchedule,
} from "./medicines";

const NY = "America/New_York";
const base: MedicineSchedule = { every: 1, unit: "day", times: ["08:00"], startsOn: "2026-01-01", endsOn: null, timeZone: NY };
const long = new Date("2025-01-01T00:00:00Z"); // saved long ago
const at = (day: string, time: string, zone = NY) => slotInstant({ day, time }, zone);
const state = (s: Partial<MedicineSchedule>, now: Date, given: DoseSlot[] = [], from = long) => medicineState({ ...base, ...s }, given, from, now);

/** Walk the clock forward and collect each dose as it comes due. */
function run(s: Partial<MedicineSchedule>, from: string, days: number) {
  const seen: string[] = [];
  const start = Date.parse(`${from}T00:00:00Z`);
  for (let t = start; t < start + days * 86400_000; t += 10 * 60_000) {
    const { due } = state(s, new Date(t));
    const key = due && `${due.day} ${due.time}`;
    if (key && !seen.includes(key)) seen.push(key);
  }
  return seen;
}

describe("dose days", () => {
  it("monthly on the 31st uses the last day of shorter months, then goes back to the 31st", () => {
    expect(run({ unit: "month", startsOn: "2026-01-31" }, "2026-02-01", 95)).toEqual(["2026-01-31 08:00", "2026-02-28 08:00", "2026-03-31 08:00", "2026-04-30 08:00"]);
  });

  it("handles a leap day and every 3 months across a year end", () => {
    expect(state({ unit: "month", startsOn: "2027-12-31" }, at("2028-02-29", "09:00")).due).toEqual({ day: "2028-02-29", time: "08:00" });
    expect(state({ unit: "month", every: 3, startsOn: "2026-11-30" }, at("2027-01-05", "09:00")).next).toEqual({ day: "2027-02-28", time: "08:00" });
    expect(state({ unit: "month", every: 12, startsOn: "2028-02-29" }, at("2029-03-01", "09:00")).due).toEqual({ day: "2029-02-28", time: "08:00" });
  });

  it("every 2 weeks and every 3 days count from the first day", () => {
    expect(state({ unit: "week", every: 2, startsOn: "2026-03-02" }, at("2026-03-10", "12:00")).next).toEqual({ day: "2026-03-16", time: "08:00" });
    expect(run({ every: 3, startsOn: "2026-12-29" }, "2026-12-29", 8)).toEqual(["2026-12-29 08:00", "2027-01-01 08:00", "2027-01-04 08:00"]);
  });

  it("stops after the last day", () => {
    expect(run({ startsOn: "2026-05-01", endsOn: "2026-05-02", times: ["08:00", "20:00"] }, "2026-04-30", 12)).toEqual(["2026-05-01 08:00", "2026-05-01 20:00", "2026-05-02 08:00", "2026-05-02 20:00"]);
    const course = { startsOn: "2026-05-01", endsOn: "2026-05-02" };
    expect(state(course, at("2026-05-03", "08:00")).due).toEqual({ day: "2026-05-02", time: "08:00" });
    expect(state(course, at("2026-05-03", "08:00"), [{ day: "2026-05-02", time: "08:00" }]).finished).toBe(true);
    expect(state(course, at("2026-06-30", "08:00"))).toMatchObject({ due: null, finished: true });
  });
});

describe("clock changes", () => {
  it("keeps the same time on the clock through both changes", () => {
    expect(at("2026-03-07", "08:00").toISOString()).toBe("2026-03-07T13:00:00.000Z");
    expect(at("2026-03-08", "08:00").toISOString()).toBe("2026-03-08T12:00:00.000Z");
    expect(at("2026-10-31", "08:00").toISOString()).toBe("2026-10-31T12:00:00.000Z");
    expect(at("2026-11-01", "08:00").toISOString()).toBe("2026-11-01T13:00:00.000Z");
  });

  it("a time the clock skips lands just after the gap, and one it shows twice counts once", () => {
    expect(at("2026-03-08", "02:30").toISOString()).toBe("2026-03-08T07:30:00.000Z"); // 3:30 AM
    expect(at("2026-11-01", "01:30").toISOString()).toBe("2026-11-01T05:30:00.000Z"); // the first 1:30 AM
    expect(run({ times: ["02:30"], startsOn: "2026-03-07" }, "2026-03-07", 3)).toEqual(["2026-03-07 02:30", "2026-03-08 02:30", "2026-03-09 02:30"]);
    expect(run({ times: ["01:30"], startsOn: "2026-10-31" }, "2026-10-31", 3)).toEqual(["2026-10-31 01:30", "2026-11-01 01:30", "2026-11-02 01:30"]);
  });

  it("works in zones that change on other days, never change, or have half hours", () => {
    expect(at("2026-10-04", "02:30", "Australia/Sydney").toISOString()).toBe("2026-10-03T16:30:00.000Z");
    expect(at("2026-07-01", "08:00", "America/Phoenix").toISOString()).toBe("2026-07-01T15:00:00.000Z");
    expect(at("2026-07-01", "08:00", "Asia/Kolkata").toISOString()).toBe("2026-07-01T02:30:00.000Z");
    expect(clockIn("Pacific/Honolulu", new Date("2026-12-26T03:00:00Z"))).toEqual({ day: "2026-12-25", time: "17:00" });
    expect(clockIn(NY, new Date("2026-12-26T05:00:00Z"))).toEqual({ day: "2026-12-26", time: "00:00" });
  });
});

describe("medicineState", () => {
  const twice = { times: ["08:00", "20:00"] };

  it("is due from its time until the next one's, and a missed dose isn't carried over", () => {
    expect(state(twice, at("2026-05-01", "07:59")).due).toEqual({ day: "2026-04-30", time: "20:00" });
    expect(state(twice, at("2026-05-01", "08:00")).due).toEqual({ day: "2026-05-01", time: "08:00" });
    expect(state(twice, at("2026-05-01", "20:00"))).toMatchObject({ due: { day: "2026-05-01", time: "20:00" }, next: { day: "2026-05-02", time: "08:00" } });
  });

  it("moves on once given, and offers the next one only when it's close", () => {
    const given = [{ day: "2026-05-01", time: "08:00" }];
    const s = state(twice, at("2026-05-01", "08:05"), given);
    expect(s).toMatchObject({ due: null, next: { day: "2026-05-01", time: "20:00" }, nextIsClose: false });
    expect(doseToMark(s)).toBeNull();
    expect(doseToMark(state(twice, at("2026-05-01", "17:30"), given))).toEqual({ day: "2026-05-01", time: "20:00" });
    const monthly = { unit: "month" as const, startsOn: "2026-05-01" };
    const may = [{ day: "2026-05-01", time: "08:00" }];
    expect(doseToMark(state(monthly, at("2026-05-28", "08:00"), may))).toBeNull();
    expect(doseToMark(state(monthly, at("2026-05-30", "08:00"), may))).toEqual({ day: "2026-06-01", time: "08:00" });
  });

  it("a dose given early isn't due when its time comes", () => {
    expect(state(twice, at("2026-05-01", "20:30"), [{ day: "2026-05-01", time: "20:00" }]).due).toBeNull();
  });

  it("doesn't count doses from before it was saved", () => {
    const from = at("2026-05-01", "15:00");
    expect(state({ startsOn: "2026-05-01" }, at("2026-05-01", "15:01"), [], from)).toMatchObject({ due: null, next: { day: "2026-05-02", time: "08:00" }, finished: false });
  });

  it("a dose already given that day still counts after the time is changed", () => {
    const given = [{ day: "2026-05-01", time: "08:00" }];
    const from = at("2026-05-01", "08:30");
    expect(state({ times: ["09:00"] }, at("2026-05-01", "09:05"), given, from).due).toBeNull();
    // Twice a day, morning moved: the evening one is still due.
    expect(state({ times: ["09:00", "20:00"] }, at("2026-05-01", "20:05"), given, from).due).toEqual({ day: "2026-05-01", time: "20:00" });
  });

  it("before the first day nothing is due", () => {
    expect(state({ startsOn: "2026-06-10" }, at("2026-05-01", "08:00"))).toMatchObject({ due: null, next: { day: "2026-06-10", time: "08:00" }, finished: false });
  });
});

describe("reminders", () => {
  it("reminds at the time and for 3 hours, not before, not once given", () => {
    const r = (time: string, given: DoseSlot[] = []) => doseToRemind(base, given, long, at("2026-05-01", time));
    expect(r("07:59")).toBeNull();
    expect(r("08:00")).toEqual({ day: "2026-05-01", time: "08:00" });
    expect(r("11:00")).toEqual({ day: "2026-05-01", time: "08:00" });
    expect(r("11:01")).toBeNull();
    expect(r("08:10", [{ day: "2026-05-01", time: "08:00" }])).toBeNull();
  });

  it("emails only when doses are a week or more apart", () => {
    expect(medicineEmails({ every: 1, unit: "day" })).toBe(false);
    expect(medicineEmails({ every: 6, unit: "day" })).toBe(false);
    expect(medicineEmails({ every: 7, unit: "day" })).toBe(true);
    expect(medicineEmails({ every: 1, unit: "month" })).toBe(true);
  });
});

describe("checks and words", () => {
  it("explains what's wrong with a schedule", () => {
    expect(scheduleProblem(base)).toBeNull();
    for (const bad of [{ unit: "hour" }, { every: 0 }, { every: 1.5 }, { every: 53 }, { times: [] }, { times: ["8:00"] }, { times: ["24:00"] }, { times: ["08:00", "08:00"] }, { times: ["01:00", "02:00", "03:00", "04:00", "05:00"] }, { startsOn: "2026-02-30" }, { endsOn: "2025-12-31" }, { timeZone: "Mars/Base" }]) {
      expect(scheduleProblem({ ...base, ...bad }), JSON.stringify(bad)).toBeTruthy();
    }
  });

  it("writes the schedule, the day and the reminder", () => {
    expect(scheduleLine({ every: 1, unit: "day", times: ["20:00", "08:00"] })).toBe("Every day at 8:00 AM and 8:00 PM");
    expect(scheduleLine({ every: 2, unit: "week", times: ["00:15"] })).toBe("Every 2 weeks at 12:15 AM");
    expect(doseWhen({ day: "2026-12-26", time: "12:00" }, "2026-12-25")).toBe("tomorrow at 12:00 PM");
    expect(doseWhen({ day: "2027-01-31", time: "08:00" }, "2026-12-25")).toBe("Jan 31, 2027 at 8:00 AM");
    const a = { petName: "Kaia", name: "Heartgard", dose: "1 chew", time: "08:00" };
    expect(medicineReminderCopy([a])).toEqual({ title: "Kaia's Heartgard is due", body: "1 chew, due at 8:00 AM." });
    expect(medicineReminderCopy([a, { ...a, petName: "Miso", name: "Apoquel", dose: null }])).toEqual({ title: "Medicine due for Kaia and Miso", body: "Heartgard and Apoquel." });
  });
});
