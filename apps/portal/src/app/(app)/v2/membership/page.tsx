import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarCheck, Package, RotateCcw } from "lucide-react";
import { getAppV2Home, membershipOffer, myMemberships, storeOptionsFromEnv } from "@petwealth/api";
import { MEMBERSHIP_PLAN_INFO, dollars, type MembershipPlan, type Panel } from "@petwealth/domain";
import { MembershipJoin } from "@/components/v2/membership-join";
import { PANEL_WORD, aKit, monthYear, productBlurb, productName } from "@/components/v2/shop-copy";
import { Avatar, Back, Card, Display, Eyebrow, SectionTitle, Shell, href } from "@/components/v2/ui";
import { requireAppV2 } from "@/lib/app-v2";

export const metadata = { title: "Membership" };

const FIRST_KITS: { panel: Panel; label: string }[] = [
  { panel: "fecal", label: "Fecal" },
  { panel: "oral", label: "Oral" },
  { panel: "respiratory", label: "Respiratory" },
];
const longDate = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" }).format(new Date(iso));

export default async function V2Membership({ searchParams }: { searchParams: Promise<{ pet?: string; plan?: string }> }) {
  const ctx = await requireAppV2("/v2/membership");
  const [home, sp] = await Promise.all([getAppV2Home(ctx), searchParams]);
  const pet = home.pets.find((p) => p.id === sp.pet) ?? home.pets[0];
  if (!pet) redirect("/pets/new");

  const [offer, mine] = await Promise.all([
    membershipOffer(ctx, pet.id, storeOptionsFromEnv()).catch((e: unknown) => {
      console.error("membership offer failed", e instanceof Error ? e.message : e);
      return null;
    }),
    myMemberships(ctx),
  ]);
  const planId: MembershipPlan = sp.plan === "essentials" ? "essentials" : "complete";
  const info = MEMBERSHIP_PLAN_INFO[planId];
  const checkout = offer ? offer[planId] : null;
  // From our own records, so a member still sees their membership when the store can't be read.
  const current = mine.find((m) => m.petId === pet.id && m.state === "active") ?? null;

  const steps =
    planId === "complete"
      ? [
          { Icon: Package, when: "Now", title: "Complete Health Kit", body: "Fecal, oral and respiratory testing in one box." },
          { Icon: RotateCcw, when: "Month 6", title: "A follow-up test", body: "Fecal unless you pick oral or respiratory. Sent automatically, so you can see what's changed." },
        ]
      : [
          { Icon: Package, when: "Now", title: "The kit you choose", body: "Fecal, oral or respiratory." },
          { Icon: RotateCcw, when: "Month 6", title: "A follow-up test", body: "The same test again, or pick another. Sent automatically, so you can see what's changed." },
        ];
  steps.push({ Icon: CalendarCheck, when: "All year", title: "An action plan and reminders", body: `What each result means for ${pet.name}, and a nudge when it's time to test.` });

  return (
    <Shell tab="home" pet={pet.id} buyBar={Boolean(checkout && !current)}>
      <div className="flex items-center gap-3">
        <Back to={`?pet=${pet.id}`} />
        <Avatar pet={pet} size={44} />
        <Eyebrow className="min-w-0 flex-1 truncate">Membership for {pet.name}</Eyebrow>
      </div>

      <Display className="mt-4 text-[32px] lg:mt-6 lg:text-[48px]">Stay ahead of {pet.name}&apos;s health, all year.</Display>
      <p className="mt-2 text-[15px] leading-[21px] text-[#4A5565]">Two tests a year, six months apart, so you can spot a change early.</p>

      {current ? (
        <Card className="mt-6">
          <Eyebrow>{MEMBERSHIP_PLAN_INFO[current.plan].name} member</Eyebrow>
          <p className="mt-2 text-[22px] font-bold leading-tight tracking-[-0.02em]">{pet.name} is already a member</p>
          <p className="mt-2 text-[14.5px] leading-[22px] text-[#4A5565]">
            {current.month6Sent
              ? `The month 6 ${PANEL_WORD[current.month6Panel]} kit is on its way.`
              : `Next up: ${aKit(current.month6Panel)} in ${monthYear(current.month6At)}.`}{" "}
            Renews {longDate(current.renewsAt)}.
          </p>
          <Link
            href={href(`/membership/manage?pet=${pet.id}`)}
            className="mt-5 inline-flex min-h-12 items-center rounded-full bg-[#0E4655] px-6 text-[15px] font-semibold text-white"
          >
            Manage membership
          </Link>
        </Card>
      ) : (
        <>
          {/* Plan toggle */}
          <nav className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-white p-1 shadow-[0_8px_24px_rgba(25,36,43,0.06)]" aria-label="Plan">
            {(["complete", "essentials"] as const).map((id) => (
              <Link
                key={id}
                href={href(`/membership?pet=${pet.id}&plan=${id}`)}
                aria-current={id === planId ? "page" : undefined}
                className={`flex min-h-11 items-center justify-center rounded-full text-[15px] font-semibold ${id === planId ? "bg-[#0E4655] text-white" : "text-[#19242B] hover:bg-[#F8F2EA]"}`}
              >
                {MEMBERSHIP_PLAN_INFO[id].name}
              </Link>
            ))}
          </nav>

          <Card className="mt-3">
            <div className="flex flex-wrap items-center gap-2">
              <Eyebrow className="flex-1">{info.name}</Eyebrow>
              <span className="rounded-full bg-[#CAB3FF]/45 px-3 py-1 text-[13px] font-bold text-[#19242B]">Save {dollars(info.saveCents)}</span>
            </div>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className="text-[36px] font-bold leading-none tracking-[-0.03em]">{dollars(info.priceCents)}</span>
              <span className="text-[15px] text-[#4A5565]">per pet, per year</span>
            </p>
            <p className="mt-2 text-[14px] text-[#4A5565]">
              The same tests bought one at a time: <s>{dollars(info.oneOffCents)}</s>
            </p>
          </Card>

          {checkout ? (
            <MembershipJoin
              key={planId}
              forms={checkout.forms}
              label={`Join ${info.name} for ${dollars(info.priceCents)} a year`}
              terms={`Renews every year at ${dollars(info.priceCents)} until you cancel.`}
              choices={
                planId === "essentials"
                  ? FIRST_KITS.map(({ panel, label }) => ({ panel, label, name: productName(pet.species, panel), blurb: productBlurb(pet.species, panel) }))
                  : undefined
              }
            />
          ) : (
            <Card className="mt-3">
              <p className="text-[16px] font-bold">{info.name} isn&apos;t available to join right now</p>
              <p className="mt-1 text-[14px] leading-[20px] text-[#4A5565]">Please try again soon, or write to us at support@petwealth.com.</p>
            </Card>
          )}
        </>
      )}

      <SectionTitle className="mt-7">Your year with {pet.name}</SectionTitle>
      <ol className="space-y-3">
        {steps.map(({ Icon, when, title, body }) => (
          <li key={when} className="flex gap-4 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#0E4655] text-white">
              <Icon className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-[12.5px] font-bold uppercase tracking-[0.12em] text-[#4A5565]">{when}</span>
              <span className="block text-[16px] font-bold">{title}</span>
              <span className="block text-[14px] leading-[20px] text-[#4A5565]">{body}</span>
            </span>
          </li>
        ))}
      </ol>

      {current ? null : (
        <p className={`mt-6 text-[12.5px] leading-[19px] text-[#4A5565] ${checkout ? "mb-10 lg:mb-0" : ""}`}>
          Renews every year at {dollars(info.priceCents)} until you cancel. Manage or cancel any time from your account on petwealth.com. Free shipping, with a prepaid return
          label in every kit.
        </p>
      )}
    </Shell>
  );
}
