import { describe, expect, it } from "vitest";
import { dashboardPeriod, dashboardRangeSchema, todayWindow } from "./services/dashboard";
import { binTurnarounds, median, recentMonths, resolvePeriod, weekBuckets, weekIndex } from "./services/report-periods";

const at = (iso: string) => new Date(iso);

describe("report periods", () => {
  const now = at("2026-11-28T08:00:00Z");

  it("defaults to this month so far, compared with the same days last month", () => {
    const p = resolvePeriod(undefined, now);
    expect(p).toMatchObject({ month: "2026-11", monthLabel: "November 2026", isPartial: true, label: "Nov 1-28, 2026", prevLabel: "Oct 1-28", prevMonthLabel: "October" });
    // Months start at midnight Eastern (EDT on Nov 1).
    expect(p.from.toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(p.to).toEqual(now);
    expect(p.prevTo.toISOString()).toBe("2026-10-28T08:00:00.000Z");
  });

  it("uses the whole month, and the whole month before, once it is over", () => {
    const p = resolvePeriod("2026-10", now);
    expect(p).toMatchObject({ isPartial: false, label: "Oct 1-31, 2026", prevLabel: "Sep 1-30" });
    expect(p.to.toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(p.prevTo.toISOString()).toBe("2026-10-01T04:00:00.000Z");
  });

  it("compares a finished 30-day month with all 31 days of the month before", () => {
    const p = resolvePeriod("2026-11", at("2026-12-05T15:00:00Z"));
    expect(p.prevLabel).toBe("Oct 1-31");
  });

  it("never compares past the end of a shorter month", () => {
    const p = resolvePeriod("2026-03", now);
    expect(p.prevLabel).toBe("Feb 1-28");
    expect(p.prevTo.toISOString()).toBe("2026-03-01T05:00:00.000Z"); // EST
  });

  it("falls back to this month for future or malformed months", () => {
    expect(resolvePeriod("2027-01", now).month).toBe("2026-11");
    expect(resolvePeriod("2026-13", now).month).toBe("2026-11");
    expect(resolvePeriod("nope", now).month).toBe("2026-11");
  });

  it("splits a month into weeks from the 1st, with a short last week", () => {
    const p = resolvePeriod("2026-11", at("2026-12-05T00:00:00Z"));
    expect(weekBuckets(p.from, p.to).map((w) => w.label)).toEqual(["Nov 1-7", "Nov 8-14", "Nov 15-21", "Nov 22-28", "Nov 29-30"]);
    // Nov 8 starts at 05:00Z (EST, after the clocks went back on Nov 1).
    expect(weekIndex(at("2026-11-08T05:00:00Z"), p.from)).toBe(1);
    expect(weekIndex(at("2026-11-08T04:59:59Z"), p.from)).toBe(0);
    expect(p.to.toISOString()).toBe("2026-12-01T05:00:00.000Z");
  });

  it("counts the evening of the last day in that month, not the next (Eastern, not UTC)", () => {
    // Nov 30, 9 PM Eastern is already Dec 1 in UTC.
    const p = resolvePeriod(undefined, at("2026-12-01T02:00:00Z"));
    expect(p).toMatchObject({ month: "2026-11", label: "Nov 1-30, 2026", isPartial: true });
    expect(resolvePeriod(undefined, at("2026-12-01T05:00:00Z")).month).toBe("2026-12");
  });

  it("lists the last twelve months, newest first", () => {
    const months = recentMonths(now);
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ value: "2026-11", label: "November 2026" });
    expect(months[11]).toEqual({ value: "2025-12", label: "December 2025" });
  });
});

