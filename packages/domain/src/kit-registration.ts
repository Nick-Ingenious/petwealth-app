import type { Species } from "./catalog";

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
  const newPetId = list(params.pet).at(-1) ?? null;
  return {
    rows: rows.slice(0, MAX_ROWS),
    newPetId: newPetId && UUID.test(newPetId) ? newPetId : null,
    newPetFor: list(params.for).at(-1) || null,
  };
}

/**
 * Which pet a kit row links to once its code checks out. Only ever about this one row:
 * keep its own pet if it fits, take the pet just added if it was added for this kit,
 * else auto-pick when the customer has exactly one pet of the kit's species.
 */
export function petForCheckedKit(opts: {
  code: string;
  species: Species;
  currentPetId: string;
  pets: { id: string; species: Species }[];
  newPetId: string | null;
  newPetFor: string | null;
}): string {
  const matching = opts.pets.filter((p) => p.species === opts.species);
  if (matching.some((p) => p.id === opts.currentPetId)) return opts.currentPetId;
  if (opts.newPetId && opts.newPetFor === opts.code && matching.some((p) => p.id === opts.newPetId)) return opts.newPetId;
  return matching.length === 1 ? matching[0]!.id : "";
}
