import { PANEL_NAME, type Product, type Species } from "./data";

export function productImage(p: Product, species: Species) {
  return p.id === "complete" ? "/home/explore-box.png" : `/kits/${species}-${p.id}.webp`;
}

export function productTitle(p: Product) {
  return p.id === "complete" ? "Complete Health Kit" : `${PANEL_NAME[p.id]} test`;
}

/** Oral: lead with what it finds, never the count (copy-and-claims.md). */
export function productStat(p: Product, species: Species) {
  if (p.id === "oral") return "Bacteria below the gumline";
  if (p.id === "complete") return `All 3 tests · ${p.counts[species]} pathogens`;
  return `${p.counts[species]} pathogens`;
}
