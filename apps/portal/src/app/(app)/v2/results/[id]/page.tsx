import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Download, Send } from "lucide-react";
import { pathogenInfo } from "@petwealth/domain";
import { NEXT_STEPS, PANEL_NAME, WHAT_IT_MEANS, detectedCount, headline, petById, planById, resultById } from "@/components/v2/data";
import { Back, Card, Display, Eyebrow, FindingsBar, MockNote, SectionTitle, Shell, href, money } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Result (v2 mockup)" };

export default async function V2Result({ params }: { params: Promise<{ id: string }> }) {
  requireMockups();
  const r = resultById((await params).id);
  if (!r) notFound();
  const pet = petById(r.petId);
  const n = detectedCount(r);
  const detected = r.findings.filter((f) => f.detected);
  const clear = r.findings.filter((f) => !f.detected);
  const essentials = planById("essentials");
  const steps = NEXT_STEPS[r.panel].map((s) => ({ ...s, title: s.title.replace("her vet", `${pet.pron} vet`), body: s.body.replace("Kaia", pet.name) }));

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
              ? `${n} detected · ${r.findings.length - n} not detected · ${r.tested} tested`
              : `Nothing detected across the ${r.tested} pathogens we tested for.`}
        </p>
      </header>

      <div className="px-5 lg:px-0">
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
                    <p className="mt-2 text-[14.5px] leading-[22px] text-[#4A5565]">{WHAT_IT_MEANS[f.labCode]?.replace("Kaia", pet.name) ?? info?.whatIsIt}</p>
                    {info?.symptoms?.length ? (
                      <p className="mt-2 text-[13.5px] text-[#4A5565]">
                        <span className="font-semibold text-[#19242B]">Signs to watch:</span> {info.symptoms.slice(0, 3).join(", ").toLowerCase()}
                      </p>
                    ) : null}
                  </Card>
                );
              })}
            </div>
          </>
        ) : null}

        {clear.length ? (
          <>
            <SectionTitle className="mt-8">Not detected</SectionTitle>
            <div className="divide-y divide-[#19242B]/[0.07] rounded-[24px] bg-white px-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
              {clear.map((f) => (
                <div key={f.labCode} className="flex items-center gap-3 py-4">
                  <span className="flex size-6 items-center justify-center rounded-full bg-[#2FA866]/15 text-[#1E7A48]">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                  <span className="flex-1 text-[15px] italic">{f.name}</span>
                  <span className="text-[13px] text-[#4A5565]">Not detected</span>
                </div>
              ))}
            </div>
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

            <div id="share" className="mt-8 grid gap-3 sm:grid-cols-2">
              <span className="flex min-h-[56px] items-center justify-center gap-2 rounded-full bg-[#0E4655] px-6 text-[16px] font-semibold text-white">
                <Send className="size-5" /> Share with {pet.pron} vet
              </span>
              <span className="flex min-h-[56px] items-center justify-center gap-2 rounded-full bg-white px-6 text-[16px] font-semibold ring-1 ring-[#19242B]/10">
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

        <MockNote>Mockup: sharing, the PDF and the follow-up schedule aren&apos;t wired. Findings are sample data.</MockNote>
      </div>
    </Shell>
  );
}
