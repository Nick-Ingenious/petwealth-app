import { PANEL_NAME, type Product, type Species } from "./data";

export function productImage(p: Product, species: Species) {
  return p.id === "complete" ? "/home/explore-box.png" : `/kits/${species}-${p.id}.webp`;
}

export function productTitle(p: Product) {
  return p.id === "complete" ? "Complete Health Kit" : `${PANEL_NAME[p.id]} test`;
}

/** Targets screened by this kit for the species; the Complete Health Kit adds "All 3 tests". */
export function productStat(p: Product, species: Species) {
  if (p.id === "complete") return `All 3 tests · ${p.counts[species]} targets`;
  return `${p.counts[species]} targets`;
}
