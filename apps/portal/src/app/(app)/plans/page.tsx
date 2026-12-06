import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Screen } from "@/components/brand";
import { MEMBERSHIP, PLANS, RESULTS_FOOTNOTE, planById } from "@/components/revenue/data";
import { CheckList, Eyebrow, MemberBenefits, MockBanner, PageHeader, Ph } from "@/components/revenue/ui";
import { requireCustomer } from "@/lib/auth";
import { requireMockups } from "@/lib/mockups";
import { cn } from "@petwealth/ui";

export const metadata = { title: "Membership" };

export default async function PlansPage({ searchParams }: { searchParams: Promise<{ current?: string; test?: string }> }) {
  requireMockups();
  await requireCustomer({ next: "/plans" });
  const { current, test } = await searchParams;
  const currentPlan = planById(current);

  return (
    <>
      <MockBanner />
      <Screen size="wide">
        <PageHeader title={currentPlan ? "Change membership" : "Membership"} back={currentPlan ? "/subscription" : "/"} />

        <section className="overflow-hidden rounded-[24px] bg-[#F3ECE3] p-6 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-center lg:gap-10 lg:p-10">
          <div>
            <Eyebrow>{MEMBERSHIP.name}</Eyebrow>
            <h2 className="mt-3 font-display text-[32px] leading-[38px] tracking-[-0.03em] text-[#19242B] lg:text-[44px] lg:leading-[50px]">
              Stay ahead of <em className="text-[#0E4655]">your pet&apos;s health.</em>
            </h2>
            <p className="mt-3 max-w-lg text-[15px] leading-[23px] text-[#4A5565]">{MEMBERSHIP.intro}</p>
            <Image src="/home/explore-box.png" alt="" width={1100} height={733} className="mt-4 hidden h-44 w-auto object-contain lg:block" />
          </div>
          <div className="mt-6 rounded-[20px] bg-white p-5 lg:mt-0">
            <p className="mb-4 text-[12px] font-bold uppercase tracking-[0.1em] text-[#6F6A64]">Every membership includes</p>
            <MemberBenefits />
          </div>
        </section>

        <h2 className="mb-4 mt-8 text-[17px] font-semibold text-[#19242B]">{currentPlan ? "Switch membership" : "Choose your membership"}</h2>
        <ul className="grid gap-4 lg:grid-cols-3">
          {PLANS.map((p) => {
            const isCurrent = currentPlan?.id === p.id;
            const href = `/plans/${p.id}${test ? `?test=${test}` : ""}`;
            return (
              <li key={p.id} className={cn("relative flex flex-col rounded-[24px] bg-white p-5 shadow-[0_6px_14px_rgba(15,23,41,0.04)]", isCurrent && "ring-2 ring-[#19242B]")}>
                {p.tag || isCurrent ? (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[#0E4655] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-white">
                    {isCurrent ? "Your membership" : p.tag}
                  </span>
                ) : null}
                <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6F6A64]">{p.cadence}</p>
                <h3 className="mt-1 text-[22px] font-semibold text-[#19242B]">{p.name}</h3>
                <p className="mt-1 text-[14px] text-[#4A5565]">{p.summary}</p>
                <div className="mt-4 flex items-end gap-2">
                  <span className="text-[24px] font-semibold text-[#19242B]">
                    <Ph />
                  </span>
                  <span className="pb-1 text-[13.5px] text-[#4A5565]">
                    {p.multiPet ? "per pet, " : ""}
                    {MEMBERSHIP.billing}
                  </span>
                </div>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-[#4A5565]">
                  <span className="rounded-full bg-[#CAB3FF] px-2.5 py-0.5 text-[12px] font-bold text-[#19242B]">
                    Save <Ph /> a year
                  </span>
                  Testing alone is {p.kit === "single" ? "up to " : ""}${p.testingValue} a year
                </p>
                <CheckList className="mt-5 flex-1" items={p.includes} />
                {isCurrent ? (
                  <span className="mt-6 flex h-12 items-center justify-center rounded-full border border-[#E7DFD4] text-[15px] font-semibold text-[#6F6A64]">Your membership</span>
                ) : (
                  <Link href={href as never} className="mt-6 flex h-12 items-center justify-center gap-2 rounded-full bg-[#19242B] text-[15px] font-semibold text-white">
                    {currentPlan ? `Switch to ${p.name}` : `Choose ${p.name}`} <ArrowRight className="size-4" aria-hidden />
                  </Link>
                )}
              </li>
            );
          })}
        </ul>

        <p className="mt-6 text-center text-[13px] text-[#4A5565]">{MEMBERSHIP.cancelAnytime} Free shipping and a prepaid return label on every check.</p>
        <p className="mt-1 text-center text-[12px] text-[#6F6A64]">{RESULTS_FOOTNOTE} Prices marked <Ph /> are placeholders until pricing is approved.</p>
      </Screen>
    </>
  );
}
