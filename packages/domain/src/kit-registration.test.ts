import { describe, expect, it } from "vitest";
import { clearAutoPicked, parseRegisterParams, petForCheckedKit, registerReturnPath, repeatedPets, type RegisterDraftRow } from "./kit-registration";
import type { Species } from "./catalog";

const KITTEN_A = "11111111-1111-4111-8111-111111111111";
const KITTEN_B = "22222222-2222-4222-8222-222222222222";
const KITTEN_C = "33333333-3333-4333-8333-333333333333";
const DOG = "44444444-4444-4444-8444-444444444444";

/** What Register a Kit does: go to Add Pet for one row, come back with ?pet=<new id>, re-check every code. */
function addPetAndComeBack(rows: RegisterDraftRow[], forCode: string, newPet: { id: string; species: Species }, pets: { id: string; species: Species }[]) {
  const path = registerReturnPath(rows, forCode);
  const back = `${path}${path.includes("?") ? "&" : "?"}pet=${encodeURIComponent(newPet.id)}`; // what Add Pet appends
  const params: Record<string, string[]> = {};
  for (const pair of back.split("?")[1]!.split("&")) {
    const [k, v = ""] = pair.split("=");
    (params[k!] ??= []).push(decodeURIComponent(v));
  }
  const parsed = parseRegisterParams(params);
  const all = [...pets, newPet];
  return parsed.rows.map((r) => ({
    code: r.code,
    petId: petForCheckedKit({ code: r.code, species: "cat", currentPetId: r.petId, pets: all, newPetId: parsed.newPetId, newPetFor: parsed.newPetFor, kitCount: parsed.rows.length }).petId,
  }));
}

describe("registering several kits with Add Pet in between", () => {
  it("keeps each kit on the pet it was linked to (breeder report, 2026-12-16)", () => {
    // Kit 1 → Kitten A (added from this screen)
    let rows = addPetAndComeBack([{ code: "FFEC-002-001", petId: "" }], "FFEC-002-001", { id: KITTEN_A, species: "cat" }, []);
    expect(rows).toEqual([{ code: "FFEC-002-001", petId: KITTEN_A }]);

    // Kit 2 → Kitten B: Kit 1 must stay on Kitten A
    rows = addPetAndComeBack([...rows, { code: "FFEC-002-002", petId: "" }], "FFEC-002-002", { id: KITTEN_B, species: "cat" }, [{ id: KITTEN_A, species: "cat" }]);
    expect(rows).toEqual([
      { code: "FFEC-002-001", petId: KITTEN_A },
      { code: "FFEC-002-002", petId: KITTEN_B },
    ]);

    // Kit 3 → Kitten C: neither kit above changes
    rows = addPetAndComeBack([...rows, { code: "FFEC-002-003", petId: "" }], "FFEC-002-003", { id: KITTEN_C, species: "cat" }, [
      { id: KITTEN_A, species: "cat" },
      { id: KITTEN_B, species: "cat" },
    ]);
    expect(rows).toEqual([
      { code: "FFEC-002-001", petId: KITTEN_A },
      { code: "FFEC-002-002", petId: KITTEN_B },
      { code: "FFEC-002-003", petId: KITTEN_C },
    ]);
  });

  it("gives the new pet only to the kit it was added for, even when other kits have no pet yet", () => {
    const rows = addPetAndComeBack(
      [
        { code: "FFEC-002-001", petId: "" },
        { code: "FFEC-002-002", petId: "" },
      ],
      "FFEC-002-002",
      { id: KITTEN_C, species: "cat" },
      [
        { id: KITTEN_A, species: "cat" },
        { id: KITTEN_B, species: "cat" },
      ],
    );
    expect(rows).toEqual([
      { code: "FFEC-002-001", petId: "" },
      { code: "FFEC-002-002", petId: KITTEN_C },
    ]);
  });

  it("keeps a pet the customer changed by hand", () => {
    const rows = addPetAndComeBack(
      [
        { code: "FFEC-002-001", petId: KITTEN_B },
        { code: "FFEC-002-002", petId: "" },
      ],
      "FFEC-002-002",
      { id: KITTEN_C, species: "cat" },
      [
        { id: KITTEN_A, species: "cat" },
        { id: KITTEN_B, species: "cat" },
      ],
    );
    expect(rows[0]).toEqual({ code: "FFEC-002-001", petId: KITTEN_B });
  });
});

