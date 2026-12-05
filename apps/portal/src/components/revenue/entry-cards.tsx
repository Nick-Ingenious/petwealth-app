import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Eyebrow, Ph } from "./ui";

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

/** Subscription card: dashboard recommendations and the results page. */
export function PlanCard({ variant = "home", panel }: { variant?: "home" | "results"; panel?: string }) {
  const href = panel ? `/plans?test=${panel}` : "/plans";
  return (
    <section className="overflow-hidden rounded-[25px] bg-[#F3ECE3] p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <Eyebrow>{variant === "results" ? "Stay on schedule" : "Health plans"}</Eyebrow>
          <h3 className="mt-2 font-display text-[24px] leading-[29px] tracking-[-0.03em] text-[#19242B]">
            {variant === "results" ? "Make the next test automatic." : "Test on a schedule."}
          </h3>
        </div>
        <Image src="/home/explore-box.png" alt="" width={1100} height={733} className="h-16 w-auto shrink-0 object-contain" />
      </div>
      <p className="mt-2 text-[14px] leading-[21px] text-[#4A5565]">
        A plan ships the next kit when it&apos;s time. Save <Ph /> on every kit, skip or cancel anytime.
      </p>
      <Link href={href as never} className="mt-4 flex h-11 items-center justify-center gap-2 rounded-full bg-[#19242B] text-sm font-semibold text-white">
        See plans <ArrowRight className="size-4" aria-hidden />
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
