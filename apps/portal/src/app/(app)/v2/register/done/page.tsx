import Image from "next/image";
import { Check, TestTube2 } from "lucide-react";
import { DROP_OFF_WITHIN_DAYS, KIT_PATH, PANEL_NAME, SAMPLE_KITS, collectFor, kitByCode, petById } from "@/components/v2/data";
import { Card, Display, Eyebrow, MockNote, NextPill, SectionTitle, Shell } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Kit registered (v2 mockup)" };

const DETAIL: Record<string, string> = {
  collect: "Follow the steps below when you're ready.",
  pack: "Seal the specimen bag inside the white mailer.",
  ship: `Your FedEx code shows up here, and by email. Drop off within ${DROP_OFF_WITHIN_DAYS} days of collecting.`,
  results: "Usually 24 to 48 hours*",
};

/** After registering: what happens next, and how to collect, without leaving the screen. */
export default async function V2RegisterDone({ searchParams }: { searchParams: Promise<{ kit?: string; pet?: string }> }) {
  requireMockups();
  const sp = await searchParams;
  const kit = kitByCode(sp.kit) ?? SAMPLE_KITS[0]!;
  const pet = petById(sp.pet ?? (kit.species === "cat" ? "miso" : "kaia"));
  const guide = collectFor(kit.panel);
  const panel = PANEL_NAME[kit.panel].toLowerCase();

  return (
    <Shell tab="home">
      <div className="flex size-14 items-center justify-center rounded-full bg-[#2FA866]/15 text-[#1C7A47]">
        <Check className="size-7" strokeWidth={2.5} />
      </div>
      <Eyebrow className="mt-5">Kit registered</Eyebrow>
      <Display className="mt-1 text-balance text-[44px] lg:text-[56px]">
        {pet.name}&apos;s {panel} test is ready to go
      </Display>
      <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#CAB3FF]/30 px-3 py-1.5 font-mono text-[14px]">
        <TestTube2 className="size-4 text-[#6B4FC0]" /> {kit.code}
      </p>

      <Card className="mt-6">
        <ol>
          {KIT_PATH.map((s, i) => {
            const done = s.id === "activate";
            const now = s.id === "collect";
            const last = i === KIT_PATH.length - 1;
            return (
              <li key={s.id} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-full text-[14px] font-bold ${
                      done ? "bg-[#2FA866] text-white" : now ? "bg-[#0E4655] text-white" : "bg-[#19242B]/[0.06] text-[#4A5565]"
                    }`}
                  >
                    {done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                  </span>
                  {!last ? <span className={`my-1 w-0.5 flex-1 ${done ? "bg-[#2FA866]" : "bg-[#19242B]/10"}`} /> : null}
                </div>
                <div className={last ? "pb-0" : "pb-5"}>
                  <p className={`pt-1 text-[16px] font-bold ${!done && !now ? "text-[#4A5565]" : ""}`}>
                    {s.title}
                    {now ? <span className="ml-2 rounded-full bg-[#CAB3FF] px-2 py-0.5 align-middle text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#19242B]">Now</span> : null}
                  </p>
                  <p className="mt-0.5 text-[14px] leading-[21px] text-[#4A5565]">
                    {done ? `Linked to ${pet.name}` : DETAIL[s.id]}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </Card>

      {guide ? (
        <>
          <SectionTitle className="mt-9">How to collect</SectionTitle>
          <p className="-mt-1 mb-4 text-[15px] text-[#4A5565]">{guide.intro} The booklet in your kit has the same steps.</p>
          <ol className="space-y-3">
            {guide.steps.map((s, i) => (
              <li key={s.image} className="flex items-center gap-4 rounded-[24px] bg-white p-3 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
                <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-[#F3ECE3]">
                  <Image src={`/ifu/${s.image}.webp`} alt="" fill sizes="80px" className="object-contain" />
                </div>
                <p className="flex-1 pr-2 text-[15px] leading-[22px]">
                  <span className="mr-1.5 font-bold text-[#0E4655]">{i + 1}.</span>
                  {s.text}
                </p>
              </li>
            ))}
          </ol>
        </>
      ) : null}

      <div className="mt-8">
        <NextPill to="">I&apos;ve collected {pet.name}&apos;s sample</NextPill>
      </div>
      <p className="mt-4 text-[12.5px] text-[#4A5565]">*Once your sample reaches our lab.</p>

      <MockNote>Mockup: the collected, pack and ship steps aren&apos;t mocked yet; the live kit page already handles them, with the FedEx code and prepaid return label.</MockNote>
    </Shell>
  );
}
