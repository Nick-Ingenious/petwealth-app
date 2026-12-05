import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Screen } from "@/components/brand";
import { PageHeader, Ph } from "@/components/revenue/ui";
import { requireCustomer } from "@/lib/auth";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Revenue mockups" };

const GROUPS: { title: string; items: [string, string, string][] }[] = [
  {
    title: "Entry points",
    items: [
      ["Home", "/", "Two new cards under Recommendations (sidebar on desktop), plus menu rows"],
      ["Results (released)", "/", "Open any completed test: plan and referral cards under Next recommended test"],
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
    title: "Subscriptions",
    items: [
      ["Plans", "/plans", "Quarterly Test, Complete Health, Multi-Pet"],
      ["Plan details: Quarterly", "/plans/quarterly", "Pet and test choice, per-shipment summary"],
      ["Plan details: Multi-Pet", "/plans/multi-pet", "Choose 2 to 4 pets"],
      ["Checkout handoff", "/plans/complete/checkout?pets=luna", "Stripe Checkout or Payment Element (toggle)"],
      ["My subscription", "/subscription", "Next shipment, skip, change plan, payment, cancel"],
      ["Just subscribed", "/subscription?welcome=complete", "After checkout"],
      ["No plan yet", "/subscription?state=none", "Empty state"],
      ["Change plan", "/plans?current=complete", "Plans with the current one marked"],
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
        Clickable mockups for review. Nothing is saved or charged, and the pets, invites and subscription are sample data. Referral reward: 20% for both sides.
        Plan prices show as <Ph /> until they&apos;re approved.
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
