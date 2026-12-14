import type { Species, TestType } from "@petwealth/domain";

export { PANEL_WORD, aKit, longDate, monthYear, productBlurb, productName, productStat } from "@petwealth/domain";

export function productImage(species: Species, t: TestType): string {
  return t === "complete" ? "/home/explore-box.png" : `/kits/${species}-${t}.webp`;
}
