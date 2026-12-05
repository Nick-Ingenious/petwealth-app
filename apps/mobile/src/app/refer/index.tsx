import { Linking, Pressable, Share, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Mail, MessageSquare, Share2 } from "lucide-react-native";
import { Display, Header, Screen, T } from "@/components/ui";
import { INVITES, REFERRAL, referralCode } from "@/components/revenue/data";
import { Eyebrow, MockBanner, MockGate, Panel, darkGradient } from "@/components/revenue/ui";
import { keys, useApi, type Home } from "@/lib/api";
import { colors, fonts } from "@/lib/theme";

const STEPS = [
  ["Share your link", "Send it by text, email or anywhere you like."],
  ["They save 20%", "Your friend gets 20% off their first order."],
  ["You save 20%", "Once their order ships, 20% off your next order is yours."],
] as const;

function Reward({ who, what }: { who: string; what: string }) {
  return (
    <View style={{ flex: 1, borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", backgroundColor: "rgba(255,255,255,0.06)", padding: 16 }}>
      <T weight="semibold" size={11} color="rgba(255,255,255,0.6)" style={{ letterSpacing: 1, textTransform: "uppercase" }}>
        {who}
      </T>
      <T weight="semibold" size={24} color={colors.lilac} numberOfLines={1} style={{ marginTop: 6 }}>
        20% off
      </T>
      <T size={13} color="rgba(255,255,255,0.75)" style={{ marginTop: 4 }}>
        {what}
      </T>
    </View>
  );
}

export default function ReferScreen() {
  const api = useApi();
  const home = useQuery({ queryKey: keys.home, queryFn: () => api.get<Home>("home") });
  const code = referralCode(home.data?.profile.firstName);
  const link = `${REFERRAL.linkBase}${code}`;
  const body = REFERRAL.shareBody(link);
  const earned = INVITES.filter((i) => i.status === "earned").length;
  const pending = INVITES.filter((i) => i.status === "pending").length;

  const action = (icon: React.ReactNode, label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flex: 1, height: 72, borderRadius: 16, backgroundColor: colors.shortcut, alignItems: "center", justifyContent: "center", gap: 6 }}>
      {icon}
      <T weight="semibold" size={13}>
        {label}
      </T>
    </Pressable>
  );

  return (
    <MockGate>
      <Screen
        header={
          <>
            <MockBanner />
            <Header title="Refer a friend" />
          </>
        }
        contentStyle={{ gap: 16 }}
      >
        <LinearGradient colors={darkGradient} style={{ borderRadius: 24, padding: 24 }}>
          <Eyebrow light>Refer a friend</Eyebrow>
          <Display size={34} color="#FFFFFF" style={{ marginTop: 12 }}>
            {"Give 20%. "}
            <Display size={34} color={colors.lilac} style={{ fontStyle: "italic" }}>
              Get 20%.
            </Display>
          </Display>
          <T size={15} color="rgba(255,255,255,0.8)" style={{ marginTop: 10 }}>
            {"Know a pet parent who'd want answers too? Share Petwealth and you both save on at-home health testing."}
          </T>
          <View style={{ flexDirection: "row", gap: 12, marginTop: 20 }}>
            <Reward who="Your friend gets" what="their first order" />
            <Reward who="You get" what="your next order" />
          </View>
        </LinearGradient>

        <Panel>
          <T weight="semibold" size={17}>
            Your personal link
          </T>
          <View style={{ marginTop: 12, height: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.field, backgroundColor: colors.canvas, paddingHorizontal: 16, justifyContent: "center" }}>
            <T weight="medium" size={15} selectable numberOfLines={1}>
              {link}
            </T>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
            <T size={13.5} color={colors.body}>
              Or share your code
            </T>
            <View style={{ borderRadius: 999, borderWidth: 1.5, borderStyle: "dashed", borderColor: "#B89FFF", backgroundColor: colors.lilac100, paddingHorizontal: 12, paddingVertical: 4 }}>
              <T weight="bold" size={13} color={colors.violet} selectable style={{ letterSpacing: 1 }}>
                {code}
              </T>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 20 }}>
            {action(<Share2 size={20} color={colors.ink} />, "Share", () => Share.share({ message: body, title: REFERRAL.shareSubject }))}
            {action(<MessageSquare size={20} color={colors.ink} />, "Text", () => Linking.openURL(`sms:&body=${encodeURIComponent(body)}`))}
            {action(<Mail size={20} color={colors.ink} />, "Email", () =>
              Linking.openURL(`mailto:?subject=${encodeURIComponent(REFERRAL.shareSubject)}&body=${encodeURIComponent(body)}`),
            )}
          </View>
          <T size={12.5} color={colors.muted} style={{ marginTop: 12 }}>
            The share sheet includes Copy, Messages, WhatsApp and more.
          </T>
        </Panel>

        <Pressable accessibilityRole="button" onPress={() => router.push("/refer/invites" as Href)}>
          <Panel style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T weight="semibold" size={16}>
                Your invites and rewards
              </T>
              <T size={13.5} color={colors.body} style={{ marginTop: 2 }}>
                {INVITES.length} invited · {earned} reward earned · {pending} pending
              </T>
            </View>
            <ChevronRight size={20} color="#6F6963" />
          </Panel>
        </Pressable>

        <View style={{ borderRadius: 24, backgroundColor: colors.stone, padding: 20 }}>
          <T weight="semibold" size={17}>
            How it works
          </T>
          <View style={{ gap: 16, marginTop: 16 }}>
            {STEPS.map(([title, text], i) => (
              <View key={title} style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" }}>
                  <T style={{ fontFamily: fonts.display, fontSize: 17, lineHeight: 22 }}>{i + 1}</T>
                </View>
                <View style={{ flex: 1 }}>
                  <T weight="semibold" size={15}>
                    {title}
                  </T>
                  <T size={14} color={colors.body}>
                    {text}
                  </T>
                </View>
              </View>
            ))}
          </View>
        </View>

        <T size={12} color={colors.muted}>
          {`Your friend's 20% applies to their first order. Your 20% unlocks ${REFERRAL.trigger} and applies to your next order, including a subscription shipment. Full terms to be confirmed before launch.`}
        </T>
      </Screen>
    </MockGate>
  );
}
