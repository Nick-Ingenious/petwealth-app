import Image from "next/image";
import Link from "next/link";
import { ArrowLeftRight, ArrowRight, CalendarClock, Check, Gift, Lock, Package, Plus, ScanLine } from "lucide-react";
import { ALL_RESULTS, JOURNEY, KIT_WINDOW_DAYS, PENDING_KIT, kitWindow, MAX_PET_CHIPS, PRODUCTS, accountPets, membershipPerks, type Pet, detectedCount, headline, petById, planById, PANEL_NAME } from "@/components/v2/data";
import { Avatar, Card, PawpCard, TestPrice, Eyebrow, FindingsBar, PetPhoto, SectionTitle, Shell, StatusDot, href, money } from "@/components/v2/ui";
import { LogCard } from "@/components/v2/log-card";
import { PetPicker } from "@/components/v2/pet-picker";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Home (v2 mockup)" };

export default async function V2Home({ searchParams }: { searchParams: Promise<{ pet?: string }> }) {
  requireMockups();
  const pet = petById((await searchParams).pet);
  const pets = accountPets(pet.id);
  const other = pets.find((p) => p.id !== pet.id)!;
  const latest = ALL_RESULTS().find((r) => r.petId === pet.id)!;
  const plan = planById("complete");
  /** The first upcoming step of the membership year: the next test and when. */
  const nextTest = JOURNEY.steps.find((s) => s.state === "next")!;
  const n = detectedCount(latest);
  const { day: kitDay, left: kitLeft } = kitWindow();

  return (
    <Shell tab="home" bleed pet={pet.id}>
      {/* Hero: the pet is the hero. */}
      <section className="relative h-[42dvh] min-h-[340px] overflow-hidden bg-[#19242B] text-white lg:h-[440px] lg:min-h-0 lg:rounded-[32px]">
        {pet.photo ? (
          <PetPhoto pet={pet} priority focus="5% 40%" sizes="(min-width: 1024px) 860px, 480px" />
        ) : (
          /* No photo yet: a deep teal to ink wash, so the white name reads clearly. */
          <span className="absolute inset-0 bg-[radial-gradient(120%_90%_at_85%_10%,#2C6A78_0%,#0E4655_45%,#19242B_100%)]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#19242B]/45 via-transparent to-[#19242B]/80" />
        <div className="relative flex h-full flex-col px-5 pb-16 pt-6 lg:px-8 lg:pb-10">
          <div className="flex items-center justify-between">
            <Image src="/home/wordmark-plain-white.svg" alt="Petwealth" width={150} height={24} className="h-auto w-[150px] min-w-0 shrink lg:invisible" />
            <div className="flex items-center gap-2">
              {/* Both circles are 44px outside to outside: 40px avatar plus its 2px white ring. */}
              {pets.length > MAX_PET_CHIPS ? (
                <PetPicker pets={pets} current={pet} base="/v2" tone="hero" />
              ) : (
                <Link
                  href={href(`?pet=${other.id}`)}
                  aria-label={`Switch to ${other.name}`}
                  className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#19242B]/35 py-1 pl-1 pr-3.5 text-[14.5px] font-semibold ring-1 ring-white/45 backdrop-blur-sm hover:bg-[#19242B]/50"
                >
                  <Avatar pet={other} size={34} />
                  {other.name}
                  <ArrowLeftRight className="size-4" />
                </Link>
              )}
              <Link href={href("/pets/new")} aria-label="Add a pet" className="flex size-11 items-center justify-center rounded-full border-2 border-white/45 hover:bg-white/10">
                <Plus className="size-5" />
              </Link>
            </div>
          </div>
          <div className="mt-auto">
            <p className="text-[28px] font-semibold italic leading-[32px] tracking-[-0.01em] text-white/90 lg:text-[36px] lg:leading-[40px]">Long Live</p>
            <h1 className="font-display text-[72px] leading-[0.95] tracking-[-0.04em] lg:text-[112px]">{pet.name}</h1>
            <p className="mt-2 text-[15.5px] text-white/85">
              {pet.breed} · {pet.age} · {pet.weight}
            </p>
          </div>
        </div>
      </section>

      <div className="relative -mt-8 rounded-t-[32px] bg-[#F8F2EA] px-5 pt-5 lg:mt-6 lg:rounded-none lg:px-0 lg:pt-0">
        <div className="lg:grid lg:grid-cols-2 lg:gap-6">
          {/* Latest result */}
          <Link href={href(`/results/${latest.id}`)} className="block">
            <Card className="h-full">
              <div className="flex items-center gap-2">
                <StatusDot result={latest} />
                <Eyebrow className="flex-1">
                  {PANEL_NAME[latest.panel]} · {latest.date.replace(/, \d{4}$/, "")}
                </Eyebrow>
                <span className="flex size-10 items-center justify-center rounded-full bg-[#0E4655] text-white">
                  <ArrowRight className="size-4" />
                </span>
              </div>
              <p className="mt-3 text-[26px] font-bold tracking-[-0.02em]">{headline(latest)}</p>
              <FindingsBar result={latest} className="mt-4" />
              <p className="mt-3 text-[14.5px] text-[#4A5565]">
                {latest.status === "processing"
                  ? "Usually 24 to 48 hours once your sample reaches our lab"
                  : latest.findings.length
                    ? `${n} detected · ${latest.tested - n} not detected · ${latest.tested} tested`
                    : `Nothing detected · ${latest.tested} tested`}
              </p>
            </Card>
          </Link>

          {/* The two main actions: register a kit, then membership */}
          <div className="mt-6 lg:mt-0">
          {/* A kit waiting at home: nudge to collect it inside its 90-day window */}
          {pet.id === PENDING_KIT.petId ? (
            <Link href={href(`/kits/${PENDING_KIT.code}`)} className="mb-4 block rounded-[28px] bg-white p-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
              <span className="flex items-center gap-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#0E4655] text-white">
                  <Package className="size-5" />
                </span>
                <span className="flex-1">
                  <span className="block text-[16px] font-bold">
                    {pet.name}&apos;s {PANEL_NAME.fecal.toLowerCase()} kit is waiting
                  </span>
                  <span className="block text-[14px] text-[#4A5565]">
                    Collect and send it within {kitLeft} days for the most accurate results.
                  </span>
                </span>
                <ArrowRight className="size-5 text-[#4A5565]" />
              </span>
              <span className="mt-4 block h-2 overflow-hidden rounded-full bg-[#19242B]/[0.07]" aria-hidden>
                <span className="block h-full rounded-full bg-[#0E4655]" style={{ width: `${(kitDay / KIT_WINDOW_DAYS) * 100}%` }} />
              </span>
              <span className="mt-2 flex justify-between text-[13.5px]">
                <span className="text-[#4A5565]">
                  Day {kitDay} of {KIT_WINDOW_DAYS}
                </span>
                <span className="font-semibold">Collect the sample</span>
              </span>
            </Link>
          ) : null}

          {/* Got a kit in hand */}
          <Link href={href("/register")} className="flex items-center gap-4 rounded-[28px] bg-white p-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#0E4655] text-white">
              <ScanLine className="size-5" />
            </span>
            <span className="flex-1">
              <span className="block text-[16px] font-bold">Got a kit? Register it</span>
              <span className="block text-[14px] text-[#4A5565]">Scan the QR code on the tube to link it to your pet.</span>
            </span>
            <ArrowRight className="size-5 text-[#4A5565]" />
          </Link>

            {/* Membership year, or the way in for a pet without one */}
            {pet.member ? (
              <Link href={href("/plan")} className="mt-4 flex items-center gap-4 rounded-[28px] bg-white p-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#F1EBFF] text-[#0E4655]">
                  <CalendarClock className="size-5" />
                </span>
                <span className="flex-1">
                  <span className="block text-[12.5px] font-bold uppercase tracking-[0.08em] text-[#4A5565]">Next scheduled test</span>
                  <span className="mt-0.5 block text-[16px] font-bold">{nextTest.title}</span>
                  <span className="block text-[14px] text-[#4A5565]">{nextTest.when} · included in {pet.name}&apos;s membership</span>
                </span>
                <ArrowRight className="size-5 text-[#4A5565]" />
              </Link>
            ) : (
              <MembershipPreview pet={pet} price={plan.price} save={plan.save} />
            )}

            {/* Log: brushing, poop, gums and the rest */}
            <LogCard pet={pet} className="mt-4" />

            {/* Refer */}
            <Link href={href("/refer")} className="relative mt-4 block overflow-hidden rounded-[28px] bg-[#CAB3FF] p-6 text-[#19242B] shadow-[0_8px_24px_rgba(25,36,43,0.08)]">
              <Gift aria-hidden className="absolute -right-4 -top-4 size-28 rotate-12 text-[#19242B]/[0.07]" strokeWidth={1.5} />
              <span className="block text-[12.5px] font-bold uppercase tracking-[0.1em] text-[#19242B]/70">Refer a friend</span>
              <span className="mt-2 block font-display text-[34px] leading-[1.02] tracking-[-0.02em]">Give $30, get $30</span>
              <span className="mt-2 block max-w-[34ch] text-[15px] leading-[22px] text-[#19242B]/80">
                Your friend gets $30 off their first order. You get $30 off your next, for every friend who buys.
              </span>
              <span className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#19242B] px-5 text-[15.5px] font-semibold text-white">
                Share your link
                <ArrowRight className="size-4" />
              </span>
            </Link>
          </div>
        </div>

        {/* One-off tests: a reason to buy again without joining */}
        <SectionTitle className="mt-9" right={<Link href={href(`/shop?pet=${pet.id}`)} className="text-[14.5px] font-semibold text-[#0E4655]">Shop all</Link>}>
          Test one area anytime
        </SectionTitle>
        {pet.member ? <p className="-mt-2 mb-3 text-[14px] text-[#4A5565]">20% off every test with {pet.name}&apos;s membership.</p> : null}
        <div className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
          {PRODUCTS.map((p) => (
            <Link key={p.id} href={href(`/shop/${p.id}?pet=${pet.id}`)} className="w-[156px] shrink-0 snap-start rounded-[24px] bg-white p-3 shadow-[0_8px_24px_rgba(25,36,43,0.06)] lg:w-auto">
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-[#F3ECE3]">
                <Image
                  src={p.id === "complete" ? "/home/explore-box.png" : `/kits/${pet.species}-${p.id}.webp`}
                  alt=""
                  fill
                  sizes="160px"
                  className="object-contain p-2"
                />
              </div>
              <p className="mt-2.5 text-[14.5px] font-bold leading-tight">{p.id === "complete" ? "Complete Health Kit" : PANEL_NAME[p.id]}</p>
              <p className="text-[13.5px] text-[#4A5565]">
                <TestPrice product={p} pet={pet} />
              </p>
            </Link>
          ))}
        </div>

        {/* 24/7 vet */}
        <PawpCard className="mt-9" />

      </div>
    </Shell>
  );
}

type Step = { state: "done" | "now" | "next" | "locked"; title: string; when: string };

const KAIA_YEAR: Step[] = [
  { state: "done", title: "Complete Kit", when: "Dec 2026" },
  { state: "now", title: "Oral test", when: "Jun 2027" },
  { state: "next", title: "Renews", when: "Dec 2027" },
];

/** The membership year as three circles. "locked" is the non-member preview: lilac, with a lock. */
function YearTimeline({ steps = KAIA_YEAR }: { steps?: Step[] }) {
  return (
    <div className="relative grid grid-cols-3 text-center">
      <span className="absolute left-[16.6%] right-[16.6%] top-[19px] h-px bg-[#19242B]/15" />
      {steps.map((s) => (
        <div key={s.title} className="relative flex flex-col items-center">
          {s.state === "done" ? (
            <span className="flex size-10 items-center justify-center rounded-full bg-[#0E4655] text-white">
              <Check className="size-5" strokeWidth={2.5} />
            </span>
          ) : s.state === "now" ? (
            <span className="size-10 rounded-full border-[2.5px] border-[#0E4655] bg-[#F8F2EA]" />
          ) : s.state === "locked" ? (
            <span className="flex size-10 items-center justify-center rounded-full border-2 border-dashed border-[#9C84E8] bg-[#F1EBFF] text-[#5B3FA8]">
              <Lock className="size-4" strokeWidth={2.25} />
            </span>
          ) : (
            <span className="size-10 rounded-full border-2 border-dashed border-[#19242B]/30 bg-[#F8F2EA]" />
          )}
          <span className="mt-2 text-[15px] font-semibold">{s.title}</span>
          <span className="text-[13.5px] text-[#4A5565]">{s.when}</span>
        </div>
      ))}
    </div>
  );
}

/** For a pet without a membership: the same year, as a preview of what joining adds, then the perks and the way in. */
function MembershipPreview({ pet, price, save }: { pet: Pet; price: number; save: number }) {
  const perks = membershipPerks(pet);
  return (
    <div className="mt-6">
      <SectionTitle>
        {pet.name}&apos;s year with membership
      </SectionTitle>
      <YearTimeline
        steps={[
          { state: "locked", title: "Complete Kit", when: "When you join" },
          { state: "locked", title: "Follow-up", when: "Month 6" },
          { state: "locked", title: "Renews", when: "Month 12" },
        ]}
      />
      <Card className="mt-5">
        <ul className="space-y-4">
          {perks.map((p) => (
            <li key={p.title} className="flex gap-3">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#CAB3FF] text-[#19242B]">
                <Check className="size-3.5" strokeWidth={3} />
              </span>
              <span>
                <span className="block text-[15.5px] font-bold">{p.title}</span>
                <span className="block text-[14px] leading-[21px] text-[#4A5565]">{p.body}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-5 border-t border-[#19242B]/10 pt-4 text-[15px]">
          <span className="text-[20px] font-bold">{money(price)}</span> a year · <span className="font-semibold text-[#155C36]">save {money(save)}</span>
        </p>
        <Link href={href(`/membership?pet=${pet.id}`)} className="mt-4 flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#0E4655] px-5 text-[16px] font-semibold text-white">
          Add {pet.name} to membership <ArrowRight className="size-4" />
        </Link>
        <Link href={href(`/membership?pet=${pet.id}&plan=essentials`)} className="mt-3 block text-center text-[14.5px] font-semibold text-[#0E4655]">
          Or test twice a year with Essentials
        </Link>
      </Card>
    </div>
  );
}
