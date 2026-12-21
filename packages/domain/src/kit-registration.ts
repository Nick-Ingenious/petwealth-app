import type { Panel, Species } from "./catalog";

/**
 * Register a Kit with several kits, and the Add Pet round trip.
 *
 * Add Pet is a separate page, so Register is rebuilt from its URL on the way back. Each row's pet
 * has to travel in that URL (`?kits=CODE:petId,CODE`), and the new pet belongs only to the kit
 * whose "Add pet" was pressed (`?for=CODE`). Before 2026-12-16 only the codes travelled and the
 * new pet was given to every kit of its species, so each pet added for a new kit moved the kits
 * above it onto that pet.
 */

/** One kit row on Register a Kit, as far as the pet link goes. */
export interface RegisterDraftRow {
  code: string;
  petId: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ROWS = 10;

/** Where Add Pet sends the customer back to: every row with its pet, and which row the new pet is for. */
export function registerReturnPath(rows: RegisterDraftRow[], forCode: string | null): string {
  const kits = rows
    .filter((r) => r.code)
    .map((r) => (r.petId ? `${r.code}:${r.petId}` : r.code))
    .join(",");
  const qs = [kits && `kits=${encodeURIComponent(kits)}`, forCode && `for=${encodeURIComponent(forCode)}`].filter(Boolean).join("&");
  return `/register${qs ? `?${qs}` : ""}`;
}

type Param = string | string[] | undefined;
const list = (v: Param) => (Array.isArray(v) ? v : v ? [v] : []).flatMap((x) => x.split(","));

/** Rows from `?kits=CODE:petId,CODE`, `?kit=` and `?code=` (QR links), plus the pet just added and the kit it is for. */
export function parseRegisterParams(params: { kits?: Param; kit?: Param; code?: Param; pet?: Param; for?: Param }): {
  rows: RegisterDraftRow[];
  newPetId: string | null;
  newPetFor: string | null;
} {
  const rows: RegisterDraftRow[] = [];
  for (const raw of [...list(params.kits), ...list(params.kit), ...list(params.code)]) {
    const [code = "", petId = ""] = raw.trim().split(":");
    if (!code || rows.some((r) => r.code === code)) continue;
    rows.push({ code, petId: UUID.test(petId) ? petId : "" });
  }
  const rawPetId = list(params.pet).at(-1) ?? null;
  const newPetId = rawPetId && UUID.test(rawPetId) ? rawPetId : null;
  const newPetFor = list(params.for).at(-1) || null;
  // The pet just added replaces whatever its kit had. Clearing it here, once, means a pet the
  // customer picks afterwards still sticks when the code is checked again.
  const target = newPetId && newPetFor ? rows.find((r) => r.code === newPetFor) : undefined;
  if (target) target.petId = "";
  return { rows: rows.slice(0, MAX_ROWS), newPetId, newPetFor };
}

/**
 * Which pet a kit row links to once its code checks out. Only ever about this one row:
 * keep its own pet if it fits, take the pet just added if it was added for this kit, else
 * auto-pick the only pet of the kit's species, but only when this is the only kit. With several
 * kits the customer says who each one is for: a breeder with one cat on file was getting every
 * kit linked to that cat (Support, 2026-12-21).
 */
export function petForCheckedKit(opts: {
  code: string;
  species: Species;
  currentPetId: string;
  pets: { id: string; species: Species }[];
  newPetId: string | null;
  newPetFor: string | null;
  /** Kits on the form, this one included. */
  kitCount: number;
}): { petId: string; autoPicked: boolean } {
  const picked = (petId: string) => ({ petId, autoPicked: false });
  const matching = opts.pets.filter((p) => p.species === opts.species);
  if (matching.some((p) => p.id === opts.currentPetId)) return picked(opts.currentPetId);
  if (opts.newPetId && opts.newPetFor === opts.code) return picked(matching.some((p) => p.id === opts.newPetId) ? opts.newPetId : "");
  if (opts.kitCount === 1 && matching.length === 1) return { petId: matching[0]!.id, autoPicked: true };
  return picked("");
}

/** Adding another kit: a pet we picked for the first one is no longer a safe guess, so the customer picks. */
export function clearAutoPicked<R extends { petId: string; autoPicked: boolean }>(rows: R[]): R[] {
  return rows.map((r) => (r.autoPicked ? { ...r, petId: "", autoPicked: false } : r));
}

/** Pets with two or more kits for the same test: allowed, but worth a second look before registering. */
export function repeatedPets(rows: { petId: string; panel?: Panel }[]): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const r of rows) {
    if (!r.petId || !r.panel) continue;
    const key = `${r.petId}:${r.panel}`;
    if (seen.has(key)) repeated.add(r.petId);
    seen.add(key);
  }
  return [...repeated];
}
