import Image from "next/image";
import Link from "next/link";
import { Screen } from "@/components/brand";
import { MOCK_PETS, addMonths, kitLabel, mockSubscription, planById } from "@/components/revenue/data";
import { SubscriptionManager } from "@/components/revenue/subscription-manager";
import { MockBanner, PageHeader } from "@/components/revenue/ui";
import { requireCustomer } from "@/lib/auth";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "My membership" };

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<{ welcome?: string; state?: string }> }) {
  requireMockups();
  await requireCustomer({ next: "/subscription" });
  const { welcome, state } = await searchParams;
  const sub = mockSubscription();
  const plan = planById(welcome) ?? sub.plan;
  const pets = plan.multiPet ? MOCK_PETS.slice(0, 2) : sub.pets;

  return (
    <>
      <MockBanner />
      <Screen size="medium">
        <PageHeader title="My membership" />
        {state === "none" ? (
          <section className="flex flex-col items-center rounded-[24px] bg-white px-5 py-8 text-center">
            <Image src="/home/explore-box.png" alt="" width={1100} height={733} className="h-40 w-auto object-contain" />
            <h2 className="mt-3 font-display text-[26px] leading-8 tracking-[-0.03em] text-[#19242B]">Not a member yet</h2>
            <p className="mt-2 max-w-sm text-[14.5px] leading-[21px] text-[#4A5565]">
              Membership keeps your pet&apos;s health on a routine: regular at-home health checks, a timeline of every result and next steps you can act on.
            </p>
            <Link href={"/plans" as never} className="mt-5 flex h-12 w-full max-w-xs items-center justify-center rounded-full bg-[#19242B] text-[15px] font-semibold text-white">
              Explore membership
            </Link>
          </section>
        ) : (
          <SubscriptionManager
            plan={plan}
            pets={pets}
            next={(welcome ? addMonths(new Date(), plan.months) : sub.next).toISOString()}
            started={(welcome ? new Date() : sub.started).toISOString()}
            card={sub.card}
            history={
              welcome
                ? pets.map((p) => ({ date: new Date().toISOString(), label: `${kitLabel(plan, p.species)} for ${p.name}`, status: "Being prepared" }))
                : sub.history.map((h) => ({ ...h, date: h.date.toISOString() }))
            }
            welcome={Boolean(welcome)}
          />
        )}
      </Screen>
    </>
  );
}
