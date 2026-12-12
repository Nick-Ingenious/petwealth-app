import { Copy, Mail, MessageSquare, Share2 } from "lucide-react";
import { REFERRAL, petById } from "@/components/v2/data";
import { Avatar, Back, Display, Eyebrow, MockNote, Shell } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Refer a friend (v2 mockup)" };

const TONE: Record<string, string> = {
  "Reward earned": "text-[#1E7A48]",
  Joined: "text-[#0E4655]",
  "Invite sent": "text-[#4A5565]",
};

export default async function V2Refer() {
  requireMockups();
  const pet = petById("kaia");
  const earned = REFERRAL.friends.filter((f) => f.status === "Reward earned").length;

  return (
    <Shell tab="profile">
      <div className="flex items-center justify-between">
        <Back to="/profile" />
        <Avatar pet={pet} size={48} />
      </div>
      <Display className="mt-6 text-[40px] lg:text-[58px]">Give 20%,<br />get 20%</Display>
      <p className="mt-2 text-[15.5px] leading-6 text-[#4A5565]">Share Petwealth with a friend who loves their pet as much as you love {pet.name}.</p>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-[28px] bg-gradient-to-br from-[#19242B] to-[#143E4A] p-6 text-white">
          <div className="flex items-baseline justify-between">
            <Eyebrow light>Your rewards</Eyebrow>
            <p className="text-[28px] font-bold">{earned} earned</p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-[20px] bg-white p-4 text-[#19242B]">
              <p className="font-display text-[34px] leading-none">20%</p>
              <p className="mt-1.5 text-[13.5px] leading-[19px] text-[#4A5565]">off their first order</p>
            </div>
            <div className="rounded-[20px] bg-[#CAB3FF] p-4 text-[#19242B]">
              <p className="font-display text-[34px] leading-none">20%</p>
              <p className="mt-1.5 text-[13.5px] leading-[19px] text-[#19242B]/75">off your next order, for each friend who buys</p>
            </div>
          </div>
          <p className="mt-4 text-[15px] text-white/85">Your 20% is ready to use on your next order.</p>
        </div>

        <div>
          <div className="flex items-center gap-3 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
            <span className="flex-1">
              <span className="block text-[12.5px] font-bold uppercase tracking-[0.12em] text-[#4A5565]">Your link</span>
              <span className="block text-[16px] font-semibold">{REFERRAL.link}</span>
            </span>
            <span className="flex size-11 items-center justify-center rounded-full bg-[#F3ECE3]" aria-label="Copy link">
              <Copy className="size-5" />
            </span>
          </div>
          <span className="mt-3 flex min-h-[60px] items-center justify-center gap-2 rounded-full bg-[#0E4655] text-[17px] font-semibold text-white">
            <MessageSquare className="size-5" /> Text a friend my link
          </span>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <span className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-white text-[15px] font-semibold ring-1 ring-[#19242B]/10">
              <Mail className="size-5" /> Email
            </span>
            <span className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-white text-[15px] font-semibold ring-1 ring-[#19242B]/10">
              <Share2 className="size-5" /> More
            </span>
          </div>
        </div>
      </div>

      <Eyebrow className="mt-9 text-[#7D61C7]">Friends</Eyebrow>
      <ul className="mt-2 divide-y divide-[#19242B]/[0.07]">
        {REFERRAL.friends.map((f) => (
          <li key={f.name} className="flex items-center gap-4 py-4">
            <span className="flex size-12 items-center justify-center rounded-full bg-[#EFEAFE] text-[17px] font-bold">{f.name[0]}</span>
            <span className="flex-1 text-[17px] font-semibold">{f.name}</span>
            <span className={`text-[15px] font-semibold ${TONE[f.status] ?? ""}`}>{f.status}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[13.5px] leading-5 text-[#4A5565]">
        Friends get 20% off their first order with your link. When they buy a kit or a membership, you get 20% off your next order. One reward per friend.
      </p>

      <MockNote>Mockup: sharing isn&apos;t wired and the friends are sample data. Terms: 20% for both sides, as decided.</MockNote>
    </Shell>
  );
}
