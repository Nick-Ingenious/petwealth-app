import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, CheckCircle2, Download, FileText, Mail, Send, Stethoscope, TriangleAlert } from "lucide-react";
import { pathogenInfo } from "@petwealth/domain";
import { PANEL_NAME, PAWP_URL, SAMPLE_VET_EMAIL, WHAT_IT_MEANS, objectPronoun, pdfName, detectedCount, headline, petById, planById, nextSteps, resultById, notDetected, logsBeforeResult } from "@/components/v2/data";
import { AmountFound, Back, Card, Display, Eyebrow, FindingsBar, HealthLogList, MockNote, NextPill, PawpCard, SectionTitle, Shell, href, money } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Result (v2 mockup)" };

export default async function V2Result({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ share?: string; sent?: string }> }) {
  requireMockups();
  const r = resultById((await params).id);
  const sp = await searchParams;
  if (!r) notFound();
  const pet = petById(r.petId);
  const n = detectedCount(r);
  const detected = r.findings.filter((f) => f.detected);
  const clear = r.status === "ready" ? notDetected(r) : [];
  const before = logsBeforeResult(r);
  const essentials = planById("essentials");
  const steps = nextSteps(r).map((s) => ({ ...s, title: s.title.replace("her vet", `${pet.pron} vet`), body: s.body.replace("Mochi", pet.name) }));

  return (
    <Shell tab="results" bleed>
      <header className="bg-gradient-to-b from-[#19242B] to-[#143E4A] px-5 pb-8 pt-6 text-white lg:rounded-[32px] lg:px-8 lg:pt-8">
        <Back to="/results" light />
        <Eyebrow light className="mt-6">
          {PANEL_NAME[r.panel]} · {r.date} · {pet.name}
        </Eyebrow>
        <Display className="mt-2 text-[44px] lg:text-[56px]">{headline(r)}</Display>
        <FindingsBar result={r} className="mt-5" />
        <p className="mt-3 text-[15px] text-white/80">
          {r.status === "processing"
            ? "We'll let you know the moment they're ready."
            : r.findings.length
              ? `${n} detected · ${r.tested - n} not detected · ${r.tested} tested`
              : `Nothing detected across the ${r.tested} pathogens we tested for.`}
        </p>
      </header>

      <div className="px-5 lg:px-0">
        {sp.sent ? (
          <div className="mt-5 flex items-start gap-3 rounded-[24px] bg-[#2FA866]/12 p-4 text-[#155C36]">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
            <p className="text-[14.5px] leading-[21px]">
              <span className="font-semibold">Sent to {SAMPLE_VET_EMAIL}.</span> Your vet gets {pet.name}&apos;s full {PANEL_NAME[r.panel].toLowerCase()} results as a PDF.
            </p>
          </div>
        ) : null}
        {r.status === "processing" ? (
          <Card className="mt-6">
            <p className="text-[16px] font-bold">Your sample is in our lab</p>
            <p className="mt-1 text-[14.5px] leading-[22px] text-[#4A5565]">Results usually take 24 to 48 hours.* We&apos;ll send a notification when they&apos;re in.</p>
            <p className="mt-3 text-[12.5px] text-[#4A5565]">*Once your sample reaches our lab.</p>
          </Card>
        ) : null}

        {detected.length ? (
          <>
            <SectionTitle className="mt-8">Detected</SectionTitle>
            <div className="space-y-3">
              {detected.map((f) => {
                const info = pathogenInfo(f.labCode);
                return (
                  <Card key={f.labCode}>
                    <div className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full bg-[#F26B1D]" />
                      <p className="flex-1 text-[16.5px] font-bold italic">{f.name}</p>
                      <span className="rounded-full bg-[#F26B1D]/10 px-2.5 py-1 text-[12px] font-bold text-[#B44A0E]">Detected</span>
                    </div>
                    <p className="mt-2 text-[14.5px] leading-[22px] text-[#4A5565]">{WHAT_IT_MEANS[f.labCode]?.replace("Mochi", pet.name) ?? info?.whatIsIt}</p>
                    {f.ct !== undefined ? <AmountFound ct={f.ct} /> : null}
                    {info?.zoonotic ? (
                      <div className="mt-3 flex items-start gap-3 rounded-[18px] bg-[#FDF6E3] p-3.5">
                        <p className="flex-1 text-[14px] leading-[21px] text-[#8A4B0F]">
                          <span className="font-bold">{f.name} can spread to people.</span> Wash your hands after handling {pet.name} or cleaning up after {objectPronoun(pet.pron)}.
                        </p>
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#F6E3A8] text-[#B7791F]">
                          <TriangleAlert className="size-4" />
                        </span>
                      </div>
                    ) : null}
                    {info?.symptoms?.length ? (
                      <p className="mt-3 text-[13.5px] text-[#4A5565]">
                        <span className="font-semibold text-[#19242B]">Signs to watch:</span> {info.symptoms.slice(0, 3).join(", ").toLowerCase()}
                      </p>
                    ) : null}
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                      <a href={PAWP_URL} target="_blank" rel="noopener noreferrer" className="flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#CAB3FF] px-4 text-[14.5px] font-semibold text-[#19242B] hover:bg-[#B89FFF]">
                        <Stethoscope className="size-4" /> Talk with a vet now
                      </a>
                      <Link href={href(`/results/${r.id}?share=1`)} scroll={false} className="flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-white px-4 text-[14.5px] font-semibold ring-1 ring-[#19242B]/15">
                        <Mail className="size-4" /> Share with your vet
                      </Link>
                    </div>
                    <p className="mt-2 text-center text-[12.5px] text-[#4A5565]">Licensed vets available 24/7. Powered by Pawp.</p>
                  </Card>
                );
              })}
            </div>
          </>
        ) : null}

        {clear.length ? (
          <>
            <SectionTitle className="mt-8">Not detected</SectionTitle>
            <p className="-mt-2 mb-3 text-[14.5px] leading-[22px] text-[#4A5565]">
              {detected.length
                ? `We also tested ${pet.name}'s sample for these. None were found.`
                : `We tested ${pet.name}'s sample for each of these. None were found.`}
            </p>
            <div className="divide-y divide-[#19242B]/[0.07] rounded-[24px] bg-white px-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
              {clear.map((f) => (
                <div key={f.labCode} className="flex items-center gap-3 py-3.5">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#2FA866]/15 text-[#1E7A48]">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] italic leading-[21px]">{f.name}</span>
                    {f.plain ? <span className="block text-[13px] leading-[18px] text-[#4A5565]">{f.plain}</span> : null}
                  </span>
                  <span className="shrink-0 text-[13px] text-[#4A5565]">Not detected</span>
                </div>
              ))}
            </div>
          </>
        ) : null}

        {before.length ? (
          <>
            <SectionTitle
              className="mt-8"
              right={
                <Link href={href(`/log?pet=${pet.id}`)} className="text-[14.5px] font-semibold text-[#0E4655]">
                  See all
                </Link>
              }
            >
              Logged before this test
            </SectionTitle>
            <p className="-mt-2 mb-3 text-[14.5px] leading-[22px] text-[#4A5565]">
              What you noticed in the 30 days before {pet.name}&apos;s sample. It&apos;s included when you share these results with {pet.pron} vet.
            </p>
            <HealthLogList entries={before} />
          </>
        ) : null}

        {r.status === "ready" ? (
          <>
            <SectionTitle className="mt-8">What it means</SectionTitle>
            <p className="text-[15px] leading-6 text-[#4A5565]">
              {detected.length
                ? r.panel === "oral"
                  ? `We found bacteria linked to gum disease in ${pet.name}'s sample. Finding them early, before there are signs, gives you and ${pet.pron} vet more options.`
                  : `We found ${n} pathogen${n === 1 ? "" : "s"} in ${pet.name}'s sample. Finding them early gives you and ${pet.pron} vet more options.`
                : `None of the pathogens on this panel were found in ${pet.name}'s sample. A clear result is a good baseline to compare against next time.`}{" "}
              These results don&apos;t diagnose a condition: they show what&apos;s present so you and your vet can decide what to do.
            </p>

            <SectionTitle className="mt-8">Next steps</SectionTitle>
            <ol className="space-y-3">
              {steps.map((s, i) => (
                <li key={s.title} className="flex gap-4 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#0E4655] text-[15px] font-bold text-white">{i + 1}</span>
                  <span>
                    <span className="block text-[15.5px] font-bold">{s.title}</span>
                    <span className="block text-[14px] leading-[21px] text-[#4A5565]">{s.body}</span>
                  </span>
                </li>
              ))}
            </ol>

            <div id="share" className="mt-8 grid gap-3 sm:grid-cols-[1fr_auto]">
              <NextPill to={`/results/${r.id}?share=1`} keepScroll>
                Next: share results with {pet.pron} vet
              </NextPill>
              <span className="flex min-h-[56px] items-center justify-center gap-2 rounded-full bg-white px-6 text-[16px] font-semibold ring-1 ring-[#19242B]/10 sm:min-h-[64px]">
                <Download className="size-5" /> Download PDF
              </span>
            </div>

            {pet.member ? (
              <Card className="mt-8">
                <Eyebrow>Included in your membership</Eyebrow>
                <p className="mt-1 text-[17px] font-bold">Follow-up {PANEL_NAME[r.panel].toLowerCase()} test in June</p>
                <p className="mt-1 text-[14.5px] text-[#4A5565]">We&apos;ll ship it at month 6 so you can see what&apos;s changed.</p>
                <Link href={href("/plan")} className="mt-3 inline-block text-[15px] font-semibold text-[#0E4655]">See {pet.name}&apos;s plan</Link>
              </Card>
            ) : (
              <Card dark className="mt-8 bg-gradient-to-br from-[#19242B] to-[#143E4A] text-white">
                <Eyebrow light>Recheck in 6 months</Eyebrow>
                <p className="mt-1 text-[19px] font-bold">Test twice a year with Essentials</p>
                <p className="mt-1 text-[14.5px] leading-[22px] text-white/80">
                  Two single tests a year for {money(essentials.price)}, save {money(essentials.save)}. Your next one ships in 6 months.
                </p>
                <Link href={href(`/membership?pet=${pet.id}&plan=essentials`)} className="mt-4 inline-flex min-h-[48px] items-center rounded-full bg-white px-5 text-[15px] font-semibold text-[#0E4655]">
                  See membership
                </Link>
              </Card>
            )}
          </>
        ) : null}

        <PawpCard className="mt-8" />

        <MockNote>Mockup: emailing the PDF, the download and the follow-up schedule aren&apos;t wired. Talk with a vet now opens the live Pawp link. Findings, Ct values and load bands are sample data; the real screens use the bands already set in the app.</MockNote>
      </div>

      {sp.share ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#19242B]/45 lg:items-center">
          <div className="w-full max-w-[480px] rounded-t-[32px] bg-[#F8F2EA] px-5 pb-8 pt-6 lg:rounded-[32px]">
            <p className="text-[22px] font-bold">Share with {pet.pron} vet</p>
            <p className="mt-1 text-[14.5px] leading-[22px] text-[#4A5565]">
              We&apos;ll email {pet.name}&apos;s full {PANEL_NAME[r.panel].toLowerCase()} results as a PDF, so your vet sees everything we tested for and found{before.length ? ", and what you logged at home" : ""}.
            </p>
            <label className="mt-5 block text-[13px] font-semibold">Your vet&apos;s email</label>
            <input defaultValue={SAMPLE_VET_EMAIL} className="mt-1.5 h-12 w-full rounded-2xl bg-white px-4 text-[15px] ring-1 ring-[#19242B]/10 outline-none" />
            <label className="mt-4 block text-[13px] font-semibold">Note (optional)</label>
            <textarea
              rows={3}
              defaultValue={`Hi, these are ${pet.name}'s at-home ${PANEL_NAME[r.panel].toLowerCase()} test results from Petwealth. Could we go over them at ${pet.pron} next visit?`}
              className="mt-1.5 w-full rounded-2xl bg-white px-4 py-3 text-[15px] leading-[22px] ring-1 ring-[#19242B]/10 outline-none"
            />
            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-[#19242B]/10">
              <span className="flex size-10 items-center justify-center rounded-xl bg-[#F3ECE3] text-[#0E4655]">
                <FileText className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-semibold">{pdfName(pet.name, r)}</span>
                <span className="block text-[13px] text-[#4A5565]">
                  Full report · all {r.tested} results{before.length ? " · " + before.length + " health log " + (before.length === 1 ? "entry" : "entries") : ""}
                </span>
              </span>
            </div>
            <Link href={href(`/results/${r.id}?sent=1`)} scroll={false} className="mt-5 flex min-h-[56px] items-center justify-center gap-2 rounded-full bg-[#0E4655] text-[16px] font-semibold text-white">
              <Send className="size-5" /> Send to vet
            </Link>
            <Link href={href(`/results/${r.id}`)} scroll={false} className="mt-2 flex min-h-[48px] items-center justify-center text-[15px] font-semibold text-[#4A5565]">
              Cancel
            </Link>
          </div>
        </div>
      ) : null}
    </Shell>
  );
}
