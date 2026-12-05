import Image from "next/image";
import { notFound } from "next/navigation";
import { Screen, KitImage } from "@/components/brand";
import { MEMBERSHIP, RESULTS_FOOTNOTE, planById, type TestPanel } from "@/components/revenue/data";
import { PlanConfig } from "@/components/revenue/plan-config";
import { CheckList, Eyebrow, MemberBenefits, MockBanner, PageHeader } from "@/components/revenue/ui";
import { requireCustomer } from "@/lib/auth";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Membership details" };

const TESTS = ["fecal", "oral", "respiratory"] as const;

export default async function PlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ test?: string }> }) {
  requireMockups();
  const { id } = await params;
  await requireCustomer({ next: `/plans/${id}` });
  const plan = planById(id);
  if (!plan) notFound();
  const { test } = await searchParams;
  const initialTest = TESTS.includes(test as TestPanel) ? (test as TestPanel) : undefined;

  return (
    <>
      <MockBanner />
      <Screen size="wide">
        <PageHeader title={`${plan.name} membership`} back="/plans" />
        <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start lg:gap-6 lg:space-y-0">
          <div className="space-y-4">
            <section className="rounded-[24px] bg-[#F3ECE3] p-6 lg:p-8">
              <Eyebrow>{`${MEMBERSHIP.name}: ${plan.name}`}</Eyebrow>
              <h2 className="mt-3 font-display text-[30px] leading-[36px] tracking-[-0.03em] text-[#19242B] lg:text-[40px] lg:leading-[46px]">{plan.summary}.</h2>
              <p className="mt-3 text-[15px] leading-[23px] text-[#4A5565]">{plan.blurb}</p>
              <div className="mt-5">
                {plan.kit === "complete" ? (
                  <Image src="/home/explore-box.png" alt="Complete Health Kit" width={1100} height={733} className="mx-auto h-36 w-auto object-contain" />
                ) : (
                  <KitImage species="cat" panel={initialTest ?? "fecal"} className="mx-auto h-auto w-full max-w-[260px] object-contain" />
                )}
              </div>
            </section>
            <section className="rounded-[24px] bg-white p-5 shadow-[0_6px_14px_rgba(15,23,41,0.04)]">
              <h2 className="mb-4 text-[17px] font-semibold text-[#19242B]">What your membership includes</h2>
              <MemberBenefits />
            </section>
            <section className="rounded-[24px] bg-white p-5 shadow-[0_6px_14px_rgba(15,23,41,0.04)]">
              <h2 className="text-[17px] font-semibold text-[#19242B]">Testing included</h2>
              <p className="mb-4 mt-1 text-[13.5px] text-[#4A5565]">{plan.cadence}.</p>
              <CheckList items={plan.includes} />
              <p className="mt-4 text-[12px] text-[#6F6A64]">{RESULTS_FOOTNOTE}</p>
            </section>
          </div>
          <PlanConfig plan={plan} initialTest={initialTest} />
        </div>
      </Screen>
    </>
  );
}