describe("parseRegisterParams", () => {
  it("reads QR deep links with codes only", () => {
    expect(parseRegisterParams({ kit: "FFEC-002-001" }).rows).toEqual([{ code: "FFEC-002-001", petId: "" }]);
    expect(parseRegisterParams({ kits: "FFEC-002-001,FFEC-002-002" }).rows).toHaveLength(2);
  });

  it("drops a pet id that is not a uuid", () => {
    expect(parseRegisterParams({ kits: "FFEC-002-001:nope" }).rows).toEqual([{ code: "FFEC-002-001", petId: "" }]);
  });

  it("does not give a new pet to any kit when the link doesn't say which one (old links)", () => {
    const p = parseRegisterParams({ kits: "FFEC-002-001,FFEC-002-002", pet: KITTEN_A });
    expect(p.newPetFor).toBeNull();
    const pets = [
      { id: KITTEN_A, species: "cat" as const },
      { id: KITTEN_B, species: "cat" as const },
    ];
    expect(petForCheckedKit({ code: "FFEC-002-001", species: "cat", currentPetId: "", pets, newPetId: p.newPetId, newPetFor: p.newPetFor, kitCount: 2 }).petId).toBe("");
  });
});

describe("petForCheckedKit", () => {
  const pets = [
    { id: KITTEN_A, species: "cat" as const },
    { id: DOG, species: "dog" as const },
  ];
  const base = { code: "FFEC-002-001", species: "cat" as const, currentPetId: "", pets, newPetId: null, newPetFor: null, kitCount: 1 };
  it("auto-picks the only pet of the kit's species when there is one kit", () => {
    expect(petForCheckedKit(base)).toEqual({ petId: KITTEN_A, autoPicked: true });
  });
  it("leaves the pet for the customer to choose when there are several kits (Support, 2026-12-21)", () => {
    expect(petForCheckedKit({ ...base, kitCount: 2 })).toEqual({ petId: "", autoPicked: false });
  });
  it("never falls back to the old pet while the pet just added is still loading", () => {
    expect(petForCheckedKit({ ...base, newPetId: KITTEN_B, newPetFor: base.code }).petId).toBe("");
  });
  it("drops a pet of the wrong species", () => {
    expect(petForCheckedKit({ code: "FFEC-002-001", species: "cat", currentPetId: DOG, pets, newPetId: null, newPetFor: null, kitCount: 1 }).petId).toBe(KITTEN_A);
  });
});

describe("a breeder with a big litter", () => {
  it("keeps 9 kits on 9 different cats out of 40 when a new cat is added for the 10th kit", () => {
    const cats = Array.from({ length: 40 }, (_, i) => ({ id: `${String(i).padStart(8, "0")}-0000-4000-8000-000000000000`, species: "cat" as const }));
    const rows = Array.from({ length: 9 }, (_, i) => ({ code: `FFEC-002-${String(100 + i)}`, petId: cats[i * 4]!.id }));
    const kitten = { id: "99999999-9999-4999-8999-999999999999", species: "cat" as const };
    const after = addPetAndComeBack([...rows, { code: "FFEC-002-200", petId: "" }], "FFEC-002-200", kitten, cats);
    expect(after).toEqual([...rows, { code: "FFEC-002-200", petId: kitten.id }]);
    // Ten kits with pets still fit comfortably in the return URL.
    expect(registerReturnPath(after, null).length).toBeLessThan(600);
  });
});

describe("adding a pet for a kit that already had one picked", () => {
  const cats = [{ id: KITTEN_A, species: "cat" as const }];
  it("gives the kit the new pet, not the one picked before", () => {
    const rows = addPetAndComeBack([{ code: "FRES-002-001", petId: KITTEN_A }], "FRES-002-001", { id: KITTEN_B, species: "cat" }, cats);
    expect(rows).toEqual([{ code: "FRES-002-001", petId: KITTEN_B }]);
  });
  it("still keeps a pet picked by hand afterwards", () => {
    const pets = [...cats, { id: KITTEN_B, species: "cat" as const }];
    expect(petForCheckedKit({ code: "FRES-002-001", species: "cat", currentPetId: KITTEN_A, pets, newPetId: KITTEN_B, newPetFor: "FRES-002-001", kitCount: 1 }).petId).toBe(KITTEN_A);
  });
});

describe("a second kit on the form", () => {
  it("clears a pet we picked, and keeps one the customer picked", () => {
    expect(clearAutoPicked([{ petId: KITTEN_A, autoPicked: true }, { petId: KITTEN_B, autoPicked: false }])).toEqual([
      { petId: "", autoPicked: false },
      { petId: KITTEN_B, autoPicked: false },
    ]);
  });
  it("flags one pet with two kits for the same test, not two different tests", () => {
    expect(repeatedPets([{ petId: KITTEN_A, panel: "respiratory" }, { petId: KITTEN_A, panel: "respiratory" }])).toEqual([KITTEN_A]);
    expect(repeatedPets([{ petId: KITTEN_A, panel: "respiratory" }, { petId: KITTEN_A, panel: "fecal" }])).toEqual([]);
  });
});
