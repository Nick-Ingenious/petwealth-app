import { useState } from "react";
import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check } from "lucide-react-native";
import { T } from "@/components/ui";
import { PLANS, petById, planById, type PlanId } from "@/components/v2/data";
import { Back, Display, Eyebrow, MockGate, MockNote, Page, PetPhoto, href, money, v2 } from "@/components/v2/ui";
import { statusBar } from "@/lib/status-bar";

/** Hero body per plan. Complete matches the home upsell. */
const PITCH: Record<PlanId, string> = {
  complete: "The Complete Health Kit, a follow-up test at month 6, a plan that updates with every result, and answers whenever you have a question.",
  essentials: "Two single tests a year on the area you most want to watch, a plan that updates with every result, and answers whenever you have a question.",
};

export default function V2Membership() {
  const params = useLocalSearchParams<{ pet?: string; plan?: string }>();
  const pet = petById(params.pet);
  const [planId, setPlanId] = useState<PlanId>(planById(params.plan).id);
  const plan = planById(planId);
  const insets = useSafeAreaInsets();
  const pron = pet.pron === "her" ? "Her" : "His";

  const footer = (
    <View style={{ backgroundColor: "#FFFFFF", paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16), borderTopWidth: 1, borderTopColor: v2.line }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(href(`/membership/manage?welcome=1&plan=${plan.id}&pet=${pet.id}`))}
        style={({ pressed }) => ({ minHeight: 56, borderRadius: 999, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.9 : 1 })}
      >
        <T weight="semibold" size={16.5} color="#FFFFFF">
          {`Join for ${pet.name} · ${money(plan.price)}/year`}
        </T>
      </Pressable>
    </View>
  );

  return (
    <MockGate>
      <Stack.Screen options={statusBar("light")} />
      <Page bleed footer={footer}>
        {/* Photo hero under a teal wash */}
        <View style={{ overflow: "hidden", borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: v2.teal }}>
          <PetPhoto pet={pet} />
          <LinearGradient colors={["rgba(14,70,85,0.82)", "rgba(14,70,85,0.9)", "rgba(20,62,74,0.97)"]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: 28 }}>
            <Back light />
            <Eyebrow light style={{ marginTop: 24 }}>
              Petwealth membership
            </Eyebrow>
            <Display size={38} color="#FFFFFF" style={{ marginTop: 8 }}>
              {`Stay ahead of ${pet.name}'s health, all year.`}
            </Display>
            <T size={16} color="rgba(255,255,255,0.85)" style={{ marginTop: 12, lineHeight: 24 }}>
              {PITCH[plan.id]}
            </T>

            {/* Plan toggle */}
            <View style={{ marginTop: 20, flexDirection: "row", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.12)", padding: 4 }}>
              {PLANS.map((p) => {
                const on = p.id === plan.id;
                return (
                  <Pressable
                    key={p.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    onPress={() => setPlanId(p.id)}
                    style={{ flex: 1, alignItems: "center", borderRadius: 999, paddingVertical: 10, backgroundColor: on ? "#FFFFFF" : "transparent" }}
                  >
                    <T weight="semibold" size={15} color={on ? v2.teal : "#FFFFFF"} style={{ lineHeight: 19 }}>
                      {`${p.name} · ${money(p.price)}`}
                    </T>
                  </Pressable>
                );
              })}
            </View>

            <View style={{ marginTop: 20, flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
              <T weight="bold" size={40} color="#FFFFFF" style={{ lineHeight: 46 }}>
                {money(plan.price)}
              </T>
              <T size={16} color="rgba(255,255,255,0.8)">
                per pet / year
              </T>
              <View style={{ marginLeft: 4, borderRadius: 999, backgroundColor: v2.lilac, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "center" }}>
                <T weight="bold" size={13} style={{ lineHeight: 17 }}>
                  {`Save ${money(plan.save)}`}
                </T>
              </View>
            </View>
          </View>
        </View>

        {/* The year */}
        <View style={{ paddingHorizontal: 20, paddingTop: 28 }}>
          <Display size={28}>Your year with Petwealth</Display>
          <View style={{ marginTop: 18 }}>
            {plan.year.map((s, i) => {
              const last = i === plan.year.length - 1;
              return (
                <View key={s.when} style={{ flexDirection: "row", gap: 16 }}>
                  <View style={{ alignItems: "center" }}>
                    {last ? (
                      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(47,168,102,0.15)", alignItems: "center", justifyContent: "center" }}>
                        <Check size={18} color="#1E7A48" strokeWidth={3} />
                      </View>
                    ) : (
                      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
                        <T weight="bold" size={15} color="#FFFFFF">
                          {String(i + 1)}
                        </T>
                      </View>
                    )}
                    {!last ? <View style={{ flex: 1, width: 2, backgroundColor: "rgba(25,36,43,0.12)", marginVertical: 4 }} /> : null}
                  </View>
                  <View style={{ flex: 1, paddingBottom: last ? 0 : 22 }}>
                    <Eyebrow>{s.when}</Eyebrow>
                    <T weight="semibold" size={18} style={{ marginTop: 2 }}>
                      {s.title}
                    </T>
                    <T size={15} color={v2.body} style={{ marginTop: 2, lineHeight: 22 }}>
                      {s.body.replace(/^Her /, `${pron} `).replace(/ her /g, ` ${pet.pron} `)}
                    </T>
                  </View>
                </View>
              );
            })}
          </View>

          <T size={13} color={v2.body} style={{ marginTop: 24, lineHeight: 20 }}>
            {`Save ${money(plan.save)} compared with buying the same tests one at a time. Per pet, billed once a year.`}
          </T>

          <MockNote>Mockup: joining isn't wired and nothing is charged. It opens the membership screen as if you'd just joined.</MockNote>
        </View>
      </Page>
    </MockGate>
  );
}
