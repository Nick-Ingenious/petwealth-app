import { useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { Redirect, router, useLocalSearchParams, type Href } from "expo-router";
import { Check, Plus } from "lucide-react-native";
import { Display, Header, KitImage, Screen, T } from "@/components/ui";
import { MEMBERSHIP, MOCK_PETS, PANEL_NAME, RESULTS_FOOTNOTE, planById, type TestPanel } from "@/components/revenue/data";
import { CheckList, Eyebrow, MemberBenefits, MockBanner, MockGate, Panel, Ph, Pill } from "@/components/revenue/ui";
import { colors } from "@/lib/theme";

const PANELS: TestPanel[] = ["fecal", "oral", "respiratory"];

export default function PlanScreen() {
  const { id, test: testParam } = useLocalSearchParams<{ id: string; test?: string }>();
  const plan = planById(id);
  const [pets, setPets] = useState<string[]>(plan?.multiPet ? ["luna", "bear"] : ["luna"]);
  const [test, setTest] = useState<TestPanel>(PANELS.includes(testParam as TestPanel) ? (testParam as TestPanel) : "fecal");
  if (!plan) return <Redirect href={"/plans" as Href} />;

  function toggle(petId: string) {
    if (!plan!.multiPet) return setPets([petId]);
    setPets((cur) => (cur.includes(petId) ? cur.filter((p) => p !== petId) : cur.length >= 4 ? cur : [...cur, petId]));
  }
  const chosen = MOCK_PETS.filter((p) => pets.includes(p.id));
  const tooFew = plan.multiPet && chosen.length < 2;

  return (
    <MockGate>
      <Screen
        header={
          <>
            <MockBanner />
            <Header title={`${plan.name} membership`} />
          </>
        }
        contentStyle={{ gap: 16 }}
      >
        <View style={{ borderRadius: 24, backgroundColor: colors.stone, padding: 24 }}>
          <Eyebrow>{`${MEMBERSHIP.name}: ${plan.name}`}</Eyebrow>
          <Display size={29} style={{ marginTop: 12 }}>
            {`${plan.summary}.`}
          </Display>
          <T size={15} color={colors.body} style={{ marginTop: 10 }}>
            {plan.blurb}
          </T>
          {plan.kit === "complete" ? (
            <Image source={require("../../../assets/home/explore-box.png")} style={{ height: 140, marginTop: 12 }} contentFit="contain" />
          ) : (
            <KitImage species="cat" panel={test} style={{ marginTop: 12, width: "100%", maxWidth: 260, alignSelf: "center" }} />
          )}
        </View>

        <Panel>
          <T weight="semibold" size={17} style={{ marginBottom: 16 }}>
            What your membership includes
          </T>
          <MemberBenefits />
        </Panel>

        <Panel>
          <T weight="semibold" size={17}>
            Testing included
          </T>
          <T size={13.5} color={colors.body} style={{ marginTop: 2, marginBottom: 16 }}>
            {`${plan.cadence}.`}
          </T>
          <CheckList items={plan.includes} />
          <T size={12} color={colors.muted} style={{ marginTop: 14 }}>
            {RESULTS_FOOTNOTE}
          </T>
        </Panel>

        <Panel>
          <T weight="semibold" size={17}>
            {plan.multiPet ? "Which pets?" : "Which pet is it for?"}
          </T>
          {plan.multiPet ? (
            <T size={13.5} color={colors.body} style={{ marginTop: 2 }}>
              Choose 2 to 4 pets. Dogs and cats can share a membership.
            </T>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
            {MOCK_PETS.map((p) => {
              const on = pets.includes(p.id);
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => toggle(p.id)}
                  style={{ width: "48%", height: 64, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, borderWidth: 1, paddingHorizontal: 12, borderColor: on ? colors.ink : colors.line, backgroundColor: on ? "#F2ECFF" : "#FFFFFF" }}
                >
                  <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: p.species === "cat" ? "#FBF1DF" : "#E2D5FF" }}>
                    <T weight="bold" size={15} color={p.species === "cat" ? "#8A6321" : colors.violet}>
                      {p.name[0]}
                    </T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T weight="semibold" size={15}>
                      {p.name}
                    </T>
                    <T size={12.5} color={colors.muted}>
                      {p.species === "cat" ? "Cat" : "Dog"}
                    </T>
                  </View>
                  {on ? (
                    <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" }}>
                      <Check size={12} color="#FFFFFF" strokeWidth={3} />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/pets/new" as Href)}
              style={{ width: "48%", height: 64, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 16, borderWidth: 1, borderStyle: "dashed", borderColor: colors.field }}
            >
              <Plus size={16} color={colors.ink} />
              <T weight="semibold" size={14}>
                Add a pet
              </T>
            </Pressable>
          </View>
        </Panel>

        {plan.kit === "single" ? (
          <Panel>
            <T weight="semibold" size={17}>
              What should we watch?
            </T>
            <T size={13.5} color={colors.body} style={{ marginTop: 2 }}>
              Pick the area you most want to watch. You can switch between checks.
            </T>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }} accessibilityRole="radiogroup">
              {PANELS.map((p) => {
                const on = test === p;
                return (
                  <Pressable
                    key={p}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => setTest(p)}
                    style={{ flex: 1, borderRadius: 16, borderWidth: 1, paddingVertical: 16, alignItems: "center", borderColor: on ? colors.ink : colors.line, backgroundColor: on ? colors.ink : "#FFFFFF" }}
                  >
                    <T weight="semibold" size={14.5} color={on ? "#FFFFFF" : colors.ink}>
                      {PANEL_NAME[p]}
                    </T>
                  </Pressable>
                );
              })}
            </View>
          </Panel>
        ) : null}

        <View style={{ borderRadius: 24, backgroundColor: colors.ink, padding: 20 }}>
          <T weight="semibold" size={17} color="#FFFFFF">
            Your membership
          </T>
          <View style={{ gap: 8, marginTop: 12 }}>
            {chosen.map((p) => (
              <View key={p.id} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
                <T size={14} color="rgba(255,255,255,0.8)" style={{ flex: 1 }}>
                  {`${plan.name} membership for ${p.name}`}
                </T>
                <T size={14} color="#FFFFFF" numberOfLines={1} style={{ flexShrink: 0 }}>
                  <Ph size={14} />
                  {` ${MEMBERSHIP.billing}`}
                </T>
              </View>
            ))}
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
              <T size={14} color="rgba(255,255,255,0.8)" style={{ flex: 1 }}>
                {`${plan.kit === "single" ? `${PANEL_NAME[test]} health check` : "Full health check"} ${plan.every}`}
              </T>
              <T size={14} color="#FFFFFF">
                Included
              </T>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
              <T size={14} color="rgba(255,255,255,0.8)" style={{ flex: 1 }}>
                Timeline, care plan and vet support
              </T>
              <T size={14} color="#FFFFFF">
                Included
              </T>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <T size={14} color="rgba(255,255,255,0.8)">
                Shipping and prepaid return label
              </T>
              <T size={14} color="#FFFFFF">
                Free
              </T>
            </View>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.15)", marginTop: 12, paddingTop: 12 }}>
            <T size={14} color="rgba(255,255,255,0.8)">{`Total, ${MEMBERSHIP.billing}`}</T>
            <Ph size={20} />
          </View>
          <T size={13} color={colors.lilac} style={{ marginTop: 8 }}>
            {"Save "}
            <Ph size={13} />
            {" a year compared with testing on your own."}
          </T>
          <View style={{ marginTop: 20 }}>
            <Pill
              label={tooFew ? "Choose at least 2 pets" : "Continue"}
              bg={colors.lilac}
              fg={colors.ink}
              disabled={tooFew}
              onPress={() => router.push(`/plans/checkout?id=${plan.id}&pets=${pets.join(",")}${plan.kit === "single" ? `&test=${test}` : ""}` as Href)}
            />
          </View>
          <T size={12} color="rgba(255,255,255,0.6)" style={{ marginTop: 12, textAlign: "center" }}>
            {MEMBERSHIP.cancelAnytime}
          </T>
        </View>
      </Screen>
    </MockGate>
  );
}
