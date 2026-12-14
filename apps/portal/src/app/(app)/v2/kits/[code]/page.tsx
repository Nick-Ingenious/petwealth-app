import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bell, Download, ImageDown, Lightbulb, Package, Printer, TestTube2, Truck } from "lucide-react";
import {
  DROP_OFF_WITHIN_DAYS,
  PACK_STEPS,
  PANEL_NAME,
  SAMPLE_RMA,
  SAMPLE_TRACKING,
  collectFor,
  kitByCode,
  mockQr,
  petById,
  type CollectStep,
} from "@/components/v2/data";
import { Back, Button, Card, Display, Eyebrow, KitPath, MockNote, MockQr, NextPill, SectionTitle, Shell, href, type KitStep } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Your kit (v2 mockup)" };

const TITLE: Record<KitStep, string> = {
  collect: "Collect the sample",
  pack: "Pack the mailer",
  ship: "Ship it to the lab",
  shipped: "On its way to the lab",
};

/**
 * One kit from registered to results, v2 style. Same steps as the live kit page: collect, pack,
 * ship with a FedEx QR code or a printed prepaid return label, then tracking until results.
 * ?step= picks the step; ?label=pdf shows the printed-label version of the ship step.
 */
export default async function V2Kit({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ step?: string; pet?: string; label?: string }>;
}) {
  requireMockups();
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  const kit = kitByCode(decodeURIComponent(code));
  if (!kit) notFound();
  const pet = petById(sp.pet ?? (kit.species === "cat" ? "miso" : "kaia"));
  const step: KitStep = sp.step === "pack" || sp.step === "ship" || sp.step === "shipped" ? sp.step : "collect";
  const pdf = sp.label === "pdf";
  const base = `/kits/${kit.code}?pet=${pet.id}`;
  const guide = collectFor(kit.panel);

  return (
    <Shell tab="home">
      <Back />
      <Eyebrow className="mt-6">
        {pet.name} · {PANEL_NAME[kit.panel]} test
      </Eyebrow>
      <Display className="mt-1 text-balance text-[44px] lg:text-[56px]">{TITLE[step]}</Display>
      <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#CAB3FF]/30 px-3 py-1.5 font-mono text-[14px]">
        <TestTube2 className="size-4 text-[#6B4FC0]" /> {kit.code}
      </p>

      {step === "collect" ? (
        <>
          {guide ? (
            <>
              <p className="mt-6 text-[15px] text-[#4A5565]">{guide.intro} The booklet in your kit has the same steps.</p>
              <Steps steps={guide.steps} />
            </>
          ) : null}
          <div className="mt-8">
            <NextPill to={`${base}&step=pack`}>I&apos;ve collected {pet.name}&apos;s sample</NextPill>
          </div>
        </>
      ) : null}

      {step === "pack" ? (
        <>
          <p className="mt-6 text-[15px] text-[#4A5565]">Everything you need came in the kit.</p>
          <Steps steps={PACK_STEPS} />
          <div className="mt-4 flex gap-3 rounded-[20px] bg-[#FDF6E3] p-4 text-[14px] leading-[21px] text-[#5C4A1F]">
            <Lightbulb className="mt-0.5 size-5 shrink-0 text-[#B7791F]" />
            <p>Testing more than one pet? Put all the tubes in the same mailer. One FedEx code covers them.</p>
          </div>
          <div className="mt-8">
            <NextPill to={`${base}&step=ship`}>It&apos;s packed. Get my FedEx code</NextPill>
          </div>
        </>
      ) : null}

      {step === "ship" ? (
        <>
          <div className="mt-6 flex rounded-full bg-white p-1 ring-1 ring-[#19242B]/10">
            {[
              { id: "qr", label: "QR code at FedEx", to: `${base}&step=ship` },
              { id: "pdf", label: "Print a label", to: `${base}&step=ship&label=pdf` },
            ].map((o) => {
              const on = (o.id === "pdf") === pdf;
              return (
                <Link
                  key={o.id}
                  href={href(o.to)}
                  scroll={false}
                  className={`flex min-h-[44px] flex-1 items-center justify-center rounded-full text-[14.5px] font-semibold ${on ? "bg-[#0E4655] text-white" : "text-[#4A5565]"}`}
                >
                  {o.label}
                </Link>
              );
            })}
          </div>

          {pdf ? (
            <Card className="mt-4">
              <span className="flex size-12 items-center justify-center rounded-full bg-[#0E4655]/10 text-[#0E4655]">
                <Printer className="size-6" />
              </span>
              <p className="mt-4 text-[22px] font-bold leading-tight">Your prepaid return label is ready</p>
              <p className="mt-2 text-[15px] leading-[23px] text-[#4A5565]">
                Print it, attach it to your sealed mailer, and drop it off at a FedEx location or drop box.
              </p>
              <div className="mt-5 space-y-2.5">
                <Button to={`${base}&step=ship&label=pdf`}>
                  <Printer className="size-5" /> Print label
                </Button>
                <Button to={`${base}&step=ship&label=pdf`} variant="secondary">
                  <Download className="size-5" /> Download PDF
                </Button>
              </div>
            </Card>
          ) : (
            <Card className="mt-4 text-center">
              <p className="text-[22px] font-bold leading-tight">Show this at any FedEx counter</p>
              <p className="mx-auto mt-2 max-w-[34ch] text-[15px] leading-[23px] text-[#4A5565]">
                They&apos;ll print the label and stick it on for you, so you don&apos;t need a printer.
              </p>
              <MockQr cells={mockQr()} className="mx-auto mt-5 w-full max-w-[220px] rounded-xl" />
              <p className="mt-3 text-[13.5px] text-[#4A5565]">
                Return number <span className="font-mono text-[#19242B]">{SAMPLE_RMA}</span>
              </p>
              <div className="mt-5">
                <Button to={`${base}&step=ship`}>
                  <ImageDown className="size-5" /> Save to Photos
                </Button>
              </div>
            </Card>
          )}

          <div className="mt-4 flex gap-3 rounded-[20px] bg-[#FDF6E3] p-4 text-[14px] leading-[21px] text-[#5C4A1F]">
            <Lightbulb className="mt-0.5 size-5 shrink-0 text-[#B7791F]" />
            <p>
              {pdf
                ? `Drop it off within ${DROP_OFF_WITHIN_DAYS} days of collecting, at a FedEx location or drop box.`
                : `Drop it off within ${DROP_OFF_WITHIN_DAYS} days of collecting, at a staffed FedEx location that scans QR codes. Drop boxes can't print labels.`}
            </p>
          </div>

          <Card className="mt-4">
            <div className="flex items-start gap-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#CAB3FF] text-[#19242B]">
                <Truck className="size-5" />
              </span>
              <div className="flex-1">
                <p className="text-[16px] font-bold">Rather stay home?</p>
                <p className="mt-1 text-[14px] leading-[21px] text-[#4A5565]">
                  Schedule a free FedEx pickup. A driver collects your sealed mailer from your door. You&apos;ll need a printer.
                </p>
              </div>
            </div>
            <div className="mt-4 flex min-h-[48px] items-center justify-center rounded-full text-[15px] font-semibold text-[#0E4655] ring-1 ring-[#19242B]/10">
              Schedule a free pickup
            </div>
          </Card>

          <div className="mt-8">
            <NextPill to={`${base}&step=shipped`}>I&apos;ve dropped it off</NextPill>
          </div>
        </>
      ) : null}

      {step === "shipped" ? (
        <>
          <Card className="mt-6">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-full bg-[#0E4655] text-white">
                <Package className="size-5" />
              </span>
              <div>
                <p className="text-[16px] font-bold">FedEx {SAMPLE_RMA}</p>
                <p className="text-[13.5px] text-[#4A5565]">Updates automatically from FedEx</p>
              </div>
            </div>
            <ol className="mt-5 space-y-4 border-l-2 border-[#19242B]/10 pl-5">
              {SAMPLE_TRACKING.map((t) => (
                <li key={t.title} className="relative">
                  <span className={`absolute -left-[27px] top-1 size-3 rounded-full ring-4 ring-white ${t.done ? "bg-[#2FA866]" : "bg-[#19242B]/20"}`} />
                  <p className={`text-[15.5px] font-bold ${t.done ? "" : "text-[#4A5565]"}`}>{t.title}</p>
                  <p className="text-[13.5px] text-[#4A5565]">{t.when}</p>
                </li>
              ))}
            </ol>
          </Card>
          <div className="mt-4 flex items-center gap-3 rounded-[20px] bg-white p-4 text-[14.5px] shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
            <Bell className="size-5 shrink-0 text-[#0E4655]" />
            <p>We&apos;ll let you know the moment {pet.name}&apos;s results are ready.</p>
          </div>
          <div className="mt-6">
            <Button to="" variant="secondary">
              Back to home
            </Button>
          </div>
          <p className="mt-4 text-[12.5px] text-[#4A5565]">*Once your sample reaches our lab.</p>
        </>
      ) : null}

      <SectionTitle className="mt-10">Your kit&apos;s path</SectionTitle>
      <KitPath current={step} petName={pet.name} />
      {step !== "shipped" ? <p className="mt-3 text-[12.5px] text-[#4A5565]">*Once your sample reaches our lab.</p> : null}

      <MockNote>
        Mockup: the buttons step through the path. The QR code is a stand-in and the dates are sample data; the live kit page shows the real FedEx code or label,
        books pickups, and moves on by itself from FedEx tracking.
      </MockNote>
    </Shell>
  );
}

function Steps({ steps }: { steps: CollectStep[] }) {
  return (
    <ol className="mt-4 space-y-3">
      {steps.map((s, i) => (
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
  );
}
