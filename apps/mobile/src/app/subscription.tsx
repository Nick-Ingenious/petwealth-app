import { useState, type ReactNode } from "react";
import { Modal, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarClock, ChevronRight, CreditCard, Gift, Package, RefreshCcw, X } from "lucide-react-native";
import { Display, Header, Screen, T } from "@/components/ui";
import { MEMBERSHIP, MOCK_PETS, addMonths, fmtDate, kitLabel, mockSubscription, planById } from "@/components/revenue/data";
import { Chip, MemberBenefits, MockBanner, MockGate, Panel, Ph, Pill, darkGradient } from "@/components/revenue/ui";
import { colors, shadow } from "@/lib/theme";

const REASONS = ["It costs too much", "I don't need checks this often", "My pet's results have been clear", "I'd rather order tests one at a time", "Something else"];

function Row({ icon, title, detail, onPress }: { icon: ReactNode; title: string; detail: string; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ height: 64, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, backgroundColor: "#FFFFFF", paddingHorizontal: 16, ...shadow.card }}
    >
      {icon}
      <View style={{ flex: 1 }}>
        <T weight="semibold" size={15}>
          {title}
        </T>
        <T size={12.5} color={colors.muted}>
          {detail}
        </T>
      </View>
      <ChevronRight size={20} color="#6F6963" />
    </Pressable>
  );
}

