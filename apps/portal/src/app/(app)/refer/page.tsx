import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getPortalHome } from "@petwealth/api";
import { Screen } from "@/components/brand";
import { INVITES, REFERRAL, referralCode } from "@/components/revenue/data";
import { SharePanel } from "@/components/revenue/share-panel";
import { Eyebrow, MockBanner, PageHeader } from "@/components/revenue/ui";
import { requireCustomer } from "@/lib/auth";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Refer a friend" };

const STEPS = [
  ["Share your link", "Send it by text, email or anywhere you like."],
  ["They save 20%", "Your friend gets 20% off their first order."],
  ["You save 20%", "Once their order ships, 20% off your next order is yours."],
] as const;

export default async function ReferPage() {
  requireMockups();
  const ctx = await requireCustomer({ next: "/refer" });
  const home = await getPortalHome(ctx);
  const code = referralCode(home.profile.firstName);
  const earned = INVITES.filter((i) => i.status === "earned").length;
  const pending = INVITES.filter((i) => i.status === "pending").length;

  return (
    <>
      <MockBanner />
      <Screen size="wide">
        <PageHeader title="Refer a friend" />
        {/* Phones: offer, share, invites, how it works. Desktop: offer and how it works left, share column right. */}
        <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start lg:gap-6 lg:space-y-0">
          <div className="lg:col-start-1 lg:row-start-1">
            <section className="overflow-hidden rounded-[24px] p-6 text-white lg:p-10" style={{ background: "linear-gradient(180deg, #19242B 0%, #143E4A 100%)" }}>
              <Eyebrow light>Refer a friend</Eyebrow>
              <h2 className="mt-3 font-display text-[34px] leading-[40px] tracking-[-0.03em] lg:text-[48px] lg:leading-[54px]">
                Give 20%. <em className="block text-[#CAB3FF] sm:inline">Get 20%.</em>
              </h2>
              <p className="mt-3 max-w-md text-[15px] leading-[23px] text-white/80">
                Know a pet parent who&apos;d want answers too? Share Petwealth and you both save on at-home health testing.
              </p>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-[18px] border border-white/15 bg-white/[0.06] p-4">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-white/60">Your friend gets</p>
                  <p className="mt-1.5 whitespace-nowrap text-[24px] font-semibold leading-none text-[#CAB3FF]">20% off</p>
                  <p className="mt-1.5 text-[13px] text-white/75">their first order</p>
                </div>
                <div className="rounded-[18px] border border-white/15 bg-white/[0.06] p-4">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-white/60">You get</p>
                  <p className="mt-1.5 whitespace-nowrap text-[24px] font-semibold leading-none text-[#CAB3FF]">20% off</p>
                  <p className="mt-1.5 text-[13px] text-white/75">your next order</p>
                </div>
              </div>
            </section>
          </div>

          <div className="space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <SharePanel code={code} />
            <Link href={"/refer/invites" as never} className="flex items-center gap-3 rounded-[20px] bg-white p-5 shadow-[0_6px_14px_rgba(15,23,41,0.04)]">
              <span className="flex-1">
                <span className="block text-[16px] font-semibold text-[#19242B]">Your invites and rewards</span>
                <span className="mt-0.5 block text-[13.5px] text-[#4A5565]">
                  {INVITES.length} invited · {earned} reward earned · {pending} pending
                </span>
              </span>
              <ChevronRight className="size-5 text-[#6F6963]" aria-hidden />
            </Link>
            <p className="px-1 text-[12px] leading-[18px] text-[#6F6A64]">
              Your friend&apos;s 20% applies to their first order. Your 20% unlocks {REFERRAL.trigger} and applies to your next order, including a subscription
              shipment. Full terms to be confirmed before launch.
            </p>
          </div>

          <div className="lg:col-start-1 lg:row-start-2">
            <section className="rounded-[24px] bg-[#F3ECE3] p-5 lg:p-6">
              <h2 className="text-[17px] font-semibold text-[#19242B]">How it works</h2>
              <ol className="mt-4 space-y-4">
                {STEPS.map(([title, body], i) => (
                  <li key={title} className="flex gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white font-display text-[17px] text-[#19242B]">{i + 1}</span>
                    <span>
                      <span className="block text-[15px] font-semibold text-[#19242B]">{title}</span>
                      <span className="block text-[14px] leading-5 text-[#4A5565]">{body}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </div>
      </Screen>
    </>
  );
}
