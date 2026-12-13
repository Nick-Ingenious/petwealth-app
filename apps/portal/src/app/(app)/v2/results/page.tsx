import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ALL_RESULTS, BREEDER, MAX_PET_CHIPS, PANEL_NAME, PETS, STATUS, accountPets, detectedCount, headline, petStatus, type Pet, type Result } from "@/components/v2/data";
import { PetPicker } from "@/components/v2/pet-picker";
import {
  Avatar,
  Display,
  Eyebrow,
  FindingsBar,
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
  searchParams: Promise<{ pet?: string; empty?: string; account?: string }>;
}) {
  requireMockups();
  const sp = await searchParams;
  const petId = sp.pet;
  // The account's pets: the household, or the sample breeder (?account=breeder) with 30 dogs.
  const pets = accountPets(petId, sp.account);
  const many = pets.length > MAX_PET_CHIPS;
  const breeder = pets !== PETS;
  const current = pets.find((p) => p.id === petId);
  const pool = ALL_RESULTS().filter((r) => pets.some((p) => p.id === r.petId));
  // ?empty=1 shows a brand-new customer with no tests yet.
  const shown = sp.empty ? [] : pool.filter((r) => !petId || r.petId === petId);

  return (
    <Shell tab="results" pet={petId ?? (breeder ? pets[0]!.id : undefined)}>
      {breeder ? <Eyebrow>{BREEDER.name}</Eyebrow> : null}
      <Display className="text-[44px] lg:text-[56px]">Results</Display>
      {shown.length && many ? (
        <>
          <div className="mt-5">
            <PetPicker pets={pets} current={current} base="/v2/results" allHref={breeder ? "/v2/results?account=breeder" : "/v2/results"} />
          </div>
          {current ? (
            <div className="mt-6 grid gap-3 lg:grid-cols-2">
              {shown.map((r) => (
                <ResultCard key={r.id} r={r} pet={current} />
              ))}
            </div>
          ) : (
            <AllPetsSummary pets={pets} results={shown} />
          )}
        </>
      ) : shown.length ? (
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
            {shown.map((r) => (
              <ResultCard key={r.id} r={r} pet={PETS.find((p) => p.id === r.petId)!} />
            ))}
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

/** One test result as a card: pet, test and date, headline, findings bar and counts. */
function ResultCard({ r, pet }: { r: Result; pet: Pet }) {
  const n = detectedCount(r);
  return (
    <Link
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
}

const DOT = { attention: STATUS.detected, pending: STATUS.pending, clear: STATUS.clear, none: "#C9C2B8" } as const;

/**
 * "All dogs" for an account with many pets: counts first, then the pets that need a look as full
 * cards, then everyone else as compact rows (at the lab, then all clear), each opening that pet.
 */
function AllPetsSummary({ pets, results }: { pets: Pet[]; results: Result[] }) {
  const latest = (p: Pet) => petStatus(p.id);
  const by = (k: "attention" | "pending" | "clear") => pets.filter((p) => latest(p).status === k).sort((a, b) => a.name.localeCompare(b.name));
  const attention = by("attention");
  const pending = by("pending");
  const clear = by("clear");
  const noun = pets.every((p) => p.species === "dog") ? "dogs" : "pets";

  return (
    <>
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        {(
          [
            ["Need a look", attention.length, STATUS.detected, "#attention"],
            ["At the lab", pending.length, STATUS.pending, "#pending"],
            ["All clear", clear.length, STATUS.clear, "#clear"],
          ] as const
        ).map(([label, n, c, to]) => (
          <a key={label} href={to} className="rounded-[20px] bg-white p-3.5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
            <span className="block font-display text-[34px] leading-none tracking-[-0.02em]">{n}</span>
            <span className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#4A5565]">
              <span className="size-2.5 rounded-full" style={{ background: c }} />
              {label}
            </span>
          </a>
        ))}
      </div>
      <p className="mt-3 text-[13.5px] text-[#4A5565]">
        Latest test for each of your {pets.length} {noun}, {results.length} results in all.
      </p>

      {attention.length ? (
        <section id="attention" className="mt-7 scroll-mt-6">
          <h2 className="text-[19px] font-bold">Need a look</h2>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {attention.map((p) => (
              <ResultCard key={p.id} r={latest(p).result!} pet={p} />
            ))}
          </div>
        </section>
      ) : null}

      {(
        [
          ["pending", "At the lab", pending],
          ["clear", "All clear", clear],
        ] as const
      ).map(([id, title, list]) =>
        list.length ? (
          <section key={id} id={id} className="mt-7 scroll-mt-6">
            <h2 className="text-[19px] font-bold">
              {title} <span className="font-normal text-[#4A5565]">({list.length})</span>
            </h2>
            <ul className="mt-3 divide-y divide-[#19242B]/[0.07] overflow-hidden rounded-[24px] bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
              {list.map((p) => {
                const s = latest(p);
                return (
                  <li key={p.id}>
                    <Link href={href(`/results?pet=${p.id}`)} className="flex min-h-[60px] items-center gap-3 px-4 py-2.5 hover:bg-[#19242B]/[0.03]">
                      <Avatar pet={p} size={36} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-bold">{p.name}</span>
                        <span className="block truncate text-[13px] text-[#4A5565]">
                          {s.result ? `${PANEL_NAME[s.result.panel]} · ${s.result.date.replace(", 2026", "")}` : "No tests yet"}
                          {p.group ? ` · ${p.group}` : ""}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 text-[13px] text-[#4A5565]">
                        <span className="size-2.5 rounded-full" style={{ background: DOT[s.status] }} />
                        {s.label}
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