export default function SubscriptionScreen() {
  const insets = useSafeAreaInsets();
  const { welcome, state } = useLocalSearchParams<{ welcome?: string; state?: string }>();
  const sub = mockSubscription();
  const plan = planById(welcome) ?? sub.plan;
  const pets = plan.multiPet ? MOCK_PETS.slice(0, 2) : sub.pets;
  const [nextDate, setNextDate] = useState(welcome ? addMonths(new Date(), plan.months) : sub.next);
  const [skipped, setSkipped] = useState(false);
  const [canceled, setCanceled] = useState(false);
  const [dialog, setDialog] = useState<"skip" | "cancel" | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const history = welcome
    ? pets.map((p) => ({ date: new Date(), label: `${kitLabel(plan, p.species)} for ${p.name}`, status: "Being prepared" }))
    : sub.history;
  const petNames = pets.map((p) => p.name).join(" and ");

  return (
    <MockGate>
      <Screen
        header={
          <>
            <MockBanner />
            <Header title="My membership" />
          </>
        }
        contentStyle={{ gap: 16 }}
      >
        {state === "none" ? (
          <Panel style={{ alignItems: "center", paddingVertical: 32 }}>
            <Image source={require("../../assets/home/explore-box.png")} style={{ width: 220, height: 150 }} contentFit="contain" />
            <Display size={26} style={{ marginTop: 12, textAlign: "center" }}>
              Not a member yet
            </Display>
            <T size={14.5} color={colors.body} style={{ marginTop: 8, textAlign: "center" }}>
              {"Membership keeps your pet's health on a routine: regular at-home health checks, a timeline of every result and next steps you can act on."}
            </T>
            <View style={{ alignSelf: "stretch", marginTop: 20 }}>
              <Pill label="Explore membership" onPress={() => router.push("/plans" as Href)} />
            </View>
          </Panel>
        ) : (
          <>
            {welcome ? (
              <View style={{ borderRadius: 20, backgroundColor: colors.successBg, padding: 16 }}>
                <T weight="semibold" size={15} color={colors.success}>
                  {`Welcome to ${MEMBERSHIP.name}.`}
                </T>
                <T size={13.5} color={colors.success}>
                  {`${petNames}'s first health check is being prepared. We'll let you know when the kit ships.`}
                </T>
              </View>
            ) : null}

            <LinearGradient colors={darkGradient} style={{ borderRadius: 24, padding: 24 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <T weight="bold" size={12} color="rgba(255,255,255,0.6)" style={{ letterSpacing: 1.2, textTransform: "uppercase" }}>
                  {`${plan.name} membership`}
                </T>
                <View style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2, backgroundColor: canceled ? "rgba(255,255,255,0.15)" : colors.lilac }}>
                  <T weight="bold" size={11} color={canceled ? "rgba(255,255,255,0.8)" : colors.ink}>
                    {canceled ? "Canceled" : "Active"}
                  </T>
                </View>
              </View>
              {canceled ? (
                <>
                  <Display size={28} color="#FFFFFF" style={{ marginTop: 12 }}>
                    Your membership is canceled.
                  </Display>
                  <T size={14} color="rgba(255,255,255,0.75)" style={{ marginTop: 8 }}>
                    No more health checks will ship. Your results, timeline and care plan stay in the app, and anything already shipped still has its prepaid return label.
                  </T>
                  <View style={{ marginTop: 20 }}>
                    <Pill label="Rejoin" bg={colors.lilac} fg={colors.ink} onPress={() => router.push("/plans" as Href)} />
                  </View>
                </>
              ) : (
                <>
                  <T size={13} color="rgba(255,255,255,0.7)" style={{ marginTop: 16 }}>
                    {welcome ? "First health check ships" : "Next health check"}
                  </T>
                  <Display size={34} color="#FFFFFF">
                    {fmtDate(nextDate)}
                  </Display>
                  {skipped ? (
                    <T size={13} color={colors.lilac} style={{ marginTop: 4 }}>
                      Moved. Checks continue on the new schedule from here.
                    </T>
                  ) : null}
                  <View style={{ gap: 6, marginTop: 16 }}>
                    {pets.map((p) => (
                      <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Package size={16} color="rgba(255,255,255,0.8)" />
                        <T size={14} color="rgba(255,255,255,0.8)">{`${kitLabel(plan, p.species)} for ${p.name}`}</T>
                      </View>
                    ))}
                  </View>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.15)", marginTop: 16, paddingTop: 12 }}>
                    <T size={14} color="rgba(255,255,255,0.7)" style={{ flex: 1 }}>
                      {plan.cadence}
                    </T>
                    <T weight="semibold" size={14} color="#FFFFFF" numberOfLines={1} style={{ flexShrink: 0 }}>
                      <Ph size={14} />
                      {` ${MEMBERSHIP.billing}`}
                    </T>
                  </View>
                </>
              )}
            </LinearGradient>

            {!canceled ? (
              <>
                {!welcome ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, backgroundColor: colors.lilac100, padding: 16 }}>
                    <Gift size={20} color={colors.violet} />
                    <T size={14} style={{ flex: 1 }}>
                      Your 20% referral reward applies to your next month.
                    </T>
                  </View>
                ) : null}
                <Panel>
                  <T weight="bold" size={14.5} style={{ marginBottom: 16 }}>
                    Your member benefits
                  </T>
                  <MemberBenefits compact />
                </Panel>
                <View style={{ gap: 8 }}>
                  <Row icon={<CalendarClock size={20} color={colors.ink} />} title="Reschedule next check" detail="Move it back one cycle if the timing doesn't work" onPress={() => setDialog("skip")} />
                  <Row icon={<RefreshCcw size={20} color={colors.ink} />} title="Change membership" detail="Switch tier, focus area or pets" onPress={() => router.push(`/plans?current=${plan.id}` as Href)} />
                  <Row icon={<CreditCard size={20} color={colors.ink} />} title="Payment method" detail={`${sub.card}. Opens Stripe's billing page`} />
                </View>
              </>
            ) : null}

            <T weight="bold" size={14.5} style={{ marginTop: 4 }}>
              Health checks
            </T>
            {history.length ? (
              history.map((h) => (
                <View key={h.label} style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, backgroundColor: "#FFFFFF", padding: 16, ...shadow.card }}>
                  <View style={{ flex: 1 }}>
                    <T weight="semibold" size={15} numberOfLines={1}>
                      {h.label}
                    </T>
                    <T size={13} color={colors.body}>{`${h.status === "Results ready" ? "Checked" : "Started"} ${fmtDate(h.date)}`}</T>
                  </View>
                  <Chip tone={h.status === "Results ready" ? "green" : "amber"} label={h.status} />
                </View>
              ))
            ) : (
              <Panel style={{ padding: 16, borderRadius: 16 }}>
                <T size={14} color={colors.body}>
                  Your first health check will show here once it ships.
                </T>
              </Panel>
            )}

            {!canceled ? (
              <Pressable accessibilityRole="button" onPress={() => setDialog("cancel")} style={{ paddingVertical: 12, alignItems: "center" }}>
                <T weight="medium" size={14} color={colors.danger}>
                  Cancel membership
                </T>
              </Pressable>
            ) : null}
          </>
        )}
      </Screen>

      <Modal visible={dialog !== null} transparent animationType="slide" onRequestClose={() => setDialog(null)}>
        <Pressable accessibilityLabel="Close" onPress={() => setDialog(null)} style={{ flex: 1, backgroundColor: "rgba(25,36,43,0.4)" }} />
        <View style={{ backgroundColor: colors.canvas, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: insets.bottom + 20 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={() => setDialog(null)} style={{ position: "absolute", right: 16, top: 16, zIndex: 1 }}>
            <X size={22} color={colors.ink} />
          </Pressable>
          {dialog === "skip" ? (
            <>
              <Display size={25} style={{ paddingRight: 32 }}>{`Move the ${fmtDate(nextDate)} check?`}</Display>
              <T size={14.5} color={colors.body} style={{ marginTop: 8 }}>
                {`Your next health check would ship on ${fmtDate(addMonths(nextDate, plan.months))} instead. Everything else in your membership carries on as usual.`}
              </T>
              <View style={{ marginTop: 20, gap: 8 }}>
                <Pill
                  label="Move my check"
                  onPress={() => {
                    setNextDate(addMonths(nextDate, plan.months));
                    setSkipped(true);
                    setDialog(null);
                  }}
                />
                <Pressable accessibilityRole="button" onPress={() => setDialog(null)} style={{ height: 48, alignItems: "center", justifyContent: "center" }}>
                  <T weight="semibold" size={15}>
                    Keep the date
                  </T>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Display size={25}>Before you go</Display>
              <T size={14.5} color={colors.body} style={{ marginTop: 8 }}>
                Need a break instead? You can move your next health check and keep your timeline, care plan and member pricing.
              </T>
              <T weight="semibold" size={14} style={{ marginTop: 16 }}>
                {"What's the main reason? (optional)"}
              </T>
              <View style={{ gap: 6, marginTop: 8 }}>
                {REASONS.map((r) => (
                  <Pressable
                    key={r}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: reason === r }}
                    onPress={() => setReason(r)}
                    style={{ height: 44, borderRadius: 12, borderWidth: 1, borderColor: reason === r ? colors.ink : colors.line, backgroundColor: "#FFFFFF", justifyContent: "center", paddingHorizontal: 12 }}
                  >
                    <T weight={reason === r ? "semibold" : "regular"} size={14}>
                      {r}
                    </T>
                  </Pressable>
                ))}
              </View>
              <View style={{ marginTop: 20, gap: 8 }}>
                <Pill label="Move my next check instead" onPress={() => setDialog("skip")} />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setCanceled(true);
                    setDialog(null);
                  }}
                  style={{ height: 48, borderRadius: 999, borderWidth: 1, borderColor: colors.dangerLine, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" }}
                >
                  <T weight="semibold" size={15} color={colors.danger}>
                    Cancel membership
                  </T>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </Modal>
    </MockGate>
  );
}
