import Image from "next/image";
import Link from "next/link";
import { ArrowLeftRight, ArrowRight, BadgeCheck, ListChecks, Package, Plus, ScanLine } from "lucide-react";
import { getAppV2Home, myMemberships, petStatusFrom, type MyMembership } from "@petwealth/api";
import { MEMBERSHIP_PLAN_INFO, V2_LAB_FOOTNOTE, dollars, V2_MAX_PET_CHIPS, V2_PANEL_NAME, v2Counts, v2Date, v2Headline } from "@petwealth/domain";
import { PetPicker } from "@/components/v2/pet-picker";
import { PANEL_WORD, aKit, monthYear } from "@/components/v2/shop-copy";
import { Avatar, Card, Display, Eyebrow, FindingsBar, HeroBackdrop, PawpCard, ShopCard, Shell, StatusDot, href, resultColor } from "@/components/v2/ui";
import { requireAppV2 } from "@/lib/app-v2";

export const metadata = { title: "Home" };

const row = "flex items-center gap-4 rounded-[28px] bg-white p-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]";

export default async function V2Home({ searchParams }: { searchParams: Promise<{ pet?: string }> }) {
  const ctx = await requireAppV2("/v2");
  const [home, mine, sp] = await Promise.all([getAppV2Home(ctx), myMemberships(ctx), searchParams]);
  const pets = home.pets;
  // With no pet chosen, open on the pet with the newest result or a kit waiting.
  const busiest = home.results[0]?.petId ?? home.kitsAtHome[0]?.petId;
  const pet = pets.find((p) => p.id === sp.pet) ?? pets.find((p) => p.id === busiest) ?? pets[0];

  if (!pet) {
    return (
      <Shell tab="home">
        <Display className="mt-6 text-[44px] lg:text-[56px]">Welcome to Petwealth</Display>
        <p className="mt-3 text-[15.5px] leading-[23px] text-[#4A5565]">Add your pet, then register the kit that came in the mail.</p>
        <div className="mt-6 space-y-4">
          <Link href="/pets/new" className={row}>
            <IconDot>
              <Plus className="size-5" />
            </IconDot>
            <span className="flex-1 text-[16px] font-bold">Add your pet</span>
            <ArrowRight className="size-5 text-[#4A5565]" />
          </Link>
          <RegisterCard />
        </div>
        <PawpCard className="mt-9" />
      </Shell>
    );
  }

  const i = pets.indexOf(pet);
  const next = pets.length > 1 ? pets[(i + 1) % pets.length]! : null;
  // The result with findings if there is one, so a newer clear test on another panel doesn't hide it.
  const latest = petStatusFrom(home.results, pet.id).result;
  const waiting = home.kitsAtHome.find((k) => k.petId === pet.id) ?? null;
  const membership = mine.find((m) => m.petId === pet.id && m.state === "active") ?? null;

  return (
    <Shell tab="home" bleed pet={pet.id}>
      {/* Hero: the pet is the hero. */}
      <section className="relative h-[42dvh] min-h-[340px] overflow-hidden bg-[#19242B] text-white lg:h-[440px] lg:min-h-0 lg:rounded-[32px]">
        <HeroBackdrop pet={pet} />
        <div className="absolute inset-0 bg-gradient-to-b from-[#19242B]/45 via-transparent to-[#19242B]/80" />
        <div className="relative flex h-full flex-col px-5 pb-16 pt-10 lg:px-8 lg:pb-10 lg:pt-6">
          <div className="flex items-center justify-between gap-3">
            <Image src="/home/wordmark-plain-white.svg" alt="Petwealth" width={150} height={24} className="h-auto w-[132px] min-w-0 shrink lg:invisible" />
            <div className="flex items-center gap-2">
              {pets.length > V2_MAX_PET_CHIPS ? (
                <PetPicker pets={pets} current={pet} base="/v2" tone="hero" />
              ) : next ? (
                <Link
                  href={href(`?pet=${next.id}`)}
                  aria-label={`Switch to ${next.name}`}
                  className="inline-flex min-h-11 min-w-0 max-w-[160px] items-center gap-2 whitespace-nowrap rounded-full bg-[#19242B]/35 py-1 pl-1 pr-3.5 text-[14.5px] font-semibold ring-1 ring-white/45 backdrop-blur-sm hover:bg-[#19242B]/50"
                >
                  <Avatar pet={next} size={34} />
                  <span className="truncate">{next.name}</span>
                  <ArrowLeftRight className="size-4 shrink-0" />
                </Link>
              ) : null}
              <Link href="/pets/new" aria-label="Add a pet" className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-white/45 hover:bg-white/10">
                <Plus className="size-5" />
              </Link>
            </div>
          </div>
          <div className="mt-auto">
            <p className="text-[28px] font-semibold italic leading-[32px] tracking-[-0.01em] text-white/90 lg:text-[36px] lg:leading-[40px]">Long Live</p>
            <h1 className="break-words font-display text-[clamp(48px,17vw,72px)] leading-[0.95] tracking-[-0.04em] lg:text-[112px]">{pet.name}</h1>
            {pet.details ? <p className="mt-2 text-[15.5px] text-white/85">{pet.details}</p> : null}
            {membership ? (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#CAB3FF] px-3 py-1 text-[13px] font-bold text-[#19242B]">
                <BadgeCheck className="size-4" /> {MEMBERSHIP_PLAN_INFO[membership.plan].name} member
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <div className="relative -mt-8 rounded-t-[32px] bg-[#F8F2EA] px-5 pt-5 lg:mt-6 lg:rounded-none lg:px-0 lg:pt-0">
        <div className="lg:grid lg:grid-cols-2 lg:gap-6">
          {/* Latest result */}
          {latest ? (
            <Link href={href(latest.status === "ready" ? `/results/${latest.kitCode}` : `/kits/${latest.kitCode}`)} className="block">
              <Card className="h-full">
                <div className="flex items-center gap-2">
                  <StatusDot color={resultColor(latest)} />
                  <Eyebrow className="flex-1">
                    {V2_PANEL_NAME[latest.panel]} · {v2Date(latest.date, false)}
                  </Eyebrow>
                  <span className="flex size-10 items-center justify-center rounded-full bg-[#0E4655] text-white">
                    <ArrowRight className="size-4" />
                  </span>
                </div>
                <p className="mt-3 text-[26px] font-bold tracking-[-0.02em]">{v2Headline(latest)}</p>
                <FindingsBar result={latest} className="mt-4" />
                <p className="mt-3 text-[14.5px] text-[#4A5565]">{v2Counts(latest)}</p>
                {latest.status === "processing" ? <p className="mt-2 text-[12.5px] text-[#4A5565]">{V2_LAB_FOOTNOTE}</p> : null}
              </Card>
            </Link>
          ) : (
            <Card className="h-full">
              <Eyebrow>No results yet</Eyebrow>
              <p className="mt-3 text-[22px] font-bold leading-tight tracking-[-0.02em]">{pet.name}&apos;s first results will show up here</p>
              <p className="mt-2 text-[14.5px] leading-[22px] text-[#4A5565]">Results usually take 24 to 48 hours.*</p>
              <p className="mt-3 text-[12.5px] text-[#4A5565]">{V2_LAB_FOOTNOTE}</p>
            </Card>
          )}

          <div className="mt-6 space-y-4 lg:mt-0">
            {/* A kit at home: the next thing to do with it */}
            {waiting ? (
              <Link href={href(`/kits/${waiting.code}`)} className={row}>
                <IconDot>
                  <Package className="size-5" />
                </IconDot>
                <span className="flex-1">
                  <span className="block text-[16px] font-bold">
                    {pet.name}&apos;s {V2_PANEL_NAME[waiting.panel].toLowerCase()} kit is waiting
                  </span>
                  <span className="block text-[14px] text-[#4A5565]">{waiting.next === "ship"
                      ? "Pack the mailer and ship it to the lab."
                      : waiting.next === "register"
                        ? "Finish registering it to see the steps."
                        : "Collect the sample when you're ready."}</span>
                </span>
                <ArrowRight className="size-5 text-[#4A5565]" />
              </Link>
            ) : null}
            <Link href={href(`/plan?pet=${pet.id}`)} className={row}>
              <IconDot>
                <ListChecks className="size-5" />
              </IconDot>
              <span className="flex-1">
                <span className="block text-[16px] font-bold">{pet.name}&apos;s plan</span>
                <span className="block text-[14px] text-[#4A5565]">Next steps, brushing streak and a daily log.</span>
              </span>
              <ArrowRight className="size-5 text-[#4A5565]" />
            </Link>
            <MembershipCard pet={pet} membership={membership} />
            <RegisterCard />
            <ShopCard pet={pet.id} />
          </div>
        </div>

        <PawpCard className="mt-9" />
      </div>
    </Shell>
  );
}

function IconDot({ children }: { children: React.ReactNode }) {
  return <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#0E4655] text-white">{children}</span>;
}

function RegisterCard() {
  return (
    <Link href="/register" className={row}>
      <IconDot>
        <ScanLine className="size-5" />
      </IconDot>
      <span className="flex-1">
        <span className="block text-[16px] font-bold">Got a kit? Register it</span>
        <span className="block text-[14px] text-[#4A5565]">Scan the QR code on the tube to link it to your pet.</span>
      </span>
      <ArrowRight className="size-5 text-[#4A5565]" />
    </Link>
  );
}

const shortDate = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" }).format(new Date(iso));

/** A member's year at a glance, or the way in for a pet without a membership. */
function MembershipCard({ pet, membership }: { pet: { id: string; name: string }; membership: MyMembership | null }) {
  if (membership) {
    const kit = PANEL_WORD[membership.month6Panel];
    return (
      <Card>
        <Eyebrow>{MEMBERSHIP_PLAN_INFO[membership.plan].name} membership</Eyebrow>
        <p className="mt-2 text-[17px] font-bold leading-snug">
          {membership.month6Sent ? `${pet.name}'s month 6 ${kit} kit is on its way` : `Next: ${aKit(membership.month6Panel)} in ${monthYear(membership.month6At)}`}
        </p>
        <p className="mt-1 text-[14px] text-[#4A5565]">Renews {shortDate(membership.renewsAt)}</p>
      </Card>
    );
  }
  return (
    <Link href={href(`/membership?pet=${pet.id}`)} className={row}>
      <IconDot>
        <BadgeCheck className="size-5" />
      </IconDot>
      <span className="flex-1">
        <span className="block text-[16px] font-bold">Make it a membership</span>
        <span className="block text-[14px] text-[#4A5565]">Test {pet.name} twice a year and save up to {dollars(MEMBERSHIP_PLAN_INFO.complete.saveCents)}.</span>
      </span>
      <ArrowRight className="size-5 text-[#4A5565]" />
    </Link>
  );
}
