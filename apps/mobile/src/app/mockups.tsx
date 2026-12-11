import { Pressable, View } from "react-native";
import { router, type Href } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { Header, Screen, T } from "@/components/ui";
import { MockGate, Ph } from "@/components/revenue/ui";
import { colors, shadow } from "@/lib/theme";

const GROUPS: { title: string; items: [string, string, string][] }[] = [
  {
    title: "Entry points",
    items: [
      ["Home", "/", "Membership strip above your tests, membership and refer slides in the hero, cards under Recommendations"],
      ["Account menu", "/account", "My Membership and Refer a Friend rows"],
    ],
  },
  {
    title: "Refer a friend",
    items: [
      ["Refer a friend", "/refer", "Offer, link and code, share sheet, text, email"],
      ["Your invites", "/refer/invites", "Invite statuses and earned rewards"],
    ],
  },
  {
    title: "Membership",
    items: [
      ["Membership", "/plans", "What membership includes, then Essential, Complete and Household"],
      ["Details: Essential", "/plans/quarterly", "Pet and focus test, monthly summary"],
      ["Details: Household", "/plans/multi-pet", "Choose 2 to 4 pets"],
      ["Join (checkout handoff)", "/plans/checkout?id=complete&pets=luna", "Payment Sheet or Stripe Checkout (toggle)"],
      ["My membership", "/subscription", "Next health check, benefits, reschedule, change, payment, cancel"],
      ["Just joined", "/subscription?welcome=complete", "After checkout"],
      ["Not a member yet", "/subscription?state=none", "Empty state"],
      ["Change membership", "/plans?current=complete", "Tiers with the current one marked"],
    ],
  },
];

export default function MockupsScreen() {
  return (
    <MockGate>
      <Screen header={<Header title="Revenue mockups" />} contentStyle={{ gap: 12 }}>
        <T size={14.5} color={colors.body}>
          {"Clickable mockups for review. Nothing is saved or charged; pets, invites and the membership are sample data. Referral reward: 20% for both sides. Membership prices show as "}
          <Ph size={14.5} />
          {" until approved. Open a released result to see the membership and referral cards under Next recommended test."}
        </T>
        {GROUPS.map((g) => (
          <View key={g.title} style={{ gap: 8, marginTop: 8 }}>
            <T weight="bold" size={14.5}>
              {g.title}
            </T>
            {g.items.map(([label, href, note]) => (
              <Pressable
                key={label}
                accessibilityRole="link"
                onPress={() => router.push(href as Href)}
                style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, backgroundColor: "#FFFFFF", padding: 16, ...shadow.card }}
              >
                <View style={{ flex: 1 }}>
                  <T weight="semibold" size={15}>
                    {label}
                  </T>
                  <T size={13} color={colors.body}>
                    {note}
                  </T>
                </View>
                <ChevronRight size={20} color="#6F6963" />
              </Pressable>
            ))}
          </View>
        ))}
      </Screen>
    </MockGate>
  );
}
