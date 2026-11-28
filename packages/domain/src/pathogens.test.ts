import { describe, expect, it } from "vitest";
import { pathogenInfo, pathogenInfoFor } from "./pathogens";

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

  it("returns null for targets not in the catalog", () => {
    expect(pathogenInfoFor("Something unknown", "dog")).toBeNull();
  });

  it("leaves the exact lookup used by uploads unchanged", () => {
    expect(pathogenInfo("Giardia spp.")).toBeNull();
  });
});
