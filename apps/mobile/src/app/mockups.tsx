import { Pressable, View } from "react-native";
import { router, type Href } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { Header, Screen, T } from "@/components/ui";
import { MockGate, Ph } from "@/components/revenue/ui";
import { colors, shadow } from "@/lib/theme";

const GROUPS: { title: string; items: [string, string, string][] }[] = [
  {
    title: "Redesign (v2)",
    items: [
      ["Home", "/v2", "Mochi (member): photo hero, latest result, next scheduled test, shop, refer"],
      ["Home: Miso", "/v2?pet=miso", "A pet without a membership: upsell card in place of the year"],
      ["Results", "/v2/results", "Every result, filter by pet"],
      ["Results, before the first test", "/v2/results?empty=1", "Order a kit or register one"],
      ["Result: Mochi oral", "/v2/results/kaia-oral", "2 findings to review, next steps, follow-up included"],
      ["Result: Mochi fecal", "/v2/results/kaia-fecal", "All clear"],
      ["Result: Miso oral", "/v2/results/miso-oral", "Processing: results on the way"],
      ["Result: 1 finding on a big panel", "/v2/results/miso-fecal", "Giardia on a 27-pathogen fecal panel, Essentials recheck card (not a member)"],
      ["Register a kit", "/v2/register", "Scan the tube or type the kit ID (try ABCD-123 for the error)"],
      ["Register: kit found", "/v2/register?kit=FRES-001-937", "Kit recognized, pick the pet, register"],
      ["Kit registered", "/v2/register/done?kit=FRES-001-937&pet=kaia", "What happens next, and how to collect"],
      ["Add a pet", "/v2/pets/new", "Photo, name, species, breed, birthday, weight, sex, spayed or neutered"],
      ["Edit a pet", "/v2/pets/kaia", "Change the photo and details, from Profile"],
      ["Edit a pet with no photo", "/v2/pets/miso", "Add a photo, or keep the breed picture"],
      ["Add a pet from a kit", "/v2/pets/new?kit=FRES-001-937", "Species set by the kit, then back to registering"],
      ["Kit: pack the mailer", "/v2/kits/FRES-001-937?step=pack&pet=kaia", "After collecting: pack, then get the FedEx code"],
      ["Kit: ship with a QR code", "/v2/kits/FRES-001-937?step=ship&pet=kaia", "FedEx QR code, printed label option, free pickup"],
      ["Kit: on its way", "/v2/kits/FRES-001-937?step=shipped&pet=kaia", "FedEx tracking until results"],
      ["Plan", "/v2/plan", "Health journey: winding timeline, action plan, brushing streak"],
      ["Log an irregular poop", "/v2/log/poop", "What it looked like, when, what they ate; vet prompt for blood, worms or straining"],
      ["Breeder: results for 30 dogs", "/v2/results?account=breeder", "Many pets: one picker with search and litters; counts, then who needs a look"],
      ["Log bleeding gums", "/v2/log/gums", "Short log from Home: when, a note, a photo; vet prompt and the oral test"],
      ["Health log", "/v2/log", "Everything logged for a pet, newest first"],
      ["Plan, no membership yet", "/v2/plan?pet=miso", "The same journey, locked, with what membership adds"],
      ["Ask", "/v2/ask", "Questions for the care team (sample thread, not wired)"],
      ["Profile", "/v2/profile", "Pets, membership, orders, refer, shop, notifications"],
      ["Membership", "/v2/membership", "Paywall: Complete $349 / Essentials $219 per pet per year"],
      ["Membership: Essentials", "/v2/membership?plan=essentials&pet=miso", "Paywall opened on Essentials for Miso"],
      ["Manage membership", "/v2/membership/manage", "Plan, renewal, year progress, month 6 test, billing"],
      ["Manage: just joined", "/v2/membership/manage?welcome=1", "Welcome state after joining"],
      ["Give $30, get $30", "/v2/refer", "Rewards, link, text a friend, friends list"],
      ["Shop tests", "/v2/shop", "One-off tests without membership, Essentials upsell"],
      ["Shop: Oral Health Kit", "/v2/shop/oral", "One-time or with membership, what's tested, how it works"],
      ["Notification settings", "/v2/notifications", "Log check-in reminders, nudge to finish a kit within 90 days"],
      ["Nudges", "/v2/nudges", "Lock-screen preview of push copy"],
    ],
  },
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
          {"Clickable mockups for review. Nothing is saved or charged; pets, invites and the membership are sample data. Referral reward: $30 for both sides. Membership prices show as "}
          <Ph size={14.5} />
          {" until approved (the v2 redesign uses the proposed $349 and $219 a year, pending Anya's sign-off). Open a released result to see the membership and referral cards under Next recommended test."}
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
