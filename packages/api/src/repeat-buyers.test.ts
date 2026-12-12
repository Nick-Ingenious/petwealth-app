import { describe, expect, it } from "vitest";
import { purchasesByCustomer, repeatBuyerStats, type BuyerOrder } from "./services/repeat-buyers";
import { resolvePeriod } from "./services/report-periods";

const order = (customerId: string, iso: string, totalCents = 10_000): BuyerOrder => ({ customerId, placedAt: new Date(iso), totalCents });

describe("repeat buyers", () => {
  it("folds an order placed within a day of the last into the same purchase", () => {
    const byCustomer = purchasesByCustomer([
      order("a", "2026-10-02T14:00:00Z", 5_000),
      order("a", "2026-10-01T15:00:00Z", 10_000),
      order("a", "2026-10-20T15:00:00Z"),
    ]);
    const list = byCustomer.get("a")!;
    expect(list).toHaveLength(2);
    expect(list[0]!.totalCents).toBe(15_000);
  });

  it("splits the month's buyers into first-time and returning", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    const p = resolvePeriod("2026-11", now);
    const stats = repeatBuyerStats(
      [
        order("back", "2026-09-10T15:00:00Z"),
        order("back", "2026-11-05T15:00:00Z", 20_000),
        order("new", "2026-11-12T15:00:00Z", 30_000),
        order("new", "2026-11-28T15:00:00Z", 10_000), // back in the same month: still a first-time buyer this month
        order("gone", "2026-08-01T15:00:00Z"),
        order("later", "2026-12-02T15:00:00Z"), // after the month on show
      ],
      p,
      now,
    );
    expect(stats.month).toMatchObject({ buyers: 2, returning: 1, returningPct: 50, revenueCents: 60_000, returningRevenueCents: 20_000, returningRevenuePct: 33 });
    // As of the end of November: back, new and gone have bought; back and new more than once.
    expect(stats.overall).toMatchObject({ customers: 3, repeaters: 2, repeatRatePct: 67, purchasesPerCustomer: 1.67 });
    expect(stats.overall.byCount.map((b) => b.n)).toEqual([1, 2, 0, 0]);
    // back took 56 days to come back, new took 16.
    expect(stats.overall.medianDaysToSecond).toBe(36);
  });

  it("only counts customers who have had the whole window in each cohort column", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    const p = resolvePeriod("2026-12", now);
    const stats = repeatBuyerStats(
      [
        // November cohort: a back after 17 days, b after 45, c not back.
        order("a", "2026-11-03T15:00:00Z"),
        order("a", "2026-11-20T15:00:00Z"),
        order("b", "2026-11-04T15:00:00Z"),
        order("b", "2026-12-19T15:00:00Z"),
        order("c", "2026-11-25T15:00:00Z"),
      ],
      p,
      now,
    );
    const nov = stats.cohorts.find((c) => c.month === "2026-11")!;
    expect(nov).toMatchObject({ label: "Nov 2026", customers: 3, again: 2, againPct: 67 });
    // a and b have had 30 days; c has had only 25, so it isn't counted yet.
    expect(nov.windows[0]).toMatchObject({ days: 30, eligible: 2, back: 1, pct: 50 });
    // Nobody from November has had 60 or 90 days yet.
    expect(nov.windows[1]).toMatchObject({ days: 60, eligible: 0, pct: null });
    expect(nov.windows[2]).toMatchObject({ days: 90, eligible: 0, pct: null });
    expect(stats.cohorts[0]!.month).toBe("2026-12");
    expect(stats.cohorts).toHaveLength(6);
  });
});
