import { describe, expect, it } from "vitest";
import { PET_DOCUMENT_MAX_BYTES, dataUrlBytes, petDocumentSchema, petRecordFileName } from "./pet-records";
import { currentShots, isShotTypeFor, logFilters, monthBefore, nextShotLine, nextShotProblem, shotKey, shotLabel, shotReminderCopy, shotReminderDue, shotReminderHint, shotTypesFor } from "./shots";

describe("shot types", () => {
  it("offers each species its own list, Other last", () => {
    expect(shotTypesFor("dog").map((t) => t.id)).toEqual(["rabies", "dhpp", "bordetella", "leptospirosis", "lyme", "canine_influenza", "other"]);
    expect(shotTypesFor("cat").map((t) => t.id)).toEqual(["rabies", "fvrcp", "felv", "other"]);
    expect(isShotTypeFor("fvrcp", "dog")).toBe(false);
    expect(isShotTypeFor("nope", "dog")).toBe(false);
  });

  it("names them, without saying shot twice", () => {
    expect(shotLabel("rabies", null)).toBe("Rabies shot");
    expect(shotLabel("other", "Cytopoint")).toBe("Cytopoint shot");
    expect(shotLabel("other", "Allergy injection")).toBe("Allergy injection");
    expect(shotLabel("other", null)).toBe("Shot");
    expect(shotKey("other", "  Allergy  Shot ")).toBe(shotKey("other", "allergy shot"));
  });
});

describe("next shot dates", () => {
  it("counts a calendar month back, to the month's last day when it's shorter", () => {
    expect(monthBefore("2027-01-24")).toBe("2026-12-24");
    expect(monthBefore("2027-03-31")).toBe("2027-02-28");
    expect(monthBefore("2028-03-30")).toBe("2028-02-29");
    expect(monthBefore("2026-12-31")).toBe("2026-11-30");
  });

  it("reminds from a month before through the due day, never after", () => {
    expect(shotReminderDue("2027-01-24", "2026-12-23")).toBe(false);
    expect(shotReminderDue("2027-01-24", "2026-12-24")).toBe(true);
    expect(shotReminderDue("2027-01-24", "2027-01-24")).toBe(true);
    expect(shotReminderDue("2027-01-24", "2027-01-25")).toBe(false);
  });

  it("only takes a real day after the shot", () => {
    expect(nextShotProblem("2026-12-24", "2027-12-24")).toBeNull();
    expect(nextShotProblem("2026-12-24", "2026-12-24")).toMatch(/after/);
    expect(nextShotProblem("2026-12-24", "2027-02-30")).toMatch(/Pick a date/);
    expect(nextShotProblem("2026-12-24", "2126-12-24")).toMatch(/10 years/);
  });

  it("says when the reminder comes", () => {
    expect(shotReminderHint("2027-12-24", "2026-12-24")).toBe("We'll remind you on Nov 24, 2027, a month before.");
    expect(shotReminderHint("2027-01-10", "2026-12-24")).toMatch(/within a day/);
    expect(shotReminderHint("2026-12-01", "2026-12-24")).toMatch(/won't send/);
    expect(nextShotLine("2026-12-01", "2026-12-24")).toBe("Next shot was due Dec 1, 2026");
    expect(nextShotLine("2027-12-01", "2026-12-24", true)).toBeNull();
  });
});

describe("currentShots", () => {
  const shot = (id: string, type: string, day: string, extra: { petId?: string; customName?: string; at?: number } = {}) => ({
    id,
    petId: extra.petId ?? "kaia",
    type,
    customName: extra.customName ?? null,
    day,
    createdAt: new Date(extra.at ?? 0),
  });
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id).sort();

  it("keeps the newest of each shot per pet", () => {
    expect(
      ids(
        currentShots([
          shot("old", "rabies", "2025-01-01", { at: 9 }), // typed in later, given earlier
          shot("new", "rabies", "2026-01-01", { at: 1 }),
          shot("dhpp", "dhpp", "2025-01-01"),
          shot("miso", "rabies", "2024-01-01", { petId: "miso" }),
        ]),
      ),
    ).toEqual(["dhpp", "miso", "new"]);
  });

  it("matches Other by name, and the same day by which was logged last", () => {
    expect(ids(currentShots([shot("a", "other", "2026-01-01", { customName: "Cytopoint", at: 1 }), shot("b", "other", "2026-01-01", { customName: "cytopoint ", at: 2 }), shot("c", "other", "2025-01-01", { customName: "Librela" })]))).toEqual(["b", "c"]);
  });
});

describe("shotReminderCopy", () => {
  it("covers one shot, several, and several pets", () => {
    const a = { petName: "Kaia", label: "Rabies shot", dueOn: "2027-01-24" };
    const b = { petName: "Kaia", label: "DHPP shot", dueOn: "2027-01-20" };
    expect(shotReminderCopy([a])).toEqual({ title: "Kaia's next Rabies shot", body: "It's due Jan 24, 2027. A good time to book it with your vet." });
    expect(shotReminderCopy([a, b])).toEqual({ title: "Shots coming up for Kaia", body: "2 are due, the first on Jan 20, 2027. A good time to book with your vet." });
    expect(shotReminderCopy([a, { ...b, petName: "Miso" }]).title).toBe("Shots coming up for Miso and Kaia");
  });
});

describe("logFilters", () => {
  it("lists only what's in the log, shots first and notes last", () => {
    const e = (kind: string, symptom: string | null, label: string) => ({ kind, symptom, label });
    expect(logFilters([e("note", null, "Note"), e("symptom", "vomiting", "Vomiting"), e("symptom", "shaking", "Shaking"), e("symptom", "shaking", "Shaking"), e("shot", null, "Rabies shot"), e("shot", null, "DHPP shot"), e("brush", null, "Brushed teeth")])).toEqual([
      { id: "shot", label: "Shots", count: 2 },
      { id: "brush", label: "Brushed teeth", count: 1 },
      { id: "shaking", label: "Shaking", count: 2 },
      { id: "vomiting", label: "Vomiting", count: 1 },
      { id: "note", label: "Notes", count: 1 },
    ]);
  });
});

describe("pet documents", () => {
  /** That many zero bytes as a data URL. */
  const url = (type: string, bytes: number) => {
    const padding = (3 - (bytes % 3)) % 3;
    return `data:${type};base64,${"A".repeat(Math.ceil(bytes / 3) * 4 - padding)}${"=".repeat(padding)}`;
  };

  it("takes PDFs and photos up to the limit", () => {
    expect(petDocumentSchema.safeParse(url("application/pdf", PET_DOCUMENT_MAX_BYTES)).success).toBe(true);
    expect(petDocumentSchema.safeParse(url("application/pdf", PET_DOCUMENT_MAX_BYTES + 1)).success).toBe(false);
    for (const type of ["image/jpeg", "image/png", "image/webp"]) expect(petDocumentSchema.safeParse(url(type, 10)).success).toBe(true);
    for (const type of ["image/svg+xml", "text/html", "application/zip"]) expect(petDocumentSchema.safeParse(url(type, 10)).success).toBe(false);
    for (const n of [1, 2, 3, 100]) expect(dataUrlBytes(url("image/png", n))).toBe(n);
  });

  it("makes a safe download name", () => {
    expect(petRecordFileName('Kaia\'s "AKC"\r\n papers/2026', "application/pdf")).toBe("Kaias-AKC-papers2026.pdf");
    expect(petRecordFileName("狂犬病", "image/jpeg")).toBe("record.jpg");
  });
});
