import { Gift } from "lucide-react";
import { getReferralSummary, storeOptionsFromEnv } from "@petwealth/api";
import { REFERRAL_FRIEND_PERCENT, REFERRAL_HEADLINE, REFERRAL_HOW_IT_WORKS, REFERRAL_REWARD_CENTS, dollars } from "@petwealth/domain";
import { ReferralShare } from "@/components/v2/referral-share";
import { Back, Display, Eyebrow, SectionTitle, Shell } from "@/components/v2/ui";
import { requireAppV2 } from "@/lib/app-v2";

export const metadata = { title: "Refer a friend" };

const STATUS_COLOR = { rewarded: "text-[#1E7A48]", earned: "text-[#0E4655]", joined: "text-[#4A5565]" } as const;

function Reward({ who, amount, what }: { who: string; amount: string; what: string }) {
  return (
    <div className="flex-1 rounded-[20px] border border-white/15 bg-white/[0.06] p-4">
      <Eyebrow light className="text-[11.5px]">
        {who}
      </Eyebrow>
      <p className="mt-1.5 text-[26px] font-bold leading-8 text-[#CAB3FF]">{amount}</p>
      <p className="mt-0.5 text-[13.5px] text-white/80">{what}</p>
    </div>
  );
}

/** Refer a friend: the customer's code, sharing it, friends who used it and the $20 codes earned. Mirrors the app's v2/refer. */
export default async function V2Refer() {
  const ctx = await requireAppV2("/v2/refer");
  const r = await getReferralSummary(ctx, storeOptionsFromEnv());
  const [give, get] = REFERRAL_HEADLINE.split(", ");

  return (
    <Shell tab="account">
      <div className="mx-auto max-w-[560px]">
        <Back to="/account" />
        <Display className="mt-6 text-[44px] lg:text-[56px]">
          {give},
          <br />
          {get}
        </Display>

        <section className="mt-6 rounded-[28px] p-5" style={{ background: "linear-gradient(160deg, #19242B 0%, #143E4A 100%)" }}>
          <div className="flex gap-2.5">
            <Reward who="Your friend" amount={`${REFERRAL_FRIEND_PERCENT}% off`} what="their first order" />
            <Reward who="You" amount={`${dollars(REFERRAL_REWARD_CENTS)} off`} what="your next order" />
          </div>
          <p className="mt-3.5 text-[14.5px] leading-[22px] text-white/80">Share your code. When their order ships, your {dollars(REFERRAL_REWARD_CENTS)} code is ready to use.</p>
        </section>

        <ReferralShare code={r.code} message={r.shareMessage} ready={r.ready} />

        {r.rewards.length ? (
          <section className="mt-8">
            <SectionTitle>Your rewards</SectionTitle>
            <ul className="overflow-hidden rounded-[28px] bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
              {r.rewards.map((w, i) => (
                <li key={w.code} className={`flex items-center gap-3.5 px-5 py-4 ${i ? "border-t border-[#19242B]/[0.07]" : ""}`}>
                  <Gift className="size-5 text-[#0E4655]" aria-hidden />
                  <span className="flex-1">
                    <span className="block select-all text-[16px] font-bold tracking-[0.04em]">{w.code}</span>
                    <span className="block text-[13px] text-[#4A5565]">{dollars(w.amountCents)} off one order. Use it at checkout.</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="mt-8">
          <SectionTitle>Friends</SectionTitle>
          {r.friends.length ? (
            <ul className="overflow-hidden rounded-[28px] bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
              {r.friends.map((f, i) => (
                <li key={f.id} className={`flex items-center gap-3.5 px-5 py-3.5 ${i ? "border-t border-[#19242B]/[0.07]" : ""}`}>
                  <span className="flex size-10 items-center justify-center rounded-full bg-[#E9DFFF] text-[15px] font-bold" aria-hidden>
                    {f.name[0]}
                  </span>
                  <span className="flex-1 text-[16px] font-semibold">{f.name}</span>
                  <span className={`text-[14px] font-semibold ${STATUS_COLOR[f.status]}`}>{f.statusLabel}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] leading-[21px] text-[#4A5565]">No one has used your code yet. Friends show up here once they order.</p>
          )}
        </section>

        <p className="mt-5 text-[13px] leading-5 text-[#4A5565]">{REFERRAL_HOW_IT_WORKS} New customers only, one code per order.</p>
      </div>
    </Shell>
  );
}
