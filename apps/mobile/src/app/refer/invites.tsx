import { View } from "react-native";
import { router, type Href } from "expo-router";
import { Gift } from "lucide-react-native";
import { Display, Header, Screen, T } from "@/components/ui";
import { INVITES, INVITE_STATUS, type InviteStatus } from "@/components/revenue/data";
import { Chip, MockBanner, MockGate, Panel, Pill } from "@/components/revenue/ui";
import { colors, shadow } from "@/lib/theme";

export default function InvitesScreen() {
  const count = (s: InviteStatus) => INVITES.filter((i) => i.status === s).length;
  const stats = [
    { n: INVITES.length, label: "Invited" },
    { n: count("joined") + count("pending") + count("earned"), label: "Signed up" },
    { n: count("earned"), label: "Rewards earned" },
  ];

  return (
    <MockGate>
      <Screen
        header={
          <>
            <MockBanner />
            <Header title="Your invites" />
          </>
        }
        contentStyle={{ gap: 16 }}
      >
        <View style={{ flexDirection: "row", gap: 10 }}>
          {stats.map((s) => (
            <Panel key={s.label} style={{ flex: 1, padding: 16, borderRadius: 18, alignItems: "center" }}>
              <Display size={30}>{String(s.n)}</Display>
              <T weight="medium" size={12.5} color={colors.body} style={{ marginTop: 4, textAlign: "center" }}>
                {s.label}
              </T>
            </Panel>
          ))}
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, backgroundColor: colors.lilac100, padding: 16 }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" }}>
            <Gift size={20} color={colors.violet} />
          </View>
          <View style={{ flex: 1 }}>
            <T weight="semibold" size={15}>
              20% off your next order is ready
            </T>
            <T size={13} color={colors.body}>
              Applied automatically at checkout or on your next subscription shipment.
            </T>
          </View>
        </View>

        <T weight="bold" size={14.5} style={{ marginTop: 4 }}>
          Invites
        </T>
        <View style={{ gap: 8 }}>
          {INVITES.map((i) => {
            const s = INVITE_STATUS[i.status];
            return (
              <View key={i.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, backgroundColor: "#FFFFFF", padding: 16, ...shadow.card }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.stone, alignItems: "center", justifyContent: "center" }}>
                  <T weight="bold" size={15}>
                    {i.name.slice(0, 1).toUpperCase()}
                  </T>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <T weight="bold" size={15} color={colors.inkSoft} numberOfLines={1} style={{ flexShrink: 1 }}>
                      {i.name}
                    </T>
                    <Chip tone={s.tone} label={s.label} />
                  </View>
                  <T size={13} color={colors.body} numberOfLines={2} style={{ marginTop: 2 }}>
                    {i.via} · {i.sent} · {s.detail}
                  </T>
                </View>
              </View>
            );
          })}
        </View>

        <View style={{ marginTop: 8 }}>
          <Pill label="Invite more friends" onPress={() => router.push("/refer" as Href)} />
        </View>
      </Screen>
    </MockGate>
  );
}
