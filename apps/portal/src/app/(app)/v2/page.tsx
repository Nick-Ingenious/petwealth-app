import Image from "next/image";
import Link from "next/link";
import { ArrowLeftRight, ArrowRight, BadgeCheck, Package, Plus, ScanLine } from "lucide-react";
import { getAppV2Home, getPetLog, myMemberships, petStatusFrom, shopOffer, storeOptionsFromEnv, type MyMembership } from "@petwealth/api";
import { COMPLETE_KIT_SAVE_CENTS, MEMBERSHIP_PLAN_INFO, PANEL_LABEL, V2_LAB_FOOTNOTE, type Species, dollars, V2_MAX_PET_CHIPS, V2_PANEL_NAME, v2Counts, v2Date, v2Headline } from "@petwealth/domain";
import { PetPicker } from "@/components/v2/pet-picker";
import { LogCard } from "@/components/v2/plan";
import { PANEL_WORD, aKit, monthYear, productImage } from "@/components/v2/shop-copy";
import { Avatar, Card, Display, Eyebrow, FindingsBar, HeroBackdrop, PawpCard, ReferCard, ShopCard, Shell, StatusDot, href, resultColor } from "@/components/v2/ui";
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
          <div className="flex items-start justify-between gap-3">
            <Image src="/home/wordmark-plain-white.svg" alt="Petwealth" width={150} height={24} className="mt-[11px] h-auto w-[132px] min-w-0 shrink lg:invisible" />
            <div className="flex items-start gap-2">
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
              <Link href="/pets/new" className="group flex shrink-0 flex-col items-center gap-1 whitespace-nowrap text-[12.5px] font-semibold leading-4">
                <span className="flex size-11 items-center justify-center rounded-full border-2 border-white/45 group-hover:bg-white/10">
                  <Plus className="size-5" aria-hidden />
                </span>
                Add Pet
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
            <LogCard log={await getPetLog(ctx, pet.id)} petName={pet.name} />
            <MembershipCard pet={pet} membership={membership} />
            <RegisterCard />
            <HomeShop pet={pet} />
            <ReferCard />
          </div>
        </div>

        <PawpCard className="mt-9" />
      </div>
    </Shell>
  );
}

/**
 * "Test one area anytime": the one-off kits for this pet's species as a row of cards, each opening
 * the Shop. If the store can't be read, it's the plain "Test something new" card.
 */
async function HomeShop({ pet }: { pet: { id: string; species: Species } }) {
  const items = await shopOffer(pet.species, storeOptionsFromEnv()).catch((e: unknown) => {
    console.error("home shop failed", e instanceof Error ? e.message : e);
    return [];
  });
  if (!items.length) return <ShopCard pet={pet.id} />;
  const shop = href(`/shop?pet=${pet.id}`);
  return (
    <section className="pt-2">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[19px] font-bold tracking-[-0.01em]">Test one area anytime</h2>
        <Link href={shop} className="text-[14px] font-semibold text-[#0E4655]">
          Shop all
        </Link>
      </div>
      <p className="mb-3 mt-1 text-[14px] text-[#4A5565]">One kit at a time, no membership needed.</p>
      <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-3 lg:mx-0 lg:px-0">
        {items.map((it) => {
          const name = it.testType === "complete" ? "Complete Health Kit" : `${PANEL_LABEL[it.testType]} Health Kit`;
          return (
            <Link key={it.testType} href={shop} aria-label={`${name}, ${dollars(it.priceCents)}`} className="w-[156px] shrink-0 rounded-[24px] bg-white p-3 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
              <span className="relative block aspect-[4/3] rounded-[16px] bg-[#EFE7DC]">
                <Image src={productImage(pet.species, it.testType)} alt="" fill sizes="156px" className="object-contain p-2" />
              </span>
              <span className="mt-2.5 block text-[14.5px] font-bold leading-[18px]">{name}</span>
              <span className="mt-0.5 block text-[14px] text-[#4A5565]">{dollars(it.priceCents)}</span>
              {it.testType === "complete" ? <span className="mt-0.5 block text-[12.5px] font-semibold text-[#0E4655]">Save {dollars(COMPLETE_KIT_SAVE_CENTS)}</span> : null}
            </Link>
          );
        })}
      </div>
    </section>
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
      <Link href={href(`/membership/manage?pet=${pet.id}`)} className={row} aria-label={`Manage ${pet.name}'s membership`}>
        <div className="min-w-0 flex-1">
          <Eyebrow>{MEMBERSHIP_PLAN_INFO[membership.plan].name} membership</Eyebrow>
          <span className="mt-2 block text-[17px] font-bold leading-snug">
            {membership.month6Sent ? `${pet.name}'s month 6 ${kit} kit is on its way` : `Next: ${aKit(membership.month6Panel)} in ${monthYear(membership.month6At)}`}
          </span>
          <span className="mt-1 block text-[14px] text-[#4A5565]">Renews {shortDate(membership.renewsAt)}</span>
        </div>
        <ArrowRight className="size-5 shrink-0 text-[#4A5565]" />
      </Link>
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
