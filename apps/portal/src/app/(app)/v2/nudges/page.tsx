import { Heart } from "lucide-react";
import { NUDGES, petById } from "@/components/v2/data";
import { Back, Display, Eyebrow, MockNote, PetPhoto, Shell } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Notifications (v2 mockup)" };

export default async function V2Nudges() {
  requireMockups();
  const pet = petById("kaia");

  return (
    <Shell>
      <Back to="/profile" />
      <Eyebrow className="mt-6">Push notifications</Eyebrow>
      <Display className="mt-1 text-[40px] lg:text-[52px]">Nudges that bring them back</Display>

      <div className="relative mx-auto mt-6 max-w-[380px] overflow-hidden rounded-[44px] bg-gradient-to-b from-[#143E4A] to-[#19242B] px-4 pb-10 pt-12 text-white">
        <div className="absolute left-1/2 top-24 size-[260px] -translate-x-1/2 overflow-hidden rounded-full opacity-50">
          <PetPhoto pet={pet} sizes="260px" />
        </div>
        <p className="relative text-center text-[17px] font-semibold">Saturday, December 12</p>
        <p className="relative text-center text-[80px] font-bold leading-none tracking-[-0.03em]">12:35</p>
        <div className="relative mt-24 space-y-2.5">
          {NUDGES.map((n) => (
            <div key={n.title} className="flex gap-3 rounded-[22px] bg-white/85 p-3.5 text-[#19242B] backdrop-blur">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[11px] bg-[#19242B]">
                <Heart className="size-5 fill-white text-white" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex justify-between gap-2">
                  <span className="text-[15px] font-bold leading-5">{n.title}</span>
                  <span className="shrink-0 text-[12.5px] text-[#4A5565]">{n.when}</span>
                </span>
                <span className="block text-[14px] leading-5">{n.body}</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <MockNote>Mockup: copy for review. Results and referral nudges map to events we already send; the brushing streak and monthly check-in are new.</MockNote>
    </Shell>
  );
}
