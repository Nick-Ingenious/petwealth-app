import { describe, expect, it } from "vitest";
import { summarizeDetections, type DetectionRow } from "./services/detections";

const t = (labCode: string, call: "detected" | "not_detected" = "detected") => ({ labCode, name: labCode, call });

describe("summarizeDetections", () => {
  it("counts old-app and lab-file names for the same pathogen as one, once per test", () => {
    const rows: DetectionRow[] = [
      // Old-app wording, imported
      { species: "cat", panel: "fecal", targets: [t("Clostridium perfringens alpha toxin (CPA) gene"), t("Giardia spp.", "not_detected")] },
      // Lab-file code; both wells of one test count once
      { species: "cat", panel: "fecal", targets: [t("Clostridium perfringens (CPA)_FGI"), t("Clostridium perfringens (CPA)_FGI"), t("Giardia spp._FGI")] },
      { species: "cat", panel: "fecal", targets: [t("Giardia spp._FGI", "not_detected")] },
      { species: "dog", panel: "respiratory", targets: [] },
    ];
    expect(summarizeDetections(rows)).toEqual([
      {
        species: "cat",
        panel: "fecal",
        tests: 3,
        nothingDetected: 1,
        pathogens: [
          { name: "Clostridium perfringens (alpha toxin)", detected: 2, pct: 66.7 },
          { name: "Giardia", detected: 1, pct: 33.3 },
        ],
      },
      { species: "dog", panel: "respiratory", tests: 1, nothingDetected: 1, pathogens: [] },
    ]);
  });
});