describe("report maths", () => {
  it("takes the median of odd and even lists", () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it("bins turnaround hours with 48 hours inside the promise", () => {
    const bins = binTurnarounds([2, 12, 12.5, 30, 48, 48.1, 100]);
    expect(bins.map((b) => b.n)).toEqual([2, 1, 1, 1, 1, 1]);
    expect(bins.filter((b) => b.onTime).reduce((s, b) => s + b.n, 0)).toBe(5);
  });
});

describe("dashboard ranges", () => {
  // Dec 5, 10 AM Eastern
  const now = at("2026-12-05T15:00:00Z");

  it("this month runs from the 1st (Eastern) to now, compared with the same days last month", () => {
    const p = dashboardPeriod("this_month", now);
    expect(p).toMatchObject({ label: "This month", dates: "Dec 1-5, 2026", compareLabel: "Nov 1-5", bucket: "day" });
    expect(p.from.toISOString()).toBe("2026-12-01T05:00:00.000Z");
    expect(p.to).toEqual(now);
  });

  it("last month is the whole month, compared with the whole month before", () => {
    const p = dashboardPeriod("last_month", now);
    expect(p).toMatchObject({ label: "Last month", dates: "Nov 1-30, 2026", compareLabel: "Oct 1-31" });
    expect(p.from.toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(p.to.toISOString()).toBe("2026-12-01T05:00:00.000Z");
    expect(p.prevTo.toISOString()).toBe("2026-11-01T04:00:00.000Z");
  });

  it("keeps the rolling windows", () => {
    const p = dashboardPeriod("30", now);
    expect(p).toMatchObject({ label: "Last 30 days", compareLabel: "previous 30 days", bucket: "week" });
    expect(p.to).toEqual(now);
    expect(p.prevTo).toEqual(p.from);
  });

  it("yesterday is the whole Eastern day, compared with the day before, by hour", () => {
    const p = dashboardPeriod("yesterday", now);
    expect(p).toMatchObject({ range: "yesterday", label: "Yesterday", dates: "Dec 4", compareLabel: "Dec 3", bucket: "hour" });
    expect(p.from).toEqual(at("2026-12-04T05:00:00Z"));
    expect(p.to).toEqual(at("2026-12-05T05:00:00Z"));
    expect(p.prevFrom).toEqual(at("2026-12-03T05:00:00Z"));
    expect(p.prevTo).toEqual(p.from);
    // 8pm Eastern on Dec 4 is already Dec 5 in UTC; yesterday is still Dec 3.
    expect(dashboardPeriod("yesterday", at("2026-12-05T01:00:00Z")).dates).toBe("Dec 3");
  });

  it("custom dates include both ends and compare with the same number of days before", () => {
    const p = dashboardPeriod("custom", now, { from: "2026-11-28", to: "2026-12-04" });
    expect(p).toMatchObject({ range: "custom", label: "Nov 28 to Dec 4", compareLabel: "Nov 21-27", bucket: "day" });
    expect(p.from).toEqual(at("2026-11-28T05:00:00Z"));
    expect(p.to).toEqual(at("2026-12-05T05:00:00Z"));
    expect(p.prevFrom).toEqual(at("2026-11-21T05:00:00Z"));
    expect(p.prevTo).toEqual(p.from);
    // Either order.
    expect(dashboardPeriod("custom", now, { from: "2026-12-04", to: "2026-11-28" })).toEqual(p);
  });

  it("custom dates that reach today stop at now, and so does the comparison", () => {
    const p = dashboardPeriod("custom", now, { from: "2026-12-04", to: "2026-12-31" });
    expect(p).toMatchObject({ label: "Dec 4-5", compareLabel: "Dec 2-3" });
    expect(p.to).toEqual(now);
    expect(p.prevTo).toEqual(at("2026-12-03T15:00:00Z"));
  });

  it("custom dates handle daylight saving, other years and longer spans", () => {
    // Nov 1, 2026 is 25 hours long.
    const dst = dashboardPeriod("custom", now, { from: "2026-11-01", to: "2026-11-01" });
    expect(dst).toMatchObject({ label: "Nov 1", bucket: "hour", from: at("2026-11-01T04:00:00Z"), to: at("2026-11-02T05:00:00Z") });
    expect(dashboardPeriod("custom", now, { from: "2025-12-30", to: "2026-01-02" }).label).toBe("Dec 30, 2025 to Jan 2, 2026");
    expect(dashboardPeriod("custom", now, { from: "2026-09-10", to: "2026-11-10" }).bucket).toBe("week");
    expect(dashboardPeriod("custom", now, { from: "2026-01-01", to: "2026-11-10" }).bucket).toBe("month");
  });

  it("falls back to this month when custom dates are missing or in the future", () => {
    expect(dashboardPeriod("custom", now).range).toBe("this_month");
    expect(dashboardPeriod("custom", now, { from: "2026-12-01" }).range).toBe("this_month");
    expect(dashboardPeriod("custom", now, { from: "2026-12-10", to: "2026-12-12" }).range).toBe("this_month");
    // Malformed dates never reach the query.
    expect(dashboardRangeSchema.parse({ range: "custom", from: "nope", to: "2026-02-31" })).toEqual({ range: "custom" });
  });
});

describe("todayWindow", () => {
  it("is today so far in Eastern time, against yesterday up to the same time", () => {
    // 10:30am Eastern (EST, UTC-5) on Dec 2.
    expect(todayWindow(at("2026-12-02T15:30:00Z"))).toEqual({
      from: at("2026-12-02T05:00:00Z"),
      to: at("2026-12-02T15:30:00Z"),
      prevFrom: at("2026-12-01T05:00:00Z"),
      prevTo: at("2026-12-01T15:30:00Z"),
    });
  });

  it("uses the Eastern date, not UTC, just after midnight UTC", () => {
    // 8pm Eastern on Dec 1 is already Dec 2 in UTC.
    expect(todayWindow(at("2026-12-02T01:00:00Z"))).toMatchObject({ from: at("2026-12-01T05:00:00Z"), prevFrom: at("2026-11-30T05:00:00Z") });
  });

  it("handles the first of the month and daylight saving changes", () => {
    // Nov 2, 2026, 9am EST; Nov 1 started in EDT (UTC-4) and was 25 hours long.
    expect(todayWindow(at("2026-11-02T14:00:00Z"))).toEqual({
      from: at("2026-11-02T05:00:00Z"),
      to: at("2026-11-02T14:00:00Z"),
      prevFrom: at("2026-11-01T04:00:00Z"),
      prevTo: at("2026-11-01T13:00:00Z"),
    });
    // Jan 1 compares with Dec 31.
    expect(todayWindow(at("2027-01-01T12:00:00Z")).prevFrom).toEqual(at("2026-12-31T05:00:00Z"));
  });
});
