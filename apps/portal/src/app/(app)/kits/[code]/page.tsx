import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BookOpen, Info, Lightbulb, TestTube2, TriangleAlert } from "lucide-react";
import { AppError, fedexPickupsEnabled, getMyKit, getMyLabReport, printableLabelsEnabled, type JourneyStep } from "@petwealth/api";
import { DROP_OFF_WITHIN_DAYS, PANEL_LABEL } from "@petwealth/domain";
import { Header, KitImage, Screen } from "@/components/brand";
import { requireCustomer } from "@/lib/auth";
import { SUPPORT_EMAIL } from "@/lib/support";
import { ChangePet } from "./change-pet";
import { CollectedButton, ScrollToHere } from "./collected-button";
import { PackGate } from "./pack-gate";
import { Locked, Step, type StepState } from "./steps";
import { SaveLabelButton } from "./save-label-button";
import { PrintableLabelButton } from "./printable-label-button";
import { PickupBooked, SchedulePickup } from "./pickup";
import { COLLECT, PACK, type InstructionRow } from "./instructions";

export const metadata = { title: "Your kit" };

/** Page range in the printed booklet that ships in every kit (same pagination in all three). */
function BookletRef({ pages }: { pages: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-3 py-1 text-sm font-medium text-zinc-500">
      <BookOpen className="size-3.5" aria-hidden /> Booklet {pages}
    </span>
  );
}

/** Booklet illustration beside its instruction, with the booklet's sub-heading above when it has one. */
function Rows({ rows }: { rows: InstructionRow[] }) {
  return (
    <div className="space-y-4">
      {rows.map((r) => (
        <div key={r.image} className="space-y-2">
          {r.subhead ? <p className="text-sm font-semibold uppercase tracking-wide text-ink">{r.subhead}</p> : null}
          <div className="flex items-start gap-4">
            <Image
              src={`/ifu/${r.image}.webp`}
              alt={r.alt}
              width={112}
              height={112}
              className="size-24 shrink-0 rounded-2xl border-2 border-zinc-200 bg-white object-cover sm:size-28"
            />
            <div className="min-w-0 flex-1 text-base leading-snug text-zinc-800">{r.text}</div>
          </div>
        </div>
      ))}
    </div>
  );
}


