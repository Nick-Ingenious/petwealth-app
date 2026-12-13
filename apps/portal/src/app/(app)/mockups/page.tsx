import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Screen } from "@/components/brand";
import { PageHeader, Ph } from "@/components/revenue/ui";
import { requireCustomer } from "@/lib/auth";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Revenue mockups" };

const GROUPS: { title: string; items: [string, string, string][] }[] = [
  {
    title: "Redesign (v2)",
    items: [
      ["Home", "/v2", "Pet hero, latest result, next scheduled test, one-off tests, refer"],
      ["Home: pet without membership", "/v2?pet=miso", "Membership card in place of the year"],
      ["Results", "/v2/results", "All results, filter by pet"],
      ["Results, before the first test", "/v2/results?empty=1", "Order a kit or register one"],
      ["Result: 2 findings", "/v2/results/kaia-oral", "Detected, not detected, what it means, next steps, share, PDF"],
      ["Result: all clear", "/v2/results/kaia-fecal", "Nothing detected"],
      ["Result: 1 finding on a big panel", "/v2/results/miso-fecal", "Giardia on a 27-pathogen fecal panel, Essentials recheck card"],
      ["Result: on the way", "/v2/results/miso-oral", "Sample in the lab, Essentials upsell"],
      ["Register a kit", "/v2/register", "Scan the tube or type the kit ID"],
      ["Register: kit found", "/v2/register?kit=FRES-001-937", "Kit recognized, pick the pet, register"],
      ["Register: ID not found", "/v2/register?kit=ABCD-123", "Error state for a mistyped ID"],
      ["Kit registered", "/v2/register/done?kit=FRES-001-937&pet=kaia", "What happens next, and how to collect"],
      ["Add a pet", "/v2/pets/new", "Photo, name, species, breed, birthday, weight, sex, spayed or neutered"],
      ["Edit a pet", "/v2/pets/kaia", "Change the photo and details, from Profile"],
      ["Edit a pet with no photo", "/v2/pets/miso", "Add a photo, or keep the breed picture"],
      ["Add a pet from a kit", "/v2/pets/new?kit=FRES-001-937", "Species set by the kit, then back to registering"],
      ["Kit: collect", "/v2/kits/FRES-001-937?pet=kaia", "Illustrated collection steps"],
      ["Kit: pack the mailer", "/v2/kits/FRES-001-937?step=pack&pet=kaia", "After collecting: pack, then get the FedEx code"],
      ["Kit: ship with a QR code", "/v2/kits/FRES-001-937?step=ship&pet=kaia", "Show the code at a FedEx counter, free pickup"],
      ["Kit: ship with a printed label", "/v2/kits/FRES-001-937?step=ship&label=pdf&pet=kaia", "Prepaid return label to print"],
      ["Kit: on its way", "/v2/kits/FRES-001-937?step=shipped&pet=kaia", "FedEx tracking until results"],
      ["Plan", "/v2/plan", "Health journey, action plan, brushing streak"],
      ["Log an irregular poop", "/v2/log/poop", "What it looked like, when, what they ate; vet prompt for blood, worms or straining"],
      ["Breeder: results for 30 dogs", "/v2/results?account=breeder", "Many pets: one picker with search and litters; counts, then who needs a look"],
      ["Log bleeding gums", "/v2/log/gums", "Short log from Home: when, a note, a photo; vet prompt and the oral test"],
      ["Health log", "/v2/log", "Everything logged for a pet, newest first"],
      ["Plan, no membership yet", "/v2/plan?pet=miso", "The same journey, locked, with what membership adds"],
      ["Ask", "/v2/ask", "Questions about results and care"],
      ["Profile", "/v2/profile", "Pets, membership, orders, refer, account"],
      ["Membership: Complete", "/v2/membership", "$349 a year: Complete Health Kit, then a follow-up test"],
      ["Membership: Essentials", "/v2/membership?plan=essentials&pet=miso", "$199 a year: two single tests"],
      ["My membership", "/v2/membership/manage?welcome=1", "After joining: year, what's included, billing, cancel"],
      ["Refer a friend", "/v2/refer", "Give $30, get $30"],
      ["Shop tests", "/v2/shop", "Buy any test without a membership"],
      ["Shop: oral test", "/v2/shop/oral?pet=kaia", "One-time purchase or Essentials, save $59"],
      ["Shop: Complete Health Kit", "/v2/shop/complete", "One-time or Complete membership, save $79"],
      ["Notification settings", "/v2/notifications", "Log check-in reminders, nudge to finish a kit within 90 days"],
      ["Nudges", "/v2/nudges", "Lock-screen preview of push copy"],
    ],
  },
  {
    title: "Entry points",
    items: [
      ["Home", "/", "Membership strip above your tests, membership and refer slides in the hero (phones), cards under Recommendations, menu rows"],
      ["Results (released)", "/", "Open any completed test: membership and referral cards under Next recommended test"],
    ],
  },
  {
    title: "Refer a friend",
    items: [
      ["Refer a friend", "/refer", "Offer, personal link and code, share sheet, text, email"],
      ["Your invites", "/refer/invites", "Invite statuses and earned rewards"],
    ],
  },
  {
    title: "Membership",
    items: [
      ["Membership", "/plans", "What membership includes, then Essential, Complete and Household"],
      ["Details: Essential", "/plans/quarterly", "Pet and focus test, monthly summary"],
      ["Details: Household", "/plans/multi-pet", "Choose 2 to 4 pets"],
      ["Join (checkout handoff)", "/plans/complete/checkout?pets=luna", "Stripe Checkout or Payment Element (toggle)"],
      ["My membership", "/subscription", "Next health check, benefits, reschedule, change, payment, cancel"],
      ["Just joined", "/subscription?welcome=complete", "After checkout"],
      ["Not a member yet", "/subscription?state=none", "Empty state"],
      ["Change membership", "/plans?current=complete", "Tiers with the current one marked"],
    ],
  },
];

export default async function MockupsIndex() {
  requireMockups();
  await requireCustomer({ next: "/mockups" });
  return (
    <Screen size="medium">
      <PageHeader title="Revenue mockups" />
      <p className="text-[14.5px] leading-[22px] text-[#4A5565]">
        Clickable mockups for review. Nothing is saved or charged, and the pets, invites and membership are sample data. Referral reward: $30 for both sides.
        The older membership mockups show prices as <Ph /> until they&apos;re approved. The v2 redesign uses the proposed annual prices ($349 Complete, $199 Essentials), pending Anya&apos;s sign-off.
      </p>
      {GROUPS.map((g) => (
        <section key={g.title} className="mt-6">
          <h2 className="mb-3 text-[14.5px] font-bold text-[#19242B]">{g.title}</h2>
          <ul className="space-y-2">
            {g.items.map(([label, href, note]) => (
              <li key={label}>
                <Link href={href as never} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_6px_14px_rgba(15,23,41,0.04)]">
                  <span className="flex-1">
                    <span className="block text-[15px] font-semibold text-[#19242B]">{label}</span>
                    <span className="block text-[13px] text-[#4A5565]">{note}</span>
                  </span>
                  <ChevronRight className="size-5 text-[#6F6963]" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Screen>
  );
}
