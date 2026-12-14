import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { T } from "@/components/ui";
import { petById } from "@/components/v2/data";
import { PetForm } from "@/components/v2/pet-form";
import { Back, Display, Eyebrow, MockGate, MockNote, Page, href, v2 } from "@/components/v2/ui";

/** Edit a pet: the same form as Add a pet, filled in, with the photo up top to change. */
export default function V2EditPet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const pet = petById(id);

  return (
    <MockGate>
      <Page>
        <Back to="/profile" />
        <Eyebrow style={{ marginTop: 24 }}>Edit pet</Eyebrow>
        <Display size={44} style={{ marginTop: 6 }}>
          {pet.name}
        </Display>
        <PetForm pet={pet} submit="Save changes" onDone={() => router.dismissTo(href(`/profile?saved=${pet.id}`))} />
        <View style={{ marginTop: 24, alignItems: "center" }}>
          <Pressable accessibilityRole="button">
            <T weight="semibold" size={14} color={v2.body} style={{ textDecorationLine: "underline" }}>
              {`Remove ${pet.name} from your account`}
            </T>
          </Pressable>
        </View>
        <MockNote>Mockup: changes aren't saved, and a new photo previews but isn't uploaded. The live pet screen already updates details and photos.</MockNote>
      </Page>
    </MockGate>
  );
}
