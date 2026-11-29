import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BookOpen, Check, Lightbulb, Lock, TestTube2 } from "lucide-react";
import { AppError, getMyKit, getMyLabReport, type JourneyStep } from "@petwealth/api";
import { DROP_OFF_WITHIN_DAYS, PANEL_LABEL } from "@petwealth/domain";
import { cn } from "@petwealth/ui";
import { Header, KitImage, Screen } from "@/components/brand";
import { requireCustomer } from "@/lib/auth";
import { CollectedButton, ScrollToHere } from "./collected-button";
import { SaveLabelButton } from "./save-label-button";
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


/** A later step that can't start yet, so its controls (like the FedEx code) don't pull attention ahead of the current one. */
function Locked({ children }: { children: React.ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-base text-zinc-500">
      <Lock className="size-4" aria-hidden /> {children}
    </p>
  );
}

function Step({ n, title, state, children }: { n?: number; title: string; state: "done" | "current" | "todo"; children: React.ReactNode }) {
  return (
    <li className="relative scroll-mt-6 pb-10 pl-12 last:pb-0">
      <span className={cn("absolute left-[15px] top-8 h-full w-1 rounded", state === "done" ? "bg-lime-600/70" : state === "current" ? "bg-amber-500" : "bg-zinc-200")} aria-hidden />
      <span
        className={cn(
          "absolute left-0 top-0 grid size-9 place-items-center rounded-full border-4",
          state === "done" ? "border-lime-600 bg-lime-600 text-white" : state === "current" ? "border-amber-500 bg-white" : "border-zinc-200 bg-white",
        )}
        aria-hidden
      >
        {state === "done" ? <Check className="size-4" /> : null}
      </span>
      <h2 className={cn("text-lg font-semibold uppercase tracking-wide", state === "done" ? "text-lime-700" : state === "current" ? "text-amber-600" : "text-zinc-400")}>
        {n ? `Step ${n}: ` : ""}
        {title}
      </h2>
      <div className="mt-2">{children}</div>
    </li>
  );
}

export default async function KitPage({ params, searchParams }: PageProps<"/kits/[code]">) {
  const { code } = await params;
  const ctx = await requireCustomer({ next: `/kits/${encodeURIComponent(code)}` });
  const { registered } = await searchParams;
  const kit = await getMyKit(ctx, decodeURIComponent(code)).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const petName = kit.pet?.name ?? "your pet";
  const hasReport = kit.status === "completed" && (await getMyLabReport(ctx, kit.code)) !== null;
  const guide = COLLECT[kit.panel];
  const state = (s: JourneyStep): "done" | "current" | "todo" => (kit.journey.done.includes(s) ? "done" : kit.journey.step === s ? "current" : "todo");
  // Packing and shipping happen together once the sample is collected.
  const shipState = state("ship");
  const mailer = kit.mailer;
  const labelUrl = mailer ? `/api/mailers/${mailer.id}/label` : null;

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
          <ol className="mt-10 lg:mt-4">
            <Step title="Activate kit" state="done">
              <p className="text-lg text-zinc-700">
                Your Petwealth health test kit is linked to <strong>{petName}</strong>
              </p>
              <p className="mt-2 inline-flex flex-wrap items-center gap-x-2 rounded-xl bg-lilac-100 px-3 py-1.5 font-mono text-lg">
                <TestTube2 className="size-4 text-violet-500" aria-hidden /> <span className="whitespace-nowrap">ID: {kit.code}</span> <span className="font-sans text-zinc-500">({PANEL_LABEL[kit.panel]})</span>
              </p>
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

            <Step n={3} title="Pack the mailer" state={shipState}>
              {kit.journey.step === "ship" ? (
                <div className="space-y-4">
                  <ScrollToHere code={kit.code} />
                  <BookletRef pages="p.16-18" />
                  <Rows rows={PACK} />
                  {kit.mailerKits.length ? (
                    <p className="text-lg text-zinc-700">
                      Include your other tubes in the same mailer: {kit.mailerKits.map((k) => `${k.code}${k.petName ? ` (${k.petName})` : ""}`).join(", ")}.
                    </p>
                  ) : null}
                </div>
              ) : shipState === "done" ? (
                <p className="text-lg text-zinc-500">Packed</p>
              ) : (
                <Locked>Opens after you collect</Locked>
              )}
            </Step>

            <Step n={4} title="Ship to the lab" state={shipState}>
              {shipState === "todo" ? (
                <Locked>Your FedEx code appears here</Locked>
              ) : !mailer || mailer.status === "pending" || mailer.status === "failed" ? (
                <p className="text-lg text-zinc-600">We&apos;re preparing your FedEx code. It will appear here shortly.</p>
              ) : state("ship") === "done" ? (
                <p className="text-lg text-zinc-500">On its way to the lab with FedEx · {mailer.rmaNumber}</p>
              ) : (
                <div className="space-y-4">
                  <h3 className="text-2xl font-semibold">Your shipping label is ready</h3>
                  <p className="text-lg text-zinc-600">
                    {mailer.labelFormat === "pdf"
                      ? "Print this label and attach it to your sealed mailer, then drop it at any FedEx location."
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
                    {mailer.labelFormat === "pdf" ? "Open label to print" : "Show code at the counter"}
                  </a>
                  {mailer.labelFormat === "pdf" ? (
                    <a href={`${labelUrl}?download=1`} className="flex h-14 items-center justify-center rounded-full border border-zinc-200 bg-white text-lg font-semibold">
                      Download
                    </a>
                  ) : (
                    <SaveLabelButton href={labelUrl!} fileName={`Petwealth-FedEx-${mailer.rmaNumber}.png`} />
                  )}
                  <div className="flex gap-3 rounded-3xl bg-sun-50 p-5 text-lg text-zinc-700">
                    <Lightbulb className="mt-1 size-6 shrink-0 text-amber-500" aria-hidden />
                    <p>
                      Drop it off within {DROP_OFF_WITHIN_DAYS} days of collecting. Drop boxes can&apos;t print labels, so hand it over at the counter.
                    </p>
                  </div>
                </div>
              )}
            </Step>

            <Step title="Sample mailed" state={kit.journey.done.includes("results") ? "done" : kit.journey.step === "results" ? "current" : "todo"}>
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

          <Link href="/" className="mt-12 flex h-16 items-center justify-center gap-2 rounded-full bg-ink text-xl font-semibold text-white">
            Go to Dashboard <ArrowRight className="size-5" aria-hidden />
          </Link>
        </div>
      </div>
    </Screen>
  );
}
