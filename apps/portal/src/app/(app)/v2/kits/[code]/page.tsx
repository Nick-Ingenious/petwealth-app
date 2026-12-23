import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Bell, Check, Info, Lightbulb, Package, TestTube2, TriangleAlert } from "lucide-react";
import { AppError, fedexPickupsEnabled, getAppV2Kit, getMyLabReport, printableLabelsEnabled } from "@petwealth/api";
import { DROP_OFF_WITHIN_DAYS, V2_PANEL_NAME, v2Date, v2ShippedTitle } from "@petwealth/domain";
import { Back, Card, Display, Eyebrow, NextPill, SectionTitle, Shell, href } from "@/components/v2/ui";
import { requireAppV2 } from "@/lib/app-v2";
import { SUPPORT_EMAIL } from "@/lib/support";
import { COLLECT, PACK, type InstructionRow } from "../../../kits/[code]/instructions";
import { ChangePet } from "../../../kits/[code]/change-pet";
import { PickupBooked, SchedulePickup } from "../../../kits/[code]/pickup";
import { PrintableLabelButton } from "../../../kits/[code]/printable-label-button";
import { SaveLabelButton } from "../../../kits/[code]/save-label-button";
import { CollectedButton } from "./collected-button";

export const metadata = { title: "Your kit" };

type Step = "activate" | "collect" | "pack" | "ship" | "shipped";

const TITLE: Record<Exclude<Step, "shipped">, string> = {
  activate: "Link this kit to your pet",
  collect: "Collect the sample",
  pack: "Pack the mailer",
  ship: "Ship it to the lab",
};

const tip = "mt-4 flex gap-3 rounded-[20px] bg-[#FDF6E3] p-4 text-[14px] leading-[21px] text-[#5C4A1F]";

/**
 * One kit from registered to results, v2 style, on the live kit's data: collect, pack, ship with
 * the real FedEx code or printed prepaid return label (and pickups when they're on), then the
 * status times until results. Packing and shipping are one kit status; ?step=ship moves from the
 * packing steps to the code, as the live page's pack gate does.
 */
