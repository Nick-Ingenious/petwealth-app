import { describe, expect, it } from "vitest";
import { v2NextSteps } from "./app-v2";
import { addDays, brushStreak, isPlanDay, logReminderCopy, planDay, planItems, planMonth, relativeDay, type PlanResult } from "./plan";

describe("plan days", () => {
  it("uses the lab's calendar day, not UTC", () => {
    // 03:00 UTC on Dec 15 is still Dec 14 in New York.
    expect(planDay(new Date("2026-12-15T03:00:00Z"))).toBe("2026-12-14");
    expect(planDay(new Date("2026-12-15T06:00:00Z"))).toBe("2026-12-15");
  });

  it("adds days across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("checks day strings", () => {
    expect(isPlanDay("2026-12-14")).toBe(true);
    expect(isPlanDay("2026-02-30")).toBe(false);
    expect(isPlanDay("12/14/2026")).toBe(false);
    expect(isPlanDay(20261214)).toBe(false);
  });

  it("words days for people", () => {
    expect(planMonth("2026-12-14")).toBe("December 2026");
    expect(relativeDay("2026-12-14", "2026-12-14")).toBe("Today");
    expect(relativeDay("2026-12-13", "2026-12-14")).toBe("Yesterday");
    expect(relativeDay("2026-12-09", "2026-12-14")).toBe("Dec 9");
  });
});

describe("brushStreak", () => {
  const today = "2026-12-14";

  it("counts days in a row up to today", () => {
    expect(brushStreak(["2026-12-12", "2026-12-13", "2026-12-14"], today)).toEqual({ current: 3, brushedToday: true, best: 3 });
  });

  it("keeps yesterday's streak alive until today is over", () => {
    expect(brushStreak(["2026-12-12", "2026-12-13"], today)).toEqual({ current: 2, brushedToday: false, best: 2 });
  });

  it("drops to zero after a missed day, and remembers the best run", () => {
    expect(brushStreak(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-12"], today)).toEqual({ current: 0, brushedToday: false, best: 3 });
  });

  it("handles nothing logged", () => {
    expect(brushStreak([], today)).toEqual({ current: 0, brushedToday: false, best: 0 });
  });
});

describe("planItems", () => {
  const r = (kitCode: string, panel: PlanResult["panel"], detected: number, date: string, status: PlanResult["status"] = "ready"): PlanResult => ({ kitCode, panel, detected, date, status });

  it("builds the checklist from the panel with findings", () => {
    const items = planItems("Kaia", [r("PW-1", "oral", 2, "2026-12-06")], v2NextSteps);
    expect(items.map((i) => i.title)).toEqual(["Read Kaia's results", "Share these results with your vet", "Start a brushing routine", "Recheck in 6 months"]);
    expect(items[0]!.key).toBe("PW-1:read");
    expect(items[2]!.key).toBe("PW-1:start-a-brushing-routine");
  });

  it("shows a step shared by two panels once", () => {
    const items = planItems("Kaia", [r("PW-1", "oral", 2, "2026-12-06"), r("PW-2", "fecal", 1, "2026-12-06")], v2NextSteps);
    expect(items.filter((i) => i.title === "Share these results with your vet")).toHaveLength(1);
    expect(items.some((i) => i.title === "Keep things clean at home")).toBe(true);
  });

  it("has nothing to do when the newest result on each panel is clear", () => {
    expect(planItems("Kaia", [r("PW-2", "oral", 0, "2026-12-10"), r("PW-1", "oral", 2, "2026-06-01")], v2NextSteps)).toEqual([]);
    expect(planItems("Kaia", [r("PW-3", "oral", 0, "2026-12-10", "processing")], v2NextSteps)).toEqual([]);
  });

  it("prefers the approved AI summary's next steps", () => {
    const items = planItems("Kaia", [r("PW-1", "oral", 2, "2026-12-06")], v2NextSteps, new Map([["PW-1", ["Book a dental check", "  "]]]));
    expect(items.map((i) => [i.key, i.title])).toEqual([
      ["PW-1:read", "Read Kaia's results"],
      ["PW-1:ai:book-a-dental-check", "Book a dental check"],
    ]);
  });
});

describe("logReminderCopy", () => {
  it("asks what's new, by name", () => {
    expect(logReminderCopy(["Kaia"])).toEqual({ title: "Anything new with Kaia?", body: "Log poop, gums, coughing or brushing in a few taps." });
    expect(logReminderCopy(["Kaia", "Miso"]).title).toBe("Anything new with Kaia or Miso?");
    expect(logReminderCopy(["Kaia", "Miso", "Pip"]).title).toBe("Anything new with your pets?");
  });

  it("never uses dashes or streak pressure", () => {
    for (const c of [logReminderCopy(["A"]), logReminderCopy(["A", "B"]), logReminderCopy(["A", "B", "C"])]) {
      expect(`${c.title} ${c.body}`).not.toMatch(/[–—]|streak/i);
    }
  });
});
