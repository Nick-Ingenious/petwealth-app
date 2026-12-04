import { PANEL_LABEL, SPECIES_LABEL, type Panel, type Species } from "@petwealth/domain";

/** Company select value that reveals the "new company" field. */
export const NEW_ACCOUNT = "__new";

export const qtyField = (species: Species, panel: Panel) => `qty_${species}_${panel}`;

/** "Canine Fecal", as on the Dashboard's "Kits ordered by type". */
export const kitTypeLabel = (k: { species: Species; panel: Panel }) => `${SPECIES_LABEL[k.species].adjective} ${PANEL_LABEL[k.panel]}`;
