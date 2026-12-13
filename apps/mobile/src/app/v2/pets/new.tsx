import { router, useLocalSearchParams } from "expo-router";
import { T } from "@/components/ui";
import { kitByCode } from "@/components/v2/data";
import { PetForm } from "@/components/v2/pet-form";
import { Back, Display, Eyebrow, MockGate, MockNote, Page, go, v2 } from "@/components/v2/ui";

/** Add a pet. Opened from a registered kit (?kit=) the species is set by the kit and you go back to finish registering. */
export default function V2AddPet() {
  const params = useLocalSearchParams<{ kit?: string; species?: string }>();
  const kit = kitByCode(params.kit);
  const back = kit ? `/register?kit=${kit.code}` : "";

  return (
    <MockGate>
      <Page>
        <Back to={back} />
        <Eyebrow style={{ marginTop: 24 }}>{kit ? "Before you register" : "Your pets"}</Eyebrow>
        <Display size={44} style={{ marginTop: 6 }}>
          Add a pet
        </Display>
        <T size={15} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
          So we can read results for their species, age and size.
        </T>
        <PetForm
          kit={kit}
          species={params.species === "dog" || params.species === "cat" ? params.species : undefined}
          submit={kit ? "Add pet and keep registering" : "Add pet"}
          onDone={() => (router.canGoBack() ? router.back() : go(back))}
        />
        <MockNote>
          {`Mockup: the form isn't saved, and Add pet goes back ${kit ? "to registering" : "home"}. A picked photo previews but isn't uploaded. The live Add Pet form already saves all of these fields and draws the breed picture.`}
        </MockNote>
      </Page>
    </MockGate>
  );
}
