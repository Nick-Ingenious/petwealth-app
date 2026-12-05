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
      ["Home", "/", "Plan and referral cards under Recommendations"],
      ["Account menu", "/account", "My Subscription and Refer a Friend rows"],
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
    title: "Subscriptions",
    items: [
      ["Plans", "/plans", "Quarterly Test, Complete Health, Multi-Pet"],
      ["Plan details: Quarterly", "/plans/quarterly", "Pet and test choice, per-shipment summary"],
      ["Plan details: Multi-Pet", "/plans/multi-pet", "Choose 2 to 4 pets"],
      ["Checkout handoff", "/plans/checkout?id=complete&pets=luna", "Payment Sheet or Stripe Checkout (toggle)"],
      ["My subscription", "/subscription", "Next shipment, skip, change plan, cancel"],
      ["Just subscribed", "/subscription?welcome=complete", "After checkout"],
      ["No plan yet", "/subscription?state=none", "Empty state"],
      ["Change plan", "/plans?current=complete", "Plans with the current one marked"],
    ],
  },
];

export default function MockupsScreen() {
  return (
    <MockGate>
      <Screen header={<Header title="Revenue mockups" />} contentStyle={{ gap: 12 }}>
        <T size={14.5} color={colors.body}>
          {"Clickable mockups for review. Nothing is saved or charged; pets, invites and the subscription are sample data. Referral reward: 20% for both sides. Plan prices show as "}
          <Ph size={14.5} />
          {" until approved. Open a released result to see the cards under Next recommended test."}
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
