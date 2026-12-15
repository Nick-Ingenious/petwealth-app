import { notFound } from "next/navigation";
import { Check, Download, Stethoscope, TriangleAlert } from "lucide-react";
import { getMyLabReport, myResultNextSteps, type CustomerPathogenResult } from "@petwealth/api";
import { V2_PANEL_NAME, v2Date, v2WhatItMeans } from "@petwealth/domain";
import { Back, Card, Display, Eyebrow, FindingsBar, PAWP_URL, PawpCard, SectionTitle, Shell } from "@/components/v2/ui";
import { requireAppV2 } from "@/lib/app-v2";

export const metadata = { title: "Result" };

/** A plain-language label under a pathogen's name, when the lab copy has one (not a quoted nickname). */
function plainName(p: CustomerPathogenResult): string | null {
  const plain = p.tagName && !/["“]/.test(p.tagName) ? p.tagName : p.commonName;
  return plain && plain !== p.name ? plain : null;
}

export default async function V2Result({ params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent((await params).code);
  const ctx = await requireAppV2(`/v2/results/${encodeURIComponent(code)}`);
  const report = await getMyLabReport(ctx, code);
  if (!report) notFound();

  const petName = report.pet.name ?? "your pet";
  const Pet = report.pet.name ?? "Your pet";
  const them = report.pet.sex === "female" ? "her" : report.pet.sex === "male" ? "him" : "them";
  const detected = report.detected;
  const n = detected.length;
  const tested = n + report.notDetected.length;
  const summary = { status: "ready" as const, tested, detected: n };
  const nextSteps = await myResultNextSteps(ctx, report.kitCode, report.panel, n);

  return (
    <Shell tab="results" bleed>
      <header className="bg-gradient-to-b from-[#19242B] to-[#143E4A] px-5 pb-8 pt-10 text-white lg:rounded-[32px] lg:px-8 lg:pt-8">
        <Back to="/results" light label="Back to results" />
        <Eyebrow light className="mt-6">
          {V2_PANEL_NAME[report.panel]} · {v2Date(new Date(report.releasedAt).toISOString())} · {Pet}
        </Eyebrow>
        <Display className="mt-2 text-[44px] lg:text-[56px]">{n ? `${n} finding${n === 1 ? "" : "s"} to review` : "All clear"}</Display>
        <FindingsBar result={summary} className="mt-5" />
        <p className="mt-3 text-[15px] text-white/80">
          {n ? `${n} detected · ${tested - n} not detected · ${tested} tested` : `Nothing detected across the ${tested} targets we tested for.`}
        </p>
      </header>

      <div className="px-5 lg:px-0">
        {n ? (
          <>
            <SectionTitle className="mt-8">Detected</SectionTitle>
            <div className="space-y-3">
              {detected.map((f) => (
                <Card key={f.name}>
                  <div className="flex items-center gap-2">
                    <span className="size-2.5 shrink-0 rounded-full bg-[#F26B1D]" />
                    <p className="min-w-0 flex-1 text-[16.5px] font-bold italic">{f.name}</p>
                    <span className="rounded-full bg-[#F26B1D]/10 px-2.5 py-1 text-[12px] font-bold text-[#B44A0E]">Detected</span>
                  </div>
                  {plainName(f) ? <p className="mt-0.5 pl-[18px] text-[13.5px] text-[#4A5565]">{plainName(f)}</p> : null}
                  {f.whatIsIt ? <p className="mt-2 text-[14.5px] leading-[22px] text-[#4A5565]">{f.whatIsIt}</p> : null}
                  {f.zoonotic ? (
                    <div className="mt-3 flex items-start gap-3 rounded-[18px] bg-[#FDF6E3] p-3.5">
                      <p className="flex-1 text-[14px] leading-[21px] text-[#8A4B0F]">
                        <span className="font-bold">{f.name} can spread to people.</span> Wash your hands after handling {petName} or cleaning up after {them}.
                      </p>
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#F6E3A8] text-[#B7791F]">
                        <TriangleAlert className="size-4" />
                      </span>
                    </div>
                  ) : null}
                  {f.symptoms?.length ? (
                    <p className="mt-3 text-[13.5px] text-[#4A5565]">
                      <span className="font-semibold text-[#19242B]">Signs to watch:</span> {f.symptoms.slice(0, 3).join(", ").toLowerCase()}
                    </p>
                  ) : null}
                  <a
                    href={PAWP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#CAB3FF] px-4 text-[14.5px] font-semibold text-[#19242B] hover:bg-[#B89FFF]"
                  >
                    <Stethoscope className="size-4" /> Talk with a vet now
                  </a>
                  <p className="mt-2 text-center text-[12.5px] text-[#4A5565]">Licensed vets available 24/7. Powered by Pawp.</p>
                </Card>
              ))}
            </div>
          </>
        ) : null}

        {report.notDetected.length ? (
          <>
            <SectionTitle className="mt-8">Not detected</SectionTitle>
            <p className="-mt-2 mb-3 text-[14.5px] leading-[22px] text-[#4A5565]">
              {n ? `We also tested ${petName}'s sample for these. None were found.` : `We tested ${petName}'s sample for each of these. None were found.`}
            </p>
            <div className="divide-y divide-[#19242B]/[0.07] rounded-[24px] bg-white px-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
              {report.notDetected.map((f) => (
                <div key={f.name} className="flex items-center gap-3 py-3.5">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#2FA866]/15 text-[#1E7A48]">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] italic leading-[21px]">{f.name}</span>
                    {plainName(f) ? <span className="block text-[13px] leading-[18px] text-[#4A5565]">{plainName(f)}</span> : null}
                  </span>
                  <span className="shrink-0 text-[13px] text-[#4A5565]">Not detected</span>
                </div>
              ))}
            </div>
          </>
        ) : null}

        <SectionTitle className="mt-8">What it means</SectionTitle>
        <p className="text-[15px] leading-6 text-[#4A5565]">{v2WhatItMeans(report.panel, n, petName)}</p>

        <SectionTitle className="mt-8">Next steps</SectionTitle>
        <ol className="space-y-3">
          {nextSteps.map((s, i) => (
            <li key={s.title} className="flex gap-4 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#0E4655] text-[15px] font-bold text-white">{i + 1}</span>
              <span>
                <span className="block text-[15.5px] font-bold">{s.title}</span>
                <span className="block text-[14px] leading-[21px] text-[#4A5565]">{s.body}</span>
              </span>
            </li>
          ))}
        </ol>

        <a
          href={`/api/kits/${encodeURIComponent(report.kitCode)}/report`}
          className="mt-8 flex min-h-[56px] items-center justify-center gap-2 rounded-full bg-white px-6 text-[16px] font-semibold ring-1 ring-[#19242B]/10"
        >
          <Download className="size-5" /> Download the full report (PDF)
        </a>
        <p className="mt-2 text-center text-[13px] text-[#4A5565]">Bring it to {petName}&apos;s next vet visit, or forward it to your vet.</p>

        <PawpCard className="mt-8" />
      </div>
    </Shell>
  );
}
