import Link from "next/link";
import { notFound } from "next/navigation";
import { Gift, MapPin } from "lucide-react";
import { Screen } from "@/components/brand";
import { MEMBERSHIP, MOCK_PETS, kitLabel, planById, type TestPanel } from "@/components/revenue/data";
import { CheckoutHandoff } from "@/components/revenue/checkout";
import { MockBanner, PageHeader, Ph } from "@/components/revenue/ui";
import { requireCustomer } from "@/lib/auth";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Join" };

export default async function CheckoutPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pets?: string; test?: string }> }) {
  requireMockups();
  const { id } = await params;
  await requireCustomer({ next: `/plans/${id}/checkout` });
  const plan = planById(id);
  if (!plan) notFound();
  const sp = await searchParams;
  const ids = (sp.pets ?? "luna").split(",");
  const pets = MOCK_PETS.filter((p) => ids.includes(p.id));
  const test = (["fecal", "oral", "respiratory"].includes(sp.test ?? "") ? sp.test : "fecal") as TestPanel;

  return (
    <>
      <MockBanner />
      <Screen size="wide">
        <PageHeader title="Join" back={`/plans/${plan.id}`} />
        <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start lg:gap-6 lg:space-y-0">
          <div className="space-y-4">
            <section className="rounded-[24px] bg-white p-5 shadow-[0_6px_14px_rgba(15,23,41,0.04)]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6F6A64]">{MEMBERSHIP.name}</p>
                  <h2 className="mt-1 text-[20px] font-semibold text-[#19242B]">{plan.name} membership</h2>
                  <p className="mt-0.5 text-[13.5px] text-[#4A5565]">{plan.cadence}</p>
                </div>
                <Link href={`/plans/${plan.id}` as never} className="text-[14px] font-semibold text-[#19242B] underline underline-offset-2">
                  Edit
                </Link>
              </div>
              <ul className="mt-4 space-y-2 text-[14px]">
                {pets.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3">
                    <span className="text-[#4A5565]">
                      {p.name}: {kitLabel(plan, p.species, test)} to start
                    </span>
                    <span className="text-[#19242B]">Included</span>
                  </li>
                ))}
                <li className="flex justify-between gap-3">
                  <span className="text-[#4A5565]">Shipping and prepaid return label</span>
                  <span className="text-[#19242B]">Free</span>
                </li>
                <li className="flex justify-between gap-3">
                  <span className="text-[#4A5565]">Tax</span>
                  <span className="text-[#4A5565]">Calculated by Stripe</span>
                </li>
              </ul>
              <div className="mt-3 flex items-end justify-between border-t border-[#EDE7DE] pt-3">
                <span className="text-[15px] font-semibold text-[#19242B]">First month, due today</span>
                <span className="text-[22px] font-semibold text-[#19242B]">
                  <Ph />
                </span>
              </div>
              <p className="mt-1 text-[13px] text-[#4A5565]">
                Then <Ph /> a month. Your first health check ships when you join.
              </p>
            </section>

            <section className="flex items-center gap-3 rounded-[20px] bg-[#EFEAFE] p-4">
              <Gift className="size-5 shrink-0 text-[#5B3FA8]" aria-hidden />
              <p className="flex-1 text-[14px] text-[#19242B]">
                <span className="font-semibold">Your referral reward applies.</span> 20% off your first month.
              </p>
            </section>

            <section className="flex items-center gap-3 rounded-[20px] bg-white p-4 shadow-[0_6px_14px_rgba(15,23,41,0.04)]">
              <MapPin className="size-5 shrink-0 text-[#19242B]" aria-hidden />
              <span className="flex-1">
                <span className="block text-[15px] font-semibold text-[#19242B]">Ships to</span>
                <span className="block text-[13.5px] text-[#4A5565]">Your address on file</span>
              </span>
              <Link href={"/my-information" as never} className="text-[14px] font-semibold text-[#19242B] underline underline-offset-2">
                Change
              </Link>
            </section>
          </div>
          <CheckoutHandoff planId={plan.id} />
        </div>
      </Screen>
    </>
  );
}
