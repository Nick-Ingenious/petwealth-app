import { describe, expect, it } from "vitest";
import { kitProgressLine, month6Line } from "./shop-copy";

describe("membership kit lines", () => {
  it("says where a kit is", () => {
    expect(kitProgressLine(null)).toBe("Ships this week");
    expect(kitProgressLine({ status: "preparing", at: null })).toBe("Ships this week");
    expect(kitProgressLine({ status: "sent", at: "2026-12-08T17:00:00Z" })).toBe("Sent Dec 8");
    expect(kitProgressLine({ status: "sent", at: null })).toBe("On its way");
    expect(kitProgressLine({ status: "done", at: "2026-12-09T17:00:00Z" })).toBe(
      "Done · results ready Dec 9",
    );
  });

  it("says when the month 6 kit ships until it's claimed", () => {
    const now = new Date("2026-12-14T12:00:00Z");
    expect(
      month6Line({ month6At: "2027-06-06T15:00:00Z", month6Changeable: true }, null, now),
    ).toBe("Ships in June 2027");
    expect(
      month6Line({ month6At: "2026-12-16T15:00:00Z", month6Changeable: true }, null, now),
    ).toBe("Ships this week");
    expect(
      month6Line({ month6At: "2026-12-10T15:00:00Z", month6Changeable: false }, null, now),
    ).toBe("Ships this week");
    expect(
      month6Line(
        { month6At: "2026-12-10T15:00:00Z", month6Changeable: false },
        { status: "sent", at: "2026-12-12T15:00:00Z" },
        now,
      ),
    ).toBe("Sent Dec 12");
  });
});
