import { useState } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { Check, CircleAlert, Lightbulb, Plus, ScanLine } from "lucide-react-native";
import { T } from "@/components/ui";
import { MAX_KITS_PER_MAILER, PANEL_NAME, PETS, SAMPLE_KITS, kitByCode, kitStat } from "@/components/v2/data";
import { Avatar, Back, Button, Card, DarkCard, Display, Eyebrow, MockGate, MockNote, Page, go, packshot, v2 } from "@/components/v2/ui";

const MONO = Platform.select({ ios: "Menlo", default: "monospace" });
const SPECIES_NOUN = { dog: "Dog", cat: "Cat" } as const;

/**
 * Kit registration, v2 style. Same steps as the live register screen: scan or type the kit ID,
 * the kit is recognized, pick the pet, register. ?kit= arrives from the tube's QR deep link.
 */
export default function V2Register() {
  const params = useLocalSearchParams<{ kit?: string }>();
  const [typed, setTyped] = useState(params.kit?.toUpperCase() ?? "");
  const [checked, setChecked] = useState(params.kit?.toUpperCase() ?? "");
  const [petId, setPetId] = useState<string | null>(null);
  const kit = kitByCode(checked);
  const choices = kit ? PETS.filter((p) => p.species === kit.species) : [];
  // Like the live form: a single matching pet is picked for you.
  const pet = choices.find((p) => p.id === petId) ?? (choices.length === 1 ? choices[0] : undefined);
  const sample = SAMPLE_KITS[0]!;
  const find = (code: string) => {
    setTyped(code);
    setChecked(code.trim().toUpperCase());
    setPetId(null);
  };

  return (
    <MockGate>
      <Page
        footer={
          kit ? (
            <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 34, backgroundColor: v2.canvas }}>
              {pet ? (
                <Button arrow onPress={() => go(`/register/done?kit=${kit.code}&pet=${pet.id}`)}>{`Register kit for ${pet.name}`}</Button>
              ) : (
                <View style={{ minHeight: 56, borderRadius: 999, backgroundColor: "rgba(14,70,85,0.3)", alignItems: "center", justifyContent: "center" }}>
                  <T weight="semibold" size={16} color="#FFFFFF">
                    Choose a pet to continue
                  </T>
                </View>
              )}
            </View>
          ) : undefined
        }
      >
        <Back to="" />
        <Eyebrow style={{ marginTop: 24 }}>Register a kit</Eyebrow>
        <Display size={42} style={{ marginTop: 6 }}>
          Link your kit to your pet
        </Display>
        <T size={15} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
          So the results land in the right profile. It takes a minute, and there's no tracking number to find.
        </T>

        {!kit ? (
          <>
            <DarkCard style={{ marginTop: 24 }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: v2.lilac, alignItems: "center", justifyContent: "center" }}>
                <ScanLine size={24} color={v2.ink} />
              </View>
              <T weight="bold" size={22} color="#FFFFFF" style={{ marginTop: 16, lineHeight: 27 }}>
                Scan the QR code on the tube
              </T>
              <T size={14.5} color={v2.white80} style={{ marginTop: 6, lineHeight: 22 }}>
                Point your camera at the label. We'll fill in the kit ID for you.
              </T>
              <Button variant="light" style={{ marginTop: 20 }} icon={(c) => <ScanLine size={20} color={c} />} onPress={() => find(sample.code)}>
                Open camera
              </Button>
            </DarkCard>

            <T weight="semibold" size={14} color={v2.body} style={{ marginTop: 24, textAlign: "center" }}>
              or type the kit ID
            </T>
            <TextInput
              value={typed}
              onChangeText={(t) => setTyped(t.toUpperCase())}
              onSubmitEditing={() => find(typed)}
              placeholder={sample.code}
              placeholderTextColor="rgba(25,36,43,0.35)"
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel="Kit ID"
              style={{
                marginTop: 12,
                height: 64,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: checked ? "#D64545" : v2.ringLine,
                backgroundColor: "#FFFFFF",
                paddingHorizontal: 20,
                fontFamily: MONO,
                fontSize: 20,
                letterSpacing: 1,
                color: v2.ink,
              }}
            />
            {checked ? (
              <View style={{ marginTop: 8, flexDirection: "row", gap: 8 }}>
                <CircleAlert size={16} color="#B42318" style={{ marginTop: 2 }} />
                <T size={14} color="#B42318" style={{ flex: 1, lineHeight: 20 }}>
                  {`We can't find kit ${checked}. Check the ID printed under the QR code on the tube.`}
                </T>
              </View>
            ) : (
              <T size={13.5} color={v2.body} style={{ marginTop: 8 }}>
                It's printed under the QR code on the tube label.
              </T>
            )}
            <Button style={{ marginTop: 16 }} onPress={() => find(typed)}>
              Find my kit
            </Button>
          </>
        ) : (
          <>
            <Card style={{ marginTop: 24 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <T size={17} style={{ fontFamily: MONO, letterSpacing: 1 }}>
                  {kit.code}
                </T>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, backgroundColor: "rgba(47,168,102,0.12)", paddingHorizontal: 10, paddingVertical: 4 }}>
                  <Check size={14} color="#1C7A47" />
                  <T weight="bold" size={12.5} color="#1C7A47">
                    Kit found
                  </T>
                </View>
              </View>
              <View style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 16 }}>
                <View style={{ width: 96, height: 96, borderRadius: 16, backgroundColor: v2.stone, padding: 8 }}>
                  <Image source={packshot(kit.panel, kit.species)} style={{ flex: 1 }} contentFit="contain" />
                </View>
                <View style={{ flex: 1 }}>
                  <T weight="bold" size={18} style={{ lineHeight: 23 }}>
                    {`${SPECIES_NOUN[kit.species]} ${PANEL_NAME[kit.panel]} Health Kit`}
                  </T>
                  <T size={14} color={v2.body} style={{ marginTop: 4 }}>
                    {kitStat(kit)}
                  </T>
                </View>
              </View>
              <Pressable accessibilityRole="button" onPress={() => find("")} style={{ marginTop: 16 }}>
                <T weight="semibold" size={14} color={v2.teal}>
                  Not this kit? Enter a different ID
                </T>
              </Pressable>
            </Card>

            <T weight="bold" size={19} style={{ marginTop: 32 }}>
              Who is this kit for?
            </T>
            <View style={{ marginTop: 12, gap: 10 }}>
              {choices.map((p) => {
                const on = pet?.id === p.id;
                return (
                  <Pressable
                    key={p.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => setPetId(p.id)}
                    style={{ flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 24, backgroundColor: "#FFFFFF", padding: 16, borderWidth: on ? 2 : 1, borderColor: on ? v2.teal : "rgba(25,36,43,0.08)" }}
                  >
                    <Avatar pet={p} size={52} />
                    <View style={{ flex: 1 }}>
                      <T weight="bold" size={17}>
                        {p.name}
                      </T>
                      <T size={13.5} color={v2.body}>
                        {`${p.breed} · ${p.age} · ${p.weight}`}
                      </T>
                    </View>
                    <View
                      style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: on ? v2.teal : "transparent", borderWidth: on ? 0 : 1, borderColor: "rgba(25,36,43,0.2)" }}
                    >
                      {on ? <Check size={16} color="#FFFFFF" /> : null}
                    </View>
                  </Pressable>
                );
              })}
              <Pressable
                accessibilityRole="button"
                onPress={() => go(`/pets/new?kit=${kit.code}`)}
                style={{ minHeight: 56, borderRadius: 24, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(25,36,43,0.2)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}
              >
                <Plus size={16} color={v2.teal} />
                <T weight="semibold" size={15} color={v2.teal}>
                  {`Add a ${kit.species}`}
                </T>
              </Pressable>
            </View>

            <Button variant="secondary" style={{ marginTop: 24 }} icon={(c) => <Plus size={16} color={c} />}>
              Register another kit
            </Button>
            <View style={{ marginTop: 12, flexDirection: "row", gap: 12, borderRadius: 20, backgroundColor: "#FDF6E3", padding: 16 }}>
              <Lightbulb size={20} color="#B7791F" />
              <T size={14} color="#5C4A1F" style={{ flex: 1, lineHeight: 21 }}>
                {`Kits you register together ship back in one mailer with one FedEx code. Up to ${MAX_KITS_PER_MAILER} tubes.`}
              </T>
            </View>
            <T size={13.5} color={v2.body} style={{ marginTop: 16, textAlign: "center" }}>
              Your FedEx code comes when it's time to ship, here and by email.
            </T>
          </>
        )}

        <MockNote>
          {`Mockup: Open camera fills in sample kit ${sample.code} (dog fecal). ${SAMPLE_KITS[1]!.code} is a cat oral kit for Miso; any other ID shows the can't-find state. A second kit and the shipping address step (when none is on file) work as in the live app and aren't mocked here.`}
        </MockNote>
      </Page>
    </MockGate>
  );
}
