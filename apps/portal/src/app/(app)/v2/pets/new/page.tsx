import { kitByCode } from "@/components/v2/data";
import { PetForm } from "@/components/v2/pet-form";
import { Back, Display, Eyebrow, MockNote, Shell } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Add a pet (v2 mockup)" };

/** Add a pet. Opened from a registered kit (?kit=) the species is set by the kit and you go back to finish registering. */
export default async function V2AddPet({ searchParams }: { searchParams: Promise<{ kit?: string; species?: string }> }) {
  requireMockups();
  const sp = await searchParams;
  const kit = kitByCode(sp.kit);
  const back = kit ? `/register?kit=${kit.code}` : "";

  return (
    <Shell>
      <Back to={back} />
      <Eyebrow className="mt-6">{kit ? "Before you register" : "Your pets"}</Eyebrow>
      <Display className="mt-1 text-balance text-[44px] lg:text-[56px]">Add a pet</Display>
      <p className="mt-2 text-[15.5px] leading-6 text-[#4A5565]">So we can read results for their species, age and size.</p>
      <PetForm
        kit={kit}
        species={sp.species === "dog" || sp.species === "cat" ? sp.species : undefined}
        submit={kit ? "Add pet and keep registering" : "Add pet"}
        done={back}
      />
      <MockNote>
        Mockup: the form isn&apos;t saved, and Add pet goes back {kit ? "to registering" : "home"}. A picked photo previews but isn&apos;t uploaded. The live Add Pet
        form already saves all of these fields and draws the breed picture.
      </MockNote>
    </Shell>
  );
}