export default async function V2Kit({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ step?: string; pet?: string | string[] }> }) {
  const [{ code: raw }, sp] = await Promise.all([params, searchParams]);
  const code = decodeURIComponent(raw);
  const ctx = await requireAppV2(`/v2/kits/${encodeURIComponent(code)}`);
  const kit = await getAppV2Kit(ctx, code).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const petName = kit.pet?.name ?? "your pet";
  const Pet = kit.pet?.name ?? "Your pet";
  const hasReport = kit.status === "completed" && (await getMyLabReport(ctx, kit.code)) !== null;
  const base = `/kits/${encodeURIComponent(kit.code)}`;

  const step: Step =
    kit.journey.step === "activate"
      ? "activate"
      : kit.journey.step === "collect"
        ? "collect"
        : kit.journey.step === "ship"
          ? sp.step === "ship"
            ? "ship"
            : "pack"
          : "shipped";

  if (kit.closeOut) {
    return (
      <Shell tab="home">
        <Back />
        <Eyebrow className="mt-6">
          {Pet} · {V2_PANEL_NAME[kit.panel]} test
        </Eyebrow>
        <Display className="mt-1 text-balance text-[40px] lg:text-[52px]">{kit.closeOut.title}</Display>
        <CodeChip code={kit.code} />
        <Card className="mt-6">
          <div className="flex gap-3">
            <Info className="mt-0.5 size-5 shrink-0 text-[#4A5565]" />
            <p className="text-[15px] leading-[23px] text-[#4A5565]">{kit.closeOut.message}</p>
          </div>
        </Card>
        {kit.closeOut.replacementCode ? (
          <div className="mt-6">
            <p className="mb-3 text-[15px] leading-[23px]">
              We&apos;ve sent you a replacement kit, <span className="whitespace-nowrap font-mono">{kit.closeOut.replacementCode}</span>, so {petName} can still be tested.
            </p>
            <NextPill to={`/v2/kits/${kit.closeOut.replacementCode}`}>Open the replacement kit</NextPill>
          </div>
        ) : (
          <p className="mt-6 text-[15px] leading-[23px] text-[#4A5565]">
            Our team will be in touch about next steps. Questions? Email{" "}
            <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Kit ${kit.code}`)}`} className="font-semibold text-[#0E4655] underline underline-offset-2">
              {SUPPORT_EMAIL}
            </a>{" "}
            with your kit ID.
          </p>
        )}
      </Shell>
    );
  }

  const guide = COLLECT[kit.panel];
  const mailer = kit.mailer;
  const labelUrl = mailer ? `/api/mailers/${mailer.id}/label` : null;
  const pickupsOn = fedexPickupsEnabled();

  return (
    <Shell tab="home" pet={kit.pet?.id}>
      <Back to={kit.pet ? `?pet=${kit.pet.id}` : ""} />
      <Eyebrow className="mt-6">
        {Pet} · {V2_PANEL_NAME[kit.panel]} test
      </Eyebrow>
      <Display className="mt-1 text-balance text-[44px] lg:text-[56px]">{kit.status === "completed" ? `${Pet}'s results are ready` : step === "shipped" ? v2ShippedTitle(kit.status) : TITLE[step]}</Display>
      <CodeChip code={kit.code} />
      {kit.pet && kit.petChoices ? (
        <div>
          <ChangePet key={kit.pet.id} code={kit.code} species={kit.species} petId={kit.pet.id} choices={kit.petChoices} newPetId={typeof sp.pet === "string" ? sp.pet : undefined} returnTo={`/v2${base}${step === "ship" ? "?step=ship" : ""}`} />
        </div>
      ) : null}

      {step === "activate" ? (
        <>
          <p className="mt-6 text-[15px] leading-[23px] text-[#4A5565]">This kit isn&apos;t linked to a pet yet. Finish registering it to see the collection steps.</p>
          <div className="mt-6">
            <NextPill to={base}>Finish registering</NextPill>
          </div>
        </>
      ) : null}

      {step === "collect" ? (
        <>
          {guide.intro ? <p className="mt-6 text-[15px] leading-[23px] text-[#4A5565]">{guide.intro}</p> : null}
          <p className="mt-2 text-[15px] leading-[23px] text-[#4A5565]">The booklet in your kit has the same steps.</p>
          <Steps rows={guide.rows} />
          <div className="mt-8">
            <CollectedButton code={kit.code} petName={petName} />
          </div>
        </>
      ) : null}

      {step === "pack" ? (
        <>
          <p className="mt-6 text-[15px] text-[#4A5565]">Everything you need came in the kit.</p>
          <Steps rows={PACK} />
          {kit.mailerKits.length ? (
            <div className={tip}>
              <Lightbulb className="mt-0.5 size-5 shrink-0 text-[#B7791F]" />
              <p>
                Put your other tubes in the same mailer: {kit.mailerKits.map((k) => `${k.code}${k.petName ? ` (${k.petName})` : ""}`).join(", ")}. One FedEx code covers them.
              </p>
            </div>
          ) : null}
          <div className="mt-8">
            <NextPill to={`/v2${base}?step=ship`}>It&apos;s packed. Get my FedEx code</NextPill>
          </div>
        </>
      ) : null}

      {step === "ship" ? (
        mailer?.status === "failed" ? (
          <div role="alert" className="mt-6 flex gap-3 rounded-[24px] bg-red-50 p-5 text-[15px] leading-[23px] text-[#19242B] ring-1 ring-red-200">
            <TriangleAlert className="mt-0.5 size-5 shrink-0 text-red-600" />
            <p>
              <span className="font-semibold">We couldn&apos;t create your FedEx code.</span> Email{" "}
              <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`FedEx code for kit ${kit.code}`)}`} className="font-semibold underline underline-offset-2">
                {SUPPORT_EMAIL}
              </a>{" "}
              with your kit ID and we&apos;ll get it sorted. Keep your sealed mailer until then.
            </p>
          </div>
        ) : !mailer || mailer.status === "pending" || !labelUrl ? (
          <Card className="mt-6">
            <p className="text-[16px] font-bold">We&apos;re preparing your FedEx code</p>
            <p className="mt-1 text-[14.5px] leading-[22px] text-[#4A5565]">It will appear here shortly, and we&apos;ll email it to you too.</p>
          </Card>
        ) : pickupsOn && mailer.pickup ? (
          <div className="mt-6 space-y-4">
            <PickupBooked code={kit.code} mailerId={mailer.id} pickup={mailer.pickup} />
            <LabelLinks labelUrl={labelUrl} />
          </div>
        ) : (
          <>
            {mailer.labelFormat === "pdf" ? (
              <Card className="mt-6">
                <p className="text-[22px] font-bold leading-tight">Your prepaid return label is ready</p>
                <p className="mt-2 text-[15px] leading-[23px] text-[#4A5565]">Print it, attach it to your sealed mailer, and drop it off at a FedEx location or drop box.</p>
                <div className="mt-5">
                  <LabelLinks labelUrl={labelUrl} />
                </div>
              </Card>
            ) : (
              <Card className="mt-6 text-center">
                <p className="text-[22px] font-bold leading-tight">Show this at any FedEx counter</p>
                <p className="mx-auto mt-2 max-w-[34ch] text-[15px] leading-[23px] text-[#4A5565]">They&apos;ll print the label and stick it on for you, so you don&apos;t need a printer.</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={labelUrl} alt={`FedEx return QR code ${mailer.rmaNumber}`} className="mx-auto mt-5 aspect-square w-full max-w-[220px] rounded-xl" />
                <p className="mt-3 text-[13.5px] text-[#4A5565]">
                  Return number <span className="font-mono text-[#19242B]">{mailer.rmaNumber}</span>
                </p>
                <div className="mt-5 space-y-3 text-left">
                  <SaveLabelButton href={`${labelUrl}?card=1`} fileName={`Petwealth-FedEx-${mailer.rmaNumber}.png`} />
                  {printableLabelsEnabled() ? <PrintableLabelButton code={kit.code} mailerId={mailer.id} /> : null}
                </div>
              </Card>
            )}
            <div className={tip}>
              <Lightbulb className="mt-0.5 size-5 shrink-0 text-[#B7791F]" />
              <p>
                {mailer.labelFormat === "pdf"
                  ? `Drop it off within ${DROP_OFF_WITHIN_DAYS} days of collecting, at a FedEx location or drop box.`
                  : `Drop it off within ${DROP_OFF_WITHIN_DAYS} days of collecting, at a staffed FedEx location that scans QR codes. Drop boxes can't print labels.`}
              </p>
            </div>
            {pickupsOn ? (
              <div className="mt-4">
                <SchedulePickup code={kit.code} mailerId={mailer.id} hasQrCode={mailer.labelFormat === "qr_png"} />
              </div>
            ) : null}
            <p className="mt-6 text-[14px] leading-[21px] text-[#4A5565]">Once FedEx scans your mailer, this page moves on by itself.</p>
          </>
        )
      ) : null}

      {step === "shipped" ? (
        <>
          <Card className="mt-6">
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#0E4655] text-white">
                <Package className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[16px] font-bold">{mailer?.rmaNumber ? `FedEx ${mailer.rmaNumber}` : v2ShippedTitle(kit.status)}</p>
                <p className="text-[13.5px] text-[#4A5565]">{kit.status === "rerun" ? `Rerunning ${petName}'s sample` : kit.statusLabel}</p>
              </div>
            </div>
            <ol className="mt-5 space-y-4 border-l-2 border-[#19242B]/10 pl-5">
              {[
                { title: "On its way to the lab", at: kit.tracking.inTransitAt },
                { title: "At the lab", at: kit.tracking.receivedAt },
                { title: "Results ready", at: kit.tracking.completedAt, todo: "Usually 24 to 48 hours*" },
              ].map((t) => (
                <li key={t.title} className="relative">
                  <span className={`absolute -left-[27px] top-1 size-3 rounded-full ring-4 ring-white ${t.at ? "bg-[#2FA866]" : "bg-[#19242B]/20"}`} />
                  <p className={`text-[15.5px] font-bold ${t.at ? "" : "text-[#4A5565]"}`}>{t.title}</p>
                  <p className="text-[13.5px] text-[#4A5565]">{t.at ? v2Date(t.at) : (t.todo ?? "Not yet")}</p>
                </li>
              ))}
            </ol>
          </Card>
          {kit.status === "rerun" ? (
            <div className={tip}>
              <Lightbulb className="mt-0.5 size-5 shrink-0 text-[#B7791F]" />
              <p>Rerunning is a normal quality check and usually doesn&apos;t delay results. You see it because our lab is part of the app.</p>
            </div>
          ) : null}
          {hasReport ? (
            <div className="mt-6">
              <NextPill to={`/v2/results/${kit.code}`}>See {petName}&apos;s results</NextPill>
            </div>
          ) : (
            <div className="mt-4 flex items-center gap-3 rounded-[20px] bg-white p-4 text-[14.5px] shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
              <Bell className="size-5 shrink-0 text-[#0E4655]" />
              <p>We&apos;ll let you know the moment {petName}&apos;s results are ready.</p>
            </div>
          )}
        </>
      ) : null}

      <SectionTitle className="mt-10">Your kit&apos;s path</SectionTitle>
      <KitPath step={step} done={kit.status === "completed"} petName={petName} collectedAt={kit.tracking.collectedAt} inTransitAt={kit.tracking.inTransitAt} />
      <p className="mt-3 text-[12.5px] text-[#4A5565]">*Once your sample reaches our lab.</p>

      <Link href={href(kit.pet ? `?pet=${kit.pet.id}` : "")} className="mt-8 flex min-h-[56px] items-center justify-center gap-2 rounded-full bg-white text-[16px] font-semibold ring-1 ring-[#19242B]/10">
        Back to home <ArrowRight className="size-5" />
      </Link>
    </Shell>
  );
}

