import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Check, TestTube2 } from "lucide-react-native";
import { T } from "@/components/ui";
import { PANEL_NAME, SAMPLE_KITS, collectFor, kitByCode, petById } from "@/components/v2/data";
import { Display, Eyebrow, IllustratedSteps, KitPath, MockGate, MockNote, NextPill, Page, SectionTitle, v2 } from "@/components/v2/ui";


/** After registering: what happens next, and how to collect, without leaving the screen. */
export default function V2RegisterDone() {
  const params = useLocalSearchParams<{ kit?: string; pet?: string }>();
  const kit = kitByCode(params.kit) ?? SAMPLE_KITS[0]!;
  const pet = petById(params.pet ?? (kit.species === "cat" ? "miso" : "kaia"));
  const guide = collectFor(kit.panel);

  return (
    <MockGate>
      <Page tab="home">
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(47,168,102,0.15)", alignItems: "center", justifyContent: "center" }}>
          <Check size={28} color="#1C7A47" strokeWidth={2.5} />
        </View>
        <Eyebrow style={{ marginTop: 20 }}>Kit registered</Eyebrow>
        <Display size={42} style={{ marginTop: 6 }}>
          {`${pet.name}'s ${PANEL_NAME[kit.panel].toLowerCase()} test is ready to go`}
        </Display>
        <View style={{ marginTop: 12, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, backgroundColor: "rgba(202,179,255,0.3)", paddingHorizontal: 12, paddingVertical: 6 }}>
          <TestTube2 size={16} color="#6B4FC0" />
          <T size={14}>{kit.code}</T>
        </View>

        <KitPath current="collect" petName={pet.name} style={{ marginTop: 24 }} />

        {guide ? (
          <>
            <SectionTitle style={{ marginTop: 36 }}>How to collect</SectionTitle>
            <T size={15} color={v2.body} style={{ marginBottom: 16, lineHeight: 22 }}>
              {`${guide.intro} The booklet in your kit has the same steps.`}
            </T>
            <IllustratedSteps steps={guide.steps} />
          </>
        ) : null}

        <View style={{ marginTop: 32 }}>
          <NextPill to={`/kits/${kit.code}?step=pack&pet=${pet.id}`}>{`I've collected ${pet.name}'s sample`}</NextPill>
        </View>
        <T size={12.5} color={v2.body} style={{ marginTop: 16 }}>
          *Once your sample reaches our lab.
        </T>

        <MockNote>Mockup: tap the button to walk through pack, ship and drop-off.</MockNote>
      </Page>
    </MockGate>
  );
}
