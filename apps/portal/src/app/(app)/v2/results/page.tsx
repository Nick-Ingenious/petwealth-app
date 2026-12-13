import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getAppV2Home, petStatusFrom, type AppV2Result } from "@petwealth/api";
import { V2_LAB_FOOTNOTE, V2_MAX_PET_CHIPS, V2_PANEL_NAME, V2_STATUS, v2Counts, v2Date, v2Headline } from "@petwealth/domain";
import { PetPicker, type PickerPet } from "@/components/v2/pet-picker";
import { Avatar, Display, Eyebrow, FindingsBar, PawpCard, SHOP_URL, ShopCard, Shell, StatusDot, href, resultColor } from "@/components/v2/ui";
import { requireAppV2 } from "@/lib/app-v2";

export const metadata = { title: "Results" };

/** Where a result card opens: the report when it's ready, the kit while it's at the lab. */
const resultHref = (r: AppV2Result) => href(r.status === "ready" ? `/results/${r.kitCode}` : `/kits/${r.kitCode}`);

export default async function V2Results({ searchParams }: { searchParams: Promise<{ pet?: string }> }) {
  const ctx = await requireAppV2("/v2/results");
  const [home, sp] = await Promise.all([getAppV2Home(ctx), searchParams]);
  const pets = home.pets;
  const current = pets.find((p) => p.id === sp.pet);
  const many = pets.length > V2_MAX_PET_CHIPS;
  const shown = home.results.filter((r) => !current || r.petId === current.id);
  const petOf = (r: AppV2Result) => pets.find((p) => p.id === r.petId);

  return (
    <Shell tab="results" pet={current?.id}>
      <Display className="text-[44px] lg:text-[56px]">Results</Display>
      {home.results.length ? (
        <>
          {many ? (
            <div className="mt-5">
              <PetPicker pets={pets} current={current} base="/v2/results" allHref="/v2/results" />
            </div>
          ) : pets.length > 1 ? (
            <div className="-mx-5 mt-5 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:px-0">
              {[{ id: undefined, name: "All pets" }, ...pets].map((p) => (
                <Link
                  key={p.id ?? "all"}
                  href={href(p.id ? `/results?pet=${p.id}` : "/results")}
                  aria-current={current?.id === p.id ? "page" : undefined}
                  className={`shrink-0 rounded-full px-4 py-2 text-[14.5px] font-semibold ${current?.id === p.id ? "bg-[#19242B] text-white" : "bg-white text-[#19242B] ring-1 ring-[#19242B]/10"}`}
                >
                  {p.name}
                </Link>
              ))}
            </div>
          ) : null}

          {many && !current ? (
            <AllPetsSummary pets={pets} results={home.results} />
          ) : shown.length ? (
            <div className="mt-6 grid gap-3 lg:grid-cols-2">
              {shown.map((r) => (
                <ResultCard key={r.kitCode} r={r} pet={petOf(r)} />
              ))}
            </div>
          ) : (
            <p className="mt-6 rounded-[24px] bg-white p-5 text-[15px] text-[#4A5565] shadow-[0_8px_24px_rgba(25,36,43,0.06)]">No results for {current?.name} yet.</p>
          )}
        </>
      ) : (
        <section className="mt-6 flex flex-col items-center rounded-[28px] bg-white px-5 pb-6 pt-8 text-center shadow-[0_8px_24px_rgba(25,36,43,0.06)] lg:px-10">
          <Image src="/home/empty-state-illustration.png" alt="A Petwealth test kit box" width={317} height={237} className="h-auto w-full max-w-[316px]" priority />
          <h2 className="mt-4 max-w-[18ch] text-balance text-[26px] font-bold leading-[1.2] tracking-[-0.01em]">Start with your pet&apos;s first health check</h2>
          <p className="mt-2 max-w-[34ch] text-[15px] leading-[22px] text-[#4A5565]">Understand what&apos;s happening beneath the surface, before symptoms appear.</p>
          <div className="mt-6 grid w-full max-w-[440px] grid-cols-2 gap-3">
            <a href={SHOP_URL} target="_blank" rel="noopener noreferrer" className="flex min-h-[52px] items-center justify-center rounded-full bg-white px-3 text-[15px] font-semibold ring-1 ring-[#19242B]/15">
              Order a test kit
            </a>
            <Link href="/register" className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-full bg-[#19242B] px-3 text-[15px] font-semibold text-white">
              Register a kit <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>
      )}

      <PawpCard className="mt-8" />
      {home.results.length ? <ShopCard className="mt-6" /> : null}
    </Shell>
  );
}

/** One test as a card: pet, test and date, headline, findings bar and counts. */
function ResultCard({ r, pet }: { r: AppV2Result; pet?: PickerPet }) {
  return (
    <Link href={resultHref(r)} className="block min-w-0 rounded-[28px] bg-white p-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
      <div className="flex items-center gap-3">
        {pet ? <Avatar pet={pet} size={36} /> : null}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <StatusDot color={resultColor(r)} />
            <Eyebrow>
              {V2_PANEL_NAME[r.panel]} · {v2Date(r.date)}
            </Eyebrow>
          </div>
          <p className="truncate text-[13.5px] text-[#4A5565]">{[pet?.name, r.kitName].filter(Boolean).join(" · ")}</p>
        </div>
        <ArrowRight className="size-5 shrink-0 text-[#4A5565]" />
      </div>
      <p className="mt-3 text-[22px] font-bold tracking-[-0.02em]">{v2Headline(r)}</p>
      <FindingsBar result={r} className="mt-3" />
      <p className="mt-2.5 text-[13.5px] text-[#4A5565]">{v2Counts(r)}</p>
      {r.status === "processing" ? <p className="mt-1.5 text-[12px] text-[#4A5565]">{V2_LAB_FOOTNOTE}</p> : null}
    </Link>
  );
}

const DOT = { attention: V2_STATUS.detected, pending: V2_STATUS.pending, clear: V2_STATUS.clear, none: V2_STATUS.none } as const;
const LABEL = { attention: "Need a look", pending: "At the lab", clear: "All clear", none: "No tests yet" } as const;

/**
 * "All pets" for an account with many: counts first, then the pets that need a look as full cards,
 * then everyone else as compact rows (at the lab, all clear, no tests yet), each opening that pet.
 */
function AllPetsSummary({ pets, results }: { pets: PickerPet[]; results: AppV2Result[] }) {
  const latest = (p: PickerPet) => petStatusFrom(results, p.id).result ?? undefined;
  const by = (k: PickerPet["status"]) => pets.filter((p) => p.status === k).sort((a, b) => a.name.localeCompare(b.name));
  const attention = by("attention");
  const noun = pets.every((p) => p.species === "dog") ? "dogs" : pets.every((p) => p.species === "cat") ? "cats" : "pets";
  const rows = [
    ["pending", "At the lab", by("pending")],
    ["clear", "All clear", by("clear")],
    ["none", "No tests yet", by("none")],
  ] as const;

  return (
    <>
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        {(
          [
            ["Need a look", attention.length, V2_STATUS.detected, "#attention"],
            ["At the lab", rows[0][2].length, V2_STATUS.pending, "#pending"],
            ["All clear", rows[1][2].length, V2_STATUS.clear, "#clear"],
          ] as const
        ).map(([label, n, c, to]) => (
          <a key={label} href={to} className="rounded-[20px] bg-white p-3.5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
            <span className="block font-display text-[34px] leading-none tracking-[-0.02em]">{n}</span>
            <span className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#4A5565]">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: c }} />
              {label}
            </span>
          </a>
        ))}
      </div>
      <p className="mt-3 text-[13.5px] text-[#4A5565]">
        Latest test for each of your {pets.length} {noun}, {results.length} {results.length === 1 ? "result" : "results"} in all.
      </p>

      {attention.length ? (
        <section id="attention" className="mt-7 scroll-mt-6">
          <h2 className="text-[19px] font-bold">Need a look</h2>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {attention.map((p) => (
              <ResultCard key={p.id} r={latest(p)!} pet={p} />
            ))}
          </div>
        </section>
      ) : null}

      {rows.map(([id, title, list]) =>
        list.length ? (
          <section key={id} id={id} className="mt-7 scroll-mt-6">
            <h2 className="text-[19px] font-bold">
              {title} <span className="font-normal text-[#4A5565]">({list.length})</span>
            </h2>
            <ul className="mt-3 divide-y divide-[#19242B]/[0.07] overflow-hidden rounded-[24px] bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
              {list.map((p) => {
                const r = latest(p);
                return (
                  <li key={p.id}>
                    <Link href={href(`/results?pet=${p.id}`)} className="flex min-h-[60px] items-center gap-3 px-4 py-2.5 hover:bg-[#19242B]/[0.03]">
                      <Avatar pet={p} size={36} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-bold">{p.name}</span>
                        <span className="block truncate text-[13px] text-[#4A5565]">{r ? `${V2_PANEL_NAME[r.panel]} · ${v2Date(r.date, false)}` : "No tests yet"}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 text-[13px] text-[#4A5565]">
                        <span className="size-2.5 rounded-full" style={{ background: DOT[p.status] }} />
                        {LABEL[p.status]}
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-[#4A5565]" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null,
      )}
    </>
  );
}
