import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PANEL_NAME, PETS, RESULTS, detectedCount, headline, logsFor } from "@/components/v2/data";
import {
  Avatar,
  Display,
  Eyebrow,
  FindingsBar,
  HealthLogList,
  SectionTitle,
  Shell,
  StatusDot,
  href,
  PawpCard,
} from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Results (v2 mockup)" };

export default async function V2Results({
  searchParams,
}: {
  searchParams: Promise<{ pet?: string; empty?: string }>;
}) {
  requireMockups();
  const sp = await searchParams;
  const petId = sp.pet;
  // ?empty=1 shows a brand-new customer with no tests yet.
  const shown = sp.empty ? [] : RESULTS.filter((r) => !petId || r.petId === petId);

  return (
    <Shell tab="results" pet={petId}>
      <Display className="text-[44px] lg:text-[56px]">Results</Display>
      {shown.length ? (
        <>
          <div className="mt-5 flex gap-2">
            {[{ id: undefined, name: "All pets" }, ...PETS].map((p) => (
              <Link
                key={p.name}
                href={href(p.id ? `/results?pet=${p.id}` : "/results")}
                className={`rounded-full px-4 py-2 text-[14.5px] font-semibold ${petId === p.id ? "bg-[#19242B] text-white" : "bg-white text-[#19242B] ring-1 ring-[#19242B]/10"}`}
              >
                {p.name}
              </Link>
            ))}
          </div>

          <div className="mt-6 grid gap-3 lg:grid-cols-2">
            {shown.map((r) => {
              const pet = PETS.find((p) => p.id === r.petId)!;
              const n = detectedCount(r);
              return (
                <Link
                  key={r.id}
                  href={href(`/results/${r.id}`)}
                  className="block rounded-[28px] bg-white p-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]"
                >
                  <div className="flex items-center gap-3">
                    <Avatar pet={pet} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <StatusDot result={r} />
                        <Eyebrow>
                          {PANEL_NAME[r.panel]} · {r.date}
                        </Eyebrow>
                      </div>
                      <p className="text-[13.5px] text-[#4A5565]">
                        {pet.name} · {r.kit}
                      </p>
                    </div>
                    <ArrowRight className="size-5 text-[#4A5565]" />
                  </div>
                  <p className="mt-3 text-[22px] font-bold tracking-[-0.02em]">{headline(r)}</p>
                  <FindingsBar result={r} className="mt-3" />
                  <p className="mt-2.5 text-[13.5px] text-[#4A5565]">
                    {r.status === "processing"
                      ? "Usually 24 to 48 hours once your sample reaches our lab"
                      : r.findings.length
                        ? `${n} detected · ${r.tested - n} not detected · ${r.tested} tested`
                        : `Nothing detected · ${r.tested} tested`}
                  </p>
                </Link>
              );
            })}
          </div>
        </>
      ) : (
        <section className="mt-6 flex flex-col items-center rounded-[28px] bg-white px-5 pb-6 pt-8 text-center shadow-[0_8px_24px_rgba(25,36,43,0.06)] lg:px-10">
          <Image
            src="/home/empty-state-illustration.png"
            alt="A Petwealth test kit box"
            width={317}
            height={237}
            className="h-auto w-full max-w-[316px]"
            priority
          />
          <h2 className="mt-4 max-w-[18ch] text-balance text-[26px] font-bold leading-[1.2] tracking-[-0.01em]">
            Start with your pet&apos;s first health check
          </h2>
          <p className="mt-2 max-w-[34ch] text-[15px] leading-[22px] text-[#4A5565]">
            Understand what&apos;s happening beneath the surface, before symptoms appear.
          </p>
          <div className="mt-6 grid w-full max-w-[440px] grid-cols-2 gap-3">
            <Link
              href={href("/shop")}
              className="flex min-h-[52px] items-center justify-center rounded-full bg-white px-3 text-[15px] font-semibold ring-1 ring-[#19242B]/15"
            >
              Order a test kit
            </Link>
            <Link
              href={href("/register")}
              className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-full bg-[#19242B] px-3 text-[15px] font-semibold text-white"
            >
              Register a kit <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>
      )}

      {shown.length ? (
        <section id="health-log" className="mt-8 scroll-mt-6">
          <SectionTitle
            right={
              <Link href={href(petId ? "/log/poop?pet=" + petId : "/log/poop")} className="text-[14.5px] font-semibold text-[#0E4655]">
                Log something
              </Link>
            }
          >
            Health log
          </SectionTitle>
          <p className="-mt-2 mb-3 text-[14.5px] leading-[22px] text-[#4A5565]">
            What you noticed at home, next to what the lab found. It goes in the PDF when you share results with your vet.
          </p>
          {logsFor(petId).length ? (
            <HealthLogList entries={logsFor(petId)} showPet={!petId} />
          ) : (
            <p className="rounded-[24px] border border-dashed border-[#19242B]/20 p-5 text-[14.5px] text-[#4A5565]">Nothing logged yet.</p>
          )}
        </section>
      ) : null}

      <PawpCard className="mt-8" />

      {shown.length ? (
        <Link
          href={href("/shop")}
          className="mt-6 flex items-center gap-4 rounded-[28px] border border-dashed border-[#19242B]/20 p-5"
        >
          <span className="flex-1">
            <span className="block text-[16px] font-bold">Test something new</span>
            <span className="block text-[14px] text-[#4A5565]">
              Fecal, oral or respiratory, on its own. No membership needed.
            </span>
          </span>
          <ArrowRight className="size-5 text-[#4A5565]" />
        </Link>
      ) : null}
    </Shell>
  );
}
