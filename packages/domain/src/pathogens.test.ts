import { describe, expect, it } from "vitest";
import { pathogenInfo, pathogenInfoFor, readableTargetName } from "./pathogens";

describe("pathogenInfoFor", () => {
  it("uses the exact lab code when there is one", () => {
    expect(pathogenInfoFor("Giardia spp._FGI")).toBe(pathogenInfo("Giardia spp._FGI"));
  });

  it("matches old-app names without the panel suffix, preferring the kit's species", () => {
    expect(pathogenInfoFor("Giardia spp.", "dog")?.labCode).toBe("Giardia spp._CGI");
    expect(pathogenInfoFor("Giardia spp.", "cat")?.labCode).toBe("Giardia spp._FGI");
    expect(pathogenInfoFor("Mycoplasma felis", "cat")?.labCode).toBe("Mycoplasma felis_FRP");
  });

  it("matches upper-case codes with underscores", () => {
    expect(pathogenInfoFor("PORPHYROMONAS_GINGIVALIS", "dog")?.labCode).toBe("Porphyromonas gingivalis_VDP");
  });

  it("matches old-app wording with a trailing gene or bracketed strains", () => {
    expect(pathogenInfoFor("Clostridium perfringens (CPE) gene", "cat")?.labCode).toBe("Clostridium perfringens (CPE)_FGI");
    expect(pathogenInfoFor("Clostridium perfringens alpha toxin (CPA) gene", "cat")?.labCode).toBe("Clostridium perfringens alpha toxin (CPA)_FGI");
    expect(pathogenInfoFor("Influenza A (H1N1, H3N2, H3N8, H7N2)", "cat")?.labCode).toBe("Influenza A_FRP");
  });

  it("returns null for targets not in the catalog", () => {
    expect(pathogenInfoFor("Something unknown", "dog")).toBeNull();
  });

  it("leaves the exact lookup used by uploads unchanged", () => {
    expect(pathogenInfo("Giardia spp.")).toBeNull();
  });
});

describe("old app result codes", () => {
  // Every code found in imported results without a catalog name (2026-11-30).
  const dog = ["CANINE_ADENOVIRUS_2", "CANINE_HERPESVIRUS", "CANINE_PANINFLUENZA", "CANINE_RESP_CORONAVIRUS", "CECOV", "CPV_2", "CRYPTOSPORIDIUM_SPP", "C_DIFFICILE_AB", "C_PERFRINGENS_CPA", "C_PERFRINGENS_CPE", "GIARDIA_SPP", "H3N8_CANINE_INFLUENZA", "H5N1_CANINE_INFLUENZA", "SALMONELLA_SPP"];
  const cat = ["BORDETELLA_BRONCHISEPTICA_FELINE", "CAMPYLOBACTER_COLI_FELINE", "CAMPYLOBACTER_JEJUNI_FELINE", "CHLAMYDIA_FELIS", "CRYPTOSPORIDIUM_SPP_FELINE", "C_PERFRINGENS_CPA_FELINE", "C_PERFRINGENS_CPE_FELINE", "FELINE_CALICIVIRUS", "FELINE_CORONAVIRUS", "FELINE_HERPESVIRUS", "FELINE_PANLEUKOPENIA", "GIARDIA_SPP_FELINE", "INFLUENZA_A_FELINE", "SALMONELLA_SPP_FELINE", "TOXOPLASMA_GONDII_FELINE"];

  it("maps each to a named catalog entry for the right species", () => {
    for (const code of dog) expect(pathogenInfoFor(code, "dog")?.labCode, code).toMatch(/_C(GI|RP)$/);
    for (const code of cat) expect(pathogenInfoFor(code, "cat")?.labCode, code).toMatch(/_F(GI|RP)$/);
    expect(pathogenInfoFor("CANINE_ADENOVIRUS_2", "dog")?.name).toBe("Canine adenovirus type 2");
    expect(pathogenInfoFor("FELINE_HERPESVIRUS", "cat")?.name).toBe("Feline herpesvirus 1");
  });

  it("picks the distemper entry for the kit's panel", () => {
    expect(pathogenInfoFor("CANINE_DISTEMPER_VIRUS", "dog", "respiratory")?.labCode).toBe("Canine distemper_CRP");
    expect(pathogenInfoFor("CANINE_DISTEMPER_VIRUS", "dog", "fecal")?.labCode).toBe("Canine distemper virus (CDV)_CGI");
  });

  it("never shows a raw code", () => {
    expect(pathogenInfoFor("INFLUENZA_A_CANINE", "dog")).toBeNull();
    expect(readableTargetName("INFLUENZA_A_CANINE")).toBe("Influenza A");
    expect(readableTargetName("SOME_NEW_MARKER")).toBe("Some new marker");
    expect(readableTargetName("Giardia spp.")).toBe("Giardia spp.");
  });
});
