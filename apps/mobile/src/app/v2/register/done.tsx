import { View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { Check, TestTube2 } from "lucide-react-native";
import { T } from "@/components/ui";
import { DROP_OFF_WITHIN_DAYS, KIT_PATH, PANEL_NAME, SAMPLE_KITS, collectFor, kitByCode, petById } from "@/components/v2/data";
import { Card, Display, Eyebrow, IFU, MockGate, MockNote, NextPill, Page, SectionTitle, softShadow, v2 } from "@/components/v2/ui";

const DETAIL: Record<string, string> = {
  collect: "Follow the steps below when you're ready.",
  pack: "Seal the specimen bag inside the white mailer.",
  ship: `Your FedEx code shows up here, and by email. Drop off within ${DROP_OFF_WITHIN_DAYS} days of collecting.`,
  results: "Usually 24 to 48 hours*",
};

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

        <Card style={{ marginTop: 24 }}>
          {KIT_PATH.map((s, i) => {
            const done = s.id === "activate";
            const now = s.id === "collect";
            const last = i === KIT_PATH.length - 1;
            return (
              <View key={s.id} style={{ flexDirection: "row", gap: 16 }}>
                <View style={{ alignItems: "center" }}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: done ? "#2FA866" : now ? v2.teal : "rgba(25,36,43,0.06)" }}>
                    {done ? (
                      <Check size={16} color="#FFFFFF" strokeWidth={3} />
                    ) : (
                      <T weight="bold" size={14} color={now ? "#FFFFFF" : v2.body}>
                        {String(i + 1)}
                      </T>
                    )}
                  </View>
                  {!last ? <View style={{ width: 2, flex: 1, marginVertical: 4, backgroundColor: done ? "#2FA866" : "rgba(25,36,43,0.1)" }} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: last ? 0 : 20 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 4 }}>
                    <T weight="bold" size={16} color={done || now ? v2.ink : v2.body}>
                      {s.title}
                    </T>
                    {now ? (
                      <View style={{ borderRadius: 999, backgroundColor: v2.lilac, paddingHorizontal: 8, paddingVertical: 2 }}>
                        <T weight="bold" size={11.5} style={{ letterSpacing: 0.7 }}>
                          NOW
                        </T>
                      </View>
                    ) : null}
                  </View>
                  <T size={14} color={v2.body} style={{ marginTop: 2, lineHeight: 21 }}>
                    {done ? `Linked to ${pet.name}` : DETAIL[s.id]}
                  </T>
                </View>
              </View>
            );
          })}
        </Card>

        {guide ? (
          <>
            <SectionTitle style={{ marginTop: 36 }}>How to collect</SectionTitle>
            <T size={15} color={v2.body} style={{ marginBottom: 16, lineHeight: 22 }}>
              {`${guide.intro} The booklet in your kit has the same steps.`}
            </T>
            <View style={{ gap: 12 }}>
              {guide.steps.map((s, i) => (
                <View key={s.image} style={{ flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 24, backgroundColor: "#FFFFFF", padding: 12, ...softShadow }}>
                  <View style={{ width: 80, height: 80, borderRadius: 16, overflow: "hidden", backgroundColor: v2.stone }}>
                    <Image source={IFU[s.image]} style={{ flex: 1 }} contentFit="contain" />
                  </View>
                  <T size={15} style={{ flex: 1, paddingRight: 8, lineHeight: 22 }}>
                    <T weight="bold" size={15} color={v2.teal}>{`${i + 1}. `}</T>
                    {s.text}
                  </T>
                </View>
              ))}
            </View>
          </>
        ) : null}

        <View style={{ marginTop: 32 }}>
          <NextPill to="">{`I've collected ${pet.name}'s sample`}</NextPill>
        </View>
        <T size={12.5} color={v2.body} style={{ marginTop: 16 }}>
          *Once your sample reaches our lab.
        </T>

        <MockNote>Mockup: the collected, pack and ship steps aren't mocked yet; the live kit page already handles them, with the FedEx code and prepaid return label.</MockNote>
      </Page>
    </MockGate>
  );
}