function CodeChip({ code }: { code: string }) {
  return (
    <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#CAB3FF]/30 px-3 py-1.5 font-mono text-[14px]">
      <TestTube2 className="size-4 text-[#6B4FC0]" /> {code}
    </p>
  );
}

function LabelLinks({ labelUrl }: { labelUrl: string }) {
  return (
    <div className="space-y-2.5">
      <a href={labelUrl} target="_blank" rel="noreferrer" className="flex min-h-[56px] items-center justify-center rounded-full bg-[#0E4655] px-6 text-[16px] font-semibold text-white">
        Print label
      </a>
      <a href={`${labelUrl}?download=1`} className="flex min-h-[56px] items-center justify-center rounded-full bg-white px-6 text-[16px] font-semibold ring-1 ring-[#19242B]/10">
        Download PDF
      </a>
    </div>
  );
}

/** Booklet steps as v2 cards: illustration left, numbered instruction right. */
function Steps({ rows }: { rows: InstructionRow[] }) {
  return (
    <ol className="mt-4 space-y-3">
      {rows.map((s, i) => (
        <li key={s.image} className="rounded-[24px] bg-white p-3 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
          {s.subhead ? <p className="mb-2 px-1 text-[12px] font-bold uppercase tracking-[0.1em] text-[#4A5565]">{s.subhead}</p> : null}
          <div className="flex items-center gap-4">
            <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-[#F3ECE3]">
              <Image src={`/ifu/${s.image}.webp`} alt={s.alt} fill sizes="80px" className="object-contain" />
            </div>
            <div className="flex-1 pr-2 text-[15px] leading-[22px]">
              <span className="mr-1.5 font-bold text-[#0E4655]">{i + 1}.</span>
              {s.text}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

const PATH = [
  { id: "activate", title: "Register kit" },
  { id: "collect", title: "Collect the sample" },
  { id: "pack", title: "Pack the mailer" },
  { id: "ship", title: "Ship to the lab" },
  { id: "results", title: "Get results" },
] as const;

/** A kit's path from registered to results, with where it is now. */
function KitPath({ step, done: allDone, petName, collectedAt, inTransitAt }: { step: Step; done: boolean; petName: string; collectedAt: string | null; inTransitAt: string | null }) {
  const at = allDone ? PATH.length : step === "shipped" ? PATH.length - 1 : PATH.findIndex((s) => s.id === step);
  const doneText: Record<string, string> = {
    activate: `Linked to ${petName}`,
    collect: collectedAt ? `Sample collected ${v2Date(collectedAt, false)}` : "Sample collected",
    pack: "Packed",
    ship: inTransitAt ? `With FedEx ${v2Date(inTransitAt, false)}` : "With FedEx",
    results: "Results ready",
  };
  const todo: Record<string, string> = {
    activate: "Link the kit to your pet.",
    collect: "Follow the steps when you're ready.",
    pack: "Seal the specimen bag inside the white mailer.",
    ship: `Your FedEx code shows up here, and by email. Drop off within ${DROP_OFF_WITHIN_DAYS} days of collecting.`,
    results: "Usually 24 to 48 hours*",
  };
  return (
    <Card>
      <ol>
        {PATH.map((s, i) => {
          const done = i < at;
          const now = i === at;
          const last = i === PATH.length - 1;
          return (
            <li key={s.id} className="flex gap-4">
              <div className="flex flex-col items-center">
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-full text-[14px] font-bold ${done ? "bg-[#2FA866] text-white" : now ? "bg-[#0E4655] text-white" : "bg-[#19242B]/[0.06] text-[#4A5565]"}`}
                >
                  {done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                </span>
                {!last ? <span className={`my-1 w-0.5 flex-1 ${done ? "bg-[#2FA866]" : "bg-[#19242B]/10"}`} /> : null}
              </div>
              <div className={last ? "" : "pb-5"}>
                <p className={`pt-1 text-[16px] font-bold ${!done && !now ? "text-[#4A5565]" : ""}`}>
                  {s.title}
                  {now ? <span className="ml-2 rounded-full bg-[#CAB3FF] px-2 py-0.5 align-middle text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#19242B]">Now</span> : null}
                </p>
                <p className="mt-0.5 text-[14px] leading-[21px] text-[#4A5565]">{done ? doneText[s.id] : todo[s.id]}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
