import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, View } from "react-native";
import { Redirect, router, useLocalSearchParams, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Gift, Lock, MapPin, X } from "lucide-react-native";
import { Display, Header, Screen, T } from "@/components/ui";
import { MEMBERSHIP, MOCK_PETS, kitLabel, planById, type TestPanel } from "@/components/revenue/data";
import { MockBanner, MockGate, Panel, Ph, Pill } from "@/components/revenue/ui";
import { colors } from "@/lib/theme";

type Mode = "sheet" | "web";

/**
 * Checkout handoff. Two ways to wire Stripe in the app, shown for review:
 *  - Payment Sheet (@stripe/stripe-react-native): native sheet with Apple Pay and saved cards.
 *  - Stripe Checkout in an in-app browser (expo-web-browser), returning to the app by deep link.
 * Neither is wired: both end on "My membership".
 */
export default function CheckoutScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; pets?: string; test?: string }>();
  const plan = planById(params.id);
  const [mode, setMode] = useState<Mode>("sheet");
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!plan) return <Redirect href={"/plans" as Href} />;
  const ids = (params.pets ?? "luna").split(",");
  const pets = MOCK_PETS.filter((p) => ids.includes(p.id));
  const test = (["fecal", "oral", "respiratory"].includes(params.test ?? "") ? params.test : "fecal") as TestPanel;

  function finish() {
    setBusy(true);
    setTimeout(() => {
      setSheet(false);
      router.replace(`/subscription?welcome=${plan!.id}` as Href);
    }, 700);
  }

  const field = (label: string, flex = 1) => (
    <View style={{ flex, height: 48, borderRadius: 10, borderWidth: 1, borderColor: colors.field, backgroundColor: "#FBFBFB", justifyContent: "center", paddingHorizontal: 12 }}>
      <T size={14} color={colors.faint}>
        {label}
      </T>
    </View>
  );

  return (
    <MockGate>
      <Screen
        header={
          <>
            <MockBanner />
            <Header title="Join" />
          </>
        }
        contentStyle={{ gap: 16 }}
      >
        <Panel>
          <T weight="bold" size={12} color={colors.muted} style={{ letterSpacing: 1.2, textTransform: "uppercase" }}>
            {MEMBERSHIP.name}
          </T>
          <T weight="semibold" size={20}>
            {`${plan.name} membership`}
          </T>
          <T size={13.5} color={colors.body} style={{ marginTop: 2 }}>
            {plan.cadence}
          </T>
          <View style={{ gap: 8, marginTop: 14 }}>
            {pets.map((p) => (
              <View key={p.id} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
                <T size={14} color={colors.body} style={{ flex: 1 }}>
                  {`${p.name}: ${kitLabel(plan, p.species, test)} to start`}
                </T>
                <T size={14}>Included</T>
              </View>
            ))}
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <T size={14} color={colors.body}>
                Shipping and prepaid return label
              </T>
              <T size={14}>Free</T>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <T size={14} color={colors.body}>
                Tax
              </T>
              <T size={14} color={colors.body}>
                Calculated by Stripe
              </T>
            </View>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", borderTopWidth: 1, borderTopColor: colors.lineSoft, marginTop: 12, paddingTop: 12 }}>
            <T weight="semibold" size={15}>
              First month, due today
            </T>
            <Ph size={20} />
          </View>
          <T size={13} color={colors.body} style={{ marginTop: 4 }}>
            {"Then "}
            <Ph size={13} />
            {` ${MEMBERSHIP.billing}. Your first health check ships when you join.`}
          </T>
        </Panel>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, backgroundColor: colors.lilac100, padding: 16 }}>
          <Gift size={20} color={colors.violet} />
          <T size={14} style={{ flex: 1 }}>
            Your referral reward applies: 20% off your first month.
          </T>
        </View>

        <Panel style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
          <MapPin size={20} color={colors.ink} />
          <View style={{ flex: 1 }}>
            <T weight="semibold" size={15}>
              Ships to
            </T>
            <T size={13.5} color={colors.body}>
              Your address on file
            </T>
          </View>
          <Pressable accessibilityRole="link" onPress={() => router.push("/my-information")}>
            <T weight="semibold" size={14} style={{ textDecorationLine: "underline" }}>
              Change
            </T>
          </Pressable>
        </Panel>

        <Panel>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <T weight="semibold" size={17}>
              Payment
            </T>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Lock size={13} color={colors.muted} />
              <T weight="medium" size={12} color={colors.muted}>
                Secured by Stripe
              </T>
            </View>
          </View>
          <View style={{ marginTop: 12, borderRadius: 16, borderWidth: 1, borderStyle: "dashed", borderColor: "#C99A2E", backgroundColor: colors.sun50, padding: 12 }}>
            <T weight="bold" size={11} color="#6B4E12" style={{ letterSpacing: 1, textTransform: "uppercase" }}>
              For review: two ways to wire Stripe
            </T>
            <View style={{ flexDirection: "row", gap: 4, marginTop: 8, borderRadius: 999, backgroundColor: colors.tabTrack, padding: 4 }}>
              {(
                [
                  ["sheet", "Payment Sheet"],
                  ["web", "Stripe Checkout"],
                ] as const
              ).map(([m, label]) => (
                <Pressable
                  key={m}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: mode === m }}
                  onPress={() => setMode(m)}
                  style={{ flex: 1, height: 36, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: mode === m ? "#FFFFFF" : "transparent" }}
                >
                  <T weight="semibold" size={13} color={mode === m ? colors.inkSoft : colors.muted}>
                    {label}
                  </T>
                </Pressable>
              ))}
            </View>
          </View>
          <T size={14} color={colors.body} style={{ marginTop: 14 }}>
            {mode === "sheet"
              ? "Pay with Apple Pay or a card in Stripe's secure payment sheet, without leaving the app."
              : "You'll finish on Stripe's secure checkout page, then come straight back to the app."}
          </T>
          <View style={{ marginTop: 16 }}>
            {mode === "sheet" ? (
              <Pill label="Continue to payment" bg={colors.lilac} fg={colors.ink} onPress={() => setSheet(true)} />
            ) : (
              <Pill label={busy ? "Opening secure checkout…" : "Continue to secure checkout"} bg={colors.lilac} fg={colors.ink} disabled={busy} onPress={finish} />
            )}
          </View>
          <T size={12} color={colors.muted} style={{ marginTop: 14 }}>
            {"Your membership renews monthly at "}
            <Ph size={12} />
            {" until you cancel. You can move a health check, change your membership or cancel anytime in the app."}
          </T>
        </Panel>
      </Screen>

      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
        <Pressable accessibilityLabel="Close" onPress={() => setSheet(false)} style={{ flex: 1, backgroundColor: "rgba(25,36,43,0.4)" }} />
        <View style={{ backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: insets.bottom + 20, gap: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Display size={22}>Payment</Display>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={() => setSheet(false)}>
              <X size={22} color={colors.ink} />
            </Pressable>
          </View>
          <T size={12} color={colors.muted}>
            {"Stripe's Payment Sheet renders this. Placeholder only: nothing here takes input."}
          </T>
          <View style={{ height: 48, borderRadius: 10, backgroundColor: "#000000", alignItems: "center", justifyContent: "center" }}>
            <T weight="semibold" size={15} color="#FFFFFF">
              Apple Pay
            </T>
          </View>
          <T size={12} color={colors.muted} style={{ textAlign: "center" }}>
            or pay with card
          </T>
          {field("Card number")}
          <View style={{ flexDirection: "row", gap: 8 }}>
            {field("MM / YY")}
            {field("CVC")}
          </View>
          {field("ZIP code")}
          <Pressable
            accessibilityRole="button"
            onPress={busy ? undefined : finish}
            style={{ marginTop: 6, height: 48, borderRadius: 999, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" }}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <T weight="semibold" size={15} color="#FFFFFF">
                Start membership
              </T>
            )}
          </Pressable>
        </View>
      </Modal>
    </MockGate>
  );
}