export default async function KitPage({ params, searchParams }: PageProps<"/kits/[code]">) {
  const { code } = await params;
  const ctx = await requireCustomer({ next: `/kits/${encodeURIComponent(code)}` });
  const { registered, pet: newPetId } = await searchParams;
  const kit = await getMyKit(ctx, decodeURIComponent(code)).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const petName = kit.pet?.name ?? "your pet";
  const hasReport = kit.status === "completed" && (await getMyLabReport(ctx, kit.code)) !== null;
  const guide = COLLECT[kit.panel];
  const state = (s: JourneyStep): StepState => (kit.journey.done.includes(s) ? "done" : kit.journey.step === s ? "current" : "todo");
  // Packing and shipping happen together once the sample is collected.
  const shipState = state("ship");
  const mailer = kit.mailer;
  const labelUrl = mailer ? `/api/mailers/${mailer.id}/label` : null;
  const pickupsOn = fedexPickupsEnabled();

  // Step 4 once it can start: the FedEx code (or why it isn't ready yet).
  const shipDetails =
    mailer?.status === "failed" ? (
                <div role="alert" className="flex gap-3 rounded-3xl border border-red-200 bg-red-50 p-5 text-lg text-zinc-800">
                  <TriangleAlert className="mt-1 size-6 shrink-0 text-red-600" aria-hidden />
                  <div>
                    <p className="font-semibold">We couldn&apos;t create your FedEx code</p>
                    <p className="mt-1 text-zinc-700">
                      Something went wrong on our side. Email{" "}
                      <a
                        href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`FedEx code for kit ${kit.code}`)}`}
                        className="font-semibold underline underline-offset-2"
                      >
                        {SUPPORT_EMAIL}
                      </a>{" "}
                      with your kit ID (<span className="whitespace-nowrap">{kit.code}</span>) and we&apos;ll get it sorted. Keep your sealed mailer until then.
                    </p>
                  </div>
                </div>
              ) : !mailer || mailer.status === "pending" ? (
                <p className="text-lg text-zinc-600">We&apos;re preparing your FedEx code. It will appear here shortly.</p>
              ) : state("ship") === "done" ? (
                <p className="text-lg text-zinc-500">On its way to the lab with FedEx · {mailer.rmaNumber}</p>
              ) : pickupsOn && mailer.pickup ? (
                // A FedEx driver is coming: the booking, then the label to print and attach.
                <div className="space-y-4">
                  <PickupBooked code={kit.code} mailerId={mailer.id} pickup={mailer.pickup} />
                  <a href={labelUrl!} target="_blank" rel="noreferrer" className="flex h-14 items-center justify-center rounded-full bg-lilac-300 text-lg font-semibold">
                    Print Shipping Label
                  </a>
                  <a href={`${labelUrl}?download=1`} className="flex h-14 items-center justify-center rounded-full border border-zinc-200 bg-white text-lg font-semibold">
                    Download Shipping Label
                  </a>
                </div>
              ) : (
                <div className="space-y-4">
                  {pickupsOn ? <SchedulePickup code={kit.code} mailerId={mailer.id} hasQrCode={mailer.labelFormat === "qr_png"} /> : null}
                  <h3 className="text-2xl font-semibold">{mailer.labelFormat === "pdf" ? "Your return shipping label is ready!" : "Your shipping label is ready"}</h3>
                  <p className="text-lg text-zinc-600">
                    {mailer.labelFormat === "pdf"
                      ? "Print your prepaid return shipping label, securely attach it to your sealed mailer, and drop it off at a FedEx location."
                      : "Take your sealed mailer to any FedEx counter. Show them this code and they'll print the label and stick it on for you, so you don't need a printer."}
                  </p>
                  {mailer.labelFormat === "qr_png" ? (
                    <div className="rounded-3xl border-2 border-dashed border-lilac-300 bg-white p-6 text-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={labelUrl!} alt={`FedEx return QR code ${mailer.rmaNumber}`} className="mx-auto aspect-square w-full max-w-64" />
                      <p className="mt-2 text-sm text-zinc-600">RMA Number: {mailer.rmaNumber}</p>
                    </div>
                  ) : null}
                  <a href={labelUrl!} target="_blank" rel="noreferrer" className="flex h-14 items-center justify-center rounded-full bg-lilac-300 text-lg font-semibold">
                    {mailer.labelFormat === "pdf" ? "Print Shipping Label" : "Show code at the counter"}
                  </a>
                  {mailer.labelFormat === "pdf" ? (
                    <a href={`${labelUrl}?download=1`} className="flex h-14 items-center justify-center rounded-full border border-zinc-200 bg-white text-lg font-semibold">
                      Download Shipping Label
                    </a>
                  ) : (
                    <SaveLabelButton href={`${labelUrl}?card=1`} fileName={`Petwealth-FedEx-${mailer.rmaNumber}.png`} />
                  )}
                  {mailer.labelFormat === "qr_png" && printableLabelsEnabled() ? <PrintableLabelButton code={kit.code} mailerId={mailer.id} /> : null}
                  <div className="flex gap-3 rounded-3xl bg-sun-50 p-5 text-lg text-zinc-700">
                    <Lightbulb className="mt-1 size-6 shrink-0 text-amber-500" aria-hidden />
                    {mailer.labelFormat === "pdf" ? (
                      <div>
                        <p className="font-semibold text-zinc-800">Helpful tip</p>
                        <p className="mt-1">
                          For optimal sample quality, ship your sample within {DROP_OFF_WITHIN_DAYS} days of collection. Once your printed label is attached, you can
                          drop off your package at an eligible FedEx location or drop box.
                        </p>
                      </div>
                    ) : (
                      <p>
                        Drop off your sample within {DROP_OFF_WITHIN_DAYS} days of collection. If using a QR code, visit a staffed FedEx location that supports QR
                        code scanning. FedEx drop boxes cannot print shipping labels.
                      </p>
                    )}
                  </div>
                </div>
              );

  return (
    <Screen size="wide">
      <Header />
      <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        {/* Desktop: the kit stays in view on the left while the steps scroll on the right. */}
        <div className="lg:sticky lg:top-6 lg:self-start">
          {registered ? (
            <h1 className="mt-4 text-4xl font-semibold leading-tight">
              Success! <span className="font-light">Your test kit is registered.</span>
            </h1>
          ) : (
            <h1 className="mt-4 text-4xl font-semibold leading-tight">{petName}&apos;s {PANEL_LABEL[kit.panel]} test</h1>
          )}
          <KitImage species={kit.species} panel={kit.panel} priority className="mx-auto mt-6 h-auto w-full max-w-sm object-contain" />
          {registered ? (
            <>
              <p className="mt-4 text-3xl font-light leading-snug">Collect your pet&apos;s test sample as instructed and mail it back to our lab.</p>
              <p className="mt-4 text-xl text-zinc-500">Results will begin populating in your dashboard within 24–48 hours of the lab receiving your kit.</p>
            </>
          ) : null}

        </div>
        <div>
          {kit.closeOut ? (
            // Closed out by our team: no steps left to do, just what happened and what's next.
            <section className="mt-10 space-y-5 rounded-3xl border border-zinc-200 bg-white p-5 sm:p-6 lg:mt-4">
              <p className="inline-flex flex-wrap items-center gap-x-2 rounded-xl bg-lilac-100 px-3 py-1.5 font-mono text-lg">
                <TestTube2 className="size-4 text-violet-500" aria-hidden /> <span className="whitespace-nowrap">ID: {kit.code}</span> <span className="font-sans text-zinc-500">({PANEL_LABEL[kit.panel]})</span>
              </p>
              <div className="flex gap-3">
                <Info className="mt-1 size-6 shrink-0 text-zinc-400" aria-hidden />
                <div>
                  <h2 className="text-2xl font-semibold">{kit.closeOut.title}</h2>
                  <p className="mt-2 text-lg text-zinc-600">{kit.closeOut.message}</p>
                </div>
              </div>
              {kit.closeOut.replacementCode ? (
                <>
                  <p className="text-lg text-zinc-700">
                    We&apos;ve sent you a replacement kit, <span className="whitespace-nowrap font-mono">{kit.closeOut.replacementCode}</span>, so {petName} can
                    still be tested.
                  </p>
                  <Link href={`/kits/${kit.closeOut.replacementCode}`} className="flex h-14 items-center justify-center gap-2 rounded-full bg-lilac-300 text-lg font-semibold">
                    Open replacement kit <ArrowRight className="size-5" aria-hidden />
                  </Link>
                </>
              ) : (
                <p className="text-lg text-zinc-700">
                  Our team will be in touch about next steps. Questions? Email{" "}
                  <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Kit ${kit.code}`)}`} className="font-semibold underline underline-offset-2">
                    {SUPPORT_EMAIL}
                  </a>{" "}
                  with your kit ID.
                </p>
              )}
            </section>
          ) : (
            <ol className="mt-10 lg:mt-4">
              <Step title="Activate kit" state="done">
                <p className="text-lg text-zinc-700">
                  Your Petwealth health test kit is linked to <strong>{petName}</strong>
                </p>
                <p className="mt-2 inline-flex flex-wrap items-center gap-x-2 rounded-xl bg-lilac-100 px-3 py-1.5 font-mono text-lg">
                  <TestTube2 className="size-4 text-violet-500" aria-hidden /> <span className="whitespace-nowrap">ID: {kit.code}</span> <span className="font-sans text-zinc-500">({PANEL_LABEL[kit.panel]})</span>
                </p>
                {kit.pet && kit.petChoices ? (
                  <ChangePet key={kit.pet.id} code={kit.code} species={kit.species} petId={kit.pet.id} choices={kit.petChoices} newPetId={typeof newPetId === "string" ? newPetId : undefined} returnTo={`/kits/${kit.code}`} />
                ) : null}
              </Step>

              <Step n={2} title="Collect sample" state={state("collect")}>
                {state("collect") === "current" ? (
                  <div className="space-y-5 rounded-3xl border border-zinc-200 bg-white p-4 sm:p-5">
                    <div className="space-y-2">
                      <h3 className="text-2xl font-semibold">{guide.title}</h3>
                      <BookletRef pages="p.12-15" />
                    </div>
                    {guide.intro ? <p className="text-lg text-zinc-500">{guide.intro}</p> : null}
                    <Rows rows={guide.rows} />
                    <CollectedButton code={kit.code} petName={petName} />
                  </div>
                ) : (
                  <p className="text-lg text-zinc-500">{state("collect") === "done" ? "Sample collected" : "Not collected yet"}</p>
                )}
              </Step>

              {kit.journey.step === "ship" ? (
                <PackGate
                  code={kit.code}
                  pack={
                    <>
                      <ScrollToHere code={kit.code} />
                      <BookletRef pages="p.16-18" />
                      <Rows rows={PACK} />
                      {kit.mailerKits.length ? (
                        <p className="text-lg text-zinc-700">
                          Include your other tubes in the same mailer: {kit.mailerKits.map((k) => `${k.code}${k.petName ? ` (${k.petName})` : ""}`).join(", ")}.
                        </p>
                      ) : null}
                    </>
                  }
                  ship={shipDetails}
                />
              ) : (
                <>
                  <Step n={3} title="Pack the mailer" state={shipState}>
                    {shipState === "done" ? <p className="text-lg text-zinc-500">Packed</p> : <Locked>Opens after you collect</Locked>}
                  </Step>
                  <Step n={4} title="Ship to the lab" state={shipState}>
                    {shipState === "todo" ? <Locked>Your FedEx code appears here</Locked> : shipDetails}
                  </Step>
                </>
              )}

              {/* Checked once the kit has shipped; the text says we're awaiting results. */}
              <Step title="Sample mailed" state={kit.journey.done.includes("results") || kit.journey.step === "results" ? "done" : "todo"}>
                <h3 className="text-2xl font-semibold">{kit.status === "completed" ? `${petName}'s results are ready` : `Awaiting ${petName}'s test results`}</h3>
                <p className="mt-1 text-lg text-zinc-600">
                  {kit.status === "completed"
                    ? "Your report is ready to view."
                    : `${petName.charAt(0).toUpperCase()}${petName.slice(1)}'s report will appear in your dashboard.`}
                </p>
                {kit.status === "rerun" ? (
                  <>
                    <p className="mt-2 text-zinc-500">Current status: Rerunning {petName}&apos;s sample</p>
                    {/* Shown only in the app; we don't email or text customers about reruns. */}
                    <div className="mt-4 flex gap-3 rounded-3xl bg-sun-50 p-5 text-lg text-zinc-700">
                      <Lightbulb className="mt-1 size-6 shrink-0 text-amber-500" aria-hidden />
                      <p>
                        Rerunning is very common for ensuring high-quality assurance on your results. This typically does not delay your results,
                        but since we are a tightly integrated lab, you see in real time how things are moving forward.
                      </p>
                    </div>
                  </>
                ) : kit.journey.step === "results" && kit.status !== "completed" ? (
                  <p className="mt-2 text-zinc-500">Current status: {kit.statusLabel}</p>
                ) : null}
                {hasReport ? (
                  <Link
                    href={`/kits/${kit.code}/results`}
                    className="mt-4 flex h-14 items-center justify-center gap-2 rounded-full bg-lilac-300 text-lg font-semibold"
                  >
                    View results <ArrowRight className="size-5" aria-hidden />
                  </Link>
                ) : null}
              </Step>
            </ol>
          )}

          <Link href="/" className="mt-12 flex h-16 items-center justify-center gap-2 rounded-full bg-ink text-xl font-semibold text-white">
            Go to Dashboard <ArrowRight className="size-5" aria-hidden />
          </Link>
        </div>
      </div>
    </Screen>
  );
}
