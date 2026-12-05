import { View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { Display, Header, Screen, T } from "@/components/ui";
import { PLANS, RESULTS_FOOTNOTE, planById } from "@/components/revenue/data";
import { CheckList, Eyebrow, MockBanner, MockGate, Panel, Ph, Pill } from "@/components/revenue/ui";
import { colors } from "@/lib/theme";

export default function PlansScreen() {
  const { current, test } = useLocalSearchParams<{ current?: string; test?: string }>();
  const currentPlan = planById(current);

  return (
    <MockGate>
      <Screen
        header={
          <>
            <MockBanner />
            <Header title={currentPlan ? "Change plan" : "Health plans"} />
          </>
        }
        contentStyle={{ gap: 20 }}
      >
        <View style={{ borderRadius: 24, backgroundColor: colors.stone, padding: 24 }}>
          <Eyebrow>Subscribe and save</Eyebrow>
          <Display size={31} style={{ marginTop: 12 }}>
            {"Test on a schedule. "}
            <Display size={31} color={colors.teal} style={{ fontStyle: "italic" }}>
              Save on every kit.
            </Display>
          </Display>
          <T size={15} color={colors.body} style={{ marginTop: 10 }}>
            {"Pets often mask symptoms. A plan sends the next kit when it's time, so testing becomes routine. Save "}
            <Ph />
            {" on every kit, and skip or cancel anytime."}
          </T>
          <Image source={require("../../../assets/home/explore-box.png")} style={{ height: 150, marginTop: 12 }} contentFit="contain" />
        </View>

        {PLANS.map((p) => {
          const isCurrent = currentPlan?.id === p.id;
          return (
            <Panel key={p.id} style={isCurrent ? { borderWidth: 2, borderColor: colors.ink } : undefined}>
              {p.tag || isCurrent ? (
                <View style={{ position: "absolute", top: -12, alignSelf: "center", borderRadius: 999, backgroundColor: colors.teal, paddingHorizontal: 12, paddingVertical: 4 }}>
                  <T weight="bold" size={11} color="#FFFFFF" style={{ letterSpacing: 1, textTransform: "uppercase" }}>
                    {isCurrent ? "Your plan" : p.tag!}
                  </T>
                </View>
              ) : null}
              <T weight="bold" size={12} color={colors.muted} style={{ letterSpacing: 1.2, textTransform: "uppercase" }}>
                {p.cadence}
              </T>
              <T weight="semibold" size={22} style={{ marginTop: 2 }}>
                {p.name}
              </T>
              <T size={14} color={colors.body}>
                {p.summary}
              </T>
              <T size={13.5} color={colors.body} style={{ marginTop: 14 }}>
                <Ph size={22} />
                {`  ${p.multiPet ? "per pet, " : ""}${p.every}`}
              </T>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <View style={{ borderRadius: 999, backgroundColor: colors.lilac, paddingHorizontal: 10, paddingVertical: 2 }}>
                  <T weight="bold" size={12}>
                    {"Save "}
                    <Ph size={12} />
                  </T>
                </View>
                <T size={13} color={colors.body}>
                  Regularly {p.kit === "single" ? `from $${p.regularFrom}` : `$${p.regularFrom}`} per kit
                </T>
              </View>
              <View style={{ marginTop: 18 }}>
                <CheckList items={p.includes} />
              </View>
              <View style={{ marginTop: 20 }}>
                {isCurrent ? (
                  <View style={{ height: 48, borderRadius: 999, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" }}>
                    <T weight="semibold" size={15} color={colors.muted}>
                      Current plan
                    </T>
                  </View>
                ) : (
                  <Pill label={currentPlan ? "Switch to this plan" : "Choose plan"} onPress={() => router.push(`/plans/${p.id}${test ? `?test=${test}` : ""}` as Href)} />
                )}
              </View>
            </Panel>
          );
        })}

        <View style={{ gap: 4 }}>
          <T size={13} color={colors.body} style={{ textAlign: "center" }}>
            Free shipping · Free prepaid return label · Results in 24 to 48 hours*
          </T>
          <T size={12} color={colors.muted} style={{ textAlign: "center" }}>
            {`${RESULTS_FOOTNOTE} Plan prices marked `}
            <Ph size={12} />
            {" are placeholders until pricing is approved."}
          </T>
        </View>
      </Screen>
    </MockGate>
  );
}
