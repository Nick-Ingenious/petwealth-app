import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MEMBERSHIP } from "./data";
import { Eyebrow } from "./ui";

/** Refer-a-friend card: dashboard recommendations and the results page. */
export function ReferCard({ variant = "home" }: { variant?: "home" | "results" }) {
  return (
    <section className="overflow-hidden rounded-[25px] p-5 text-white" style={{ background: "linear-gradient(180deg, #19242B 0%, #143E4A 100%)" }}>
      <Eyebrow light>Refer a friend</Eyebrow>
      <h3 className="mt-2 font-display text-[26px] leading-[31px] tracking-[-0.03em]">
        {variant === "results" ? (
          <>
            Know a pet parent who&apos;d want answers too? <em className="text-[#CAB3FF]">Give 20%, get 20%.</em>
          </>
        ) : (
          <>
            Give 20%. <em className="text-[#CAB3FF]">Get 20%.</em>
          </>
        )}
      </h3>
      <p className="mt-2 text-[14px] leading-[21px] text-white/80">Your friend gets 20% off their first order. You get 20% off your next one.</p>
      <Link href={"/refer" as never} className="mt-4 flex h-11 items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-[#19242B]">
        Invite friends <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}

/** Membership card: dashboard recommendations and the results page. */
export function PlanCard({ variant = "home", panel }: { variant?: "home" | "results"; panel?: string }) {
  const href = panel ? `/plans?test=${panel}` : "/plans";
  return (
    <section className="overflow-hidden rounded-[25px] bg-[#F3ECE3] p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <Eyebrow>{MEMBERSHIP.name}</Eyebrow>
          <h3 className="mt-2 font-display text-[24px] leading-[29px] tracking-[-0.03em] text-[#19242B]">
            {variant === "results" ? "Make prevention a routine." : MEMBERSHIP.headline}
          </h3>
        </div>
        <Image src="/home/explore-box.png" alt="" width={1100} height={733} className="h-16 w-auto shrink-0 object-contain" />
      </div>
      <p className="mt-2 text-[14px] leading-[21px] text-[#4A5565]">
        {variant === "results"
          ? "See how this result changes over time. Members get regular health checks, a timeline of every result and clear next steps."
          : "Regular at-home health checks, a timeline of every result and clear next steps, in one membership."}
      </p>
      <Link href={href as never} className="mt-4 flex h-11 items-center justify-center gap-2 rounded-full bg-[#19242B] text-sm font-semibold text-white">
        Explore membership <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}

/** The two cards, stacked, for under the "Next recommended test" card on a released result. */
export function ResultsRevenueCards({ panel }: { panel: string }) {
  return (
    <div className="space-y-4">
      <PlanCard variant="results" panel={panel} />
      <ReferCard variant="results" />
    </div>
  );
}

/** "Stay ahead of Tuffy's health." for one pet, "your pet's" otherwise. */
function healthOf(petName?: string | null) {
  return petName ? `${petName}’s health.` : "your pet’s health.";
}

/** Home carousel slide (phones), right after the tests slide. Light background, like the Explore slide. */
export function MembershipSlide({ petName }: { petName?: string | null }) {
  return (
    <div className="flex h-full w-full shrink-0 snap-start flex-col items-center justify-center bg-[#F3ECE3] px-6 pb-20 pt-14 text-center">
      <Image src="/home/explore-box.png" alt="" width={1100} height={733} className="h-36 w-auto object-contain" />
      <Eyebrow className="mt-3">{MEMBERSHIP.name}</Eyebrow>
      <h2 className="mt-2 font-display text-[28px] leading-[32px] tracking-[-0.03em] text-[#19242B]">
        Stay ahead of <em className="text-[#0E4655]">{healthOf(petName)}</em>
      </h2>
      <p className="mt-2 max-w-[330px] text-sm leading-[21px] text-[#4B5563]">Regular at-home health checks, a timeline of every result and clear next steps, in one membership.</p>
      <Link href={"/plans" as never} className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-[#19242B] px-6 text-sm font-semibold text-white">
        Explore membership <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}

/** Home carousel slide (phones): the referral offer on the dark brand gradient. */
export function ReferSlide() {
  return (
    <div
      className="flex h-full w-full shrink-0 snap-start flex-col items-center justify-center px-6 pb-20 pt-14 text-center text-white"
      style={{ background: "linear-gradient(180deg, #19242B 0%, #143E4A 100%)" }}
    >
      <Eyebrow light>Refer a friend</Eyebrow>
      <h2 className="mt-3 font-display text-[40px] leading-[44px] tracking-[-0.03em]">
        Give 20%.
        <em className="block text-[#CAB3FF]">Get 20%.</em>
      </h2>
      <p className="mt-3 max-w-[320px] text-sm leading-[21px] text-white/80">
        Know a pet parent who&apos;d want answers too? Your friend gets 20% off their first order. You get 20% off your next one.
      </p>
      <Link href={"/refer" as never} className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#19242B]">
        Invite friends <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}

/** Slim membership prompt at the top of the tests list, so the offer is visible without swiping. */
export function MembershipStrip({ petName }: { petName?: string | null }) {
  return (
    <Link
      href={"/plans" as never}
      className="flex items-center gap-3 rounded-[20px] bg-[#F3ECE3] py-3 pl-4 pr-3"
      aria-label={`${MEMBERSHIP.name}: stay ahead of ${healthOf(petName)}`}
    >
      <Image src="/home/explore-box.png" alt="" width={1100} height={733} className="h-10 w-auto shrink-0 object-contain" />
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#6F6A64]">{MEMBERSHIP.name}</span>
        <span className="block truncate text-[14.5px] font-semibold text-[#19242B]">Make prevention a routine</span>
      </span>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#19242B] text-white" aria-hidden>
        <ArrowRight className="size-4" />
      </span>
    </Link>
  );
}
