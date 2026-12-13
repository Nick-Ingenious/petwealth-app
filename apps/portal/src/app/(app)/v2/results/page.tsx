import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PANEL_NAME, PETS, RESULTS, detectedCount, headline } from "@/components/v2/data";
import { Avatar, Display, Eyebrow, FindingsBar, Shell, StatusDot, href, PawpCard } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Results (v2 mockup)" };

export default async function V2Results({ searchParams }: { searchParams: Promise<{ pet?: string }> }) {
  requireMockups();
  const petId = (await searchParams).pet;
  const shown = RESULTS.filter((r) => !petId || r.petId === petId);

  return (
    <Shell tab="results">
      <Display className="text-[44px] lg:text-[56px]">Results</Display>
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
            <Link key={r.id} href={href(`/results/${r.id}`)} className="block rounded-[28px] bg-white p-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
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

      <PawpCard className="mt-8" />

      <Link href={href("/shop")} className="mt-6 flex items-center gap-4 rounded-[28px] border border-dashed border-[#19242B]/20 p-5">
        <span className="flex-1">
          <span className="block text-[16px] font-bold">Test something new</span>
          <span className="block text-[14px] text-[#4A5565]">Fecal, oral or respiratory, on its own. No membership needed.</span>
        </span>
        <ArrowRight className="size-5 text-[#4A5565]" />
      </Link>
    </Shell>
  );
}
