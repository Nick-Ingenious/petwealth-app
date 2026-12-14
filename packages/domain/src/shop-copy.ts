import { kitDisplayName, type Panel, type Species, type TestType } from "./catalog";

/**
 * Shop and membership copy for the v2 app (web and mobile). Counts from the design skill's copy-and-claims (Nov
 * 2026). The oral count is never used as a stat: it's described by what it finds instead.
 */
const TARGETS: Record<Exclude<TestType, "oral">, Record<Species, number>> = {
  fecal: { dog: 28, cat: 27 },
  respiratory: { dog: 11, cat: 6 },
  complete: { dog: 42, cat: 37 },
};

export function productName(species: Species, t: TestType): string {
  return t === "complete" ? `${species === "dog" ? "Dog" : "Cat"} Complete Health Kit` : kitDisplayName(species, t);
}

export function productStat(species: Species, t: TestType): string {
  if (t === "oral") return "The bacteria behind gum disease";
  return t === "complete" ? `All 3 tests · ${TARGETS.complete[species]} targets` : `Screens for ${TARGETS[t][species]} targets`;
}

export function productBlurb(species: Species, t: TestType): string {
  switch (t) {
    case "complete":
      return "Fecal, oral and respiratory testing in one box.";
    case "fecal":
      return species === "cat" ? "Parasites, bacteria and viruses, from one litter box scoop." : "Parasites, bacteria and viruses, from one stool sample.";
    case "oral":
      return "The bacteria living under the gumline, below where brushing reaches.";
    case "respiratory":
      return "The most common causes of coughs and sneezes, from a quick swab.";
  }
}

export const PANEL_WORD: Record<Panel, string> = { fecal: "fecal", oral: "oral", respiratory: "respiratory" };

/** "a fecal kit", "an oral kit". */
export const aKit = (p: Panel) => `${p === "oral" ? "an" : "a"} ${PANEL_WORD[p]} kit`;

/** "June 2027" in the lab's time zone. */
export function monthYear(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "America/New_York" }).format(new Date(iso));
}

/** "October 14, 2027" in the lab's time zone. */
export function longDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" }).format(new Date(iso));
}
