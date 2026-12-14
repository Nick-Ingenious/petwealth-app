import Link from "next/link";
import { Check } from "lucide-react";
import { PLANS, PRICE, kitCoverage, petById, planById, planCompare } from "@/components/v2/data";
import { Back, Display, Eyebrow, MockNote, PetPhoto, Shell, href, money } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Membership (v2 mockup)" };

export default async function V2Membership({ searchParams }: { searchParams: Promise<{ pet?: string; plan?: string }> }) {
  requireMockups();
  const sp = await searchParams;
  const pet = petById(sp.pet);
  const plan = planById(sp.plan);
  const oneOff = plan.id === "complete" ? PRICE.complete + PRICE.oral : PRICE.oral * 2;

  return (
    <Shell bleed>
      <section className="relative overflow-hidden rounded-b-[32px] bg-[#0E4655] text-white lg:rounded-[32px]">
        <PetPhoto pet={pet} priority className="opacity-35" sizes="(min-width: 1024px) 860px, 480px" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0E4655]/60 to-[#19242B]/90" />
        <div className="relative px-5 pb-8 pt-6 lg:px-10 lg:pb-10">
          <Back to="" light />
          <Eyebrow light className="mt-8">
            Petwealth membership
          </Eyebrow>
          <Display className="mt-2 text-[42px] lg:text-[58px]">Stay ahead of {pet.name}&apos;s health, all year.</Display>
          <p className="mt-3 max-w-[560px] text-[16px] leading-[25px] text-white/85">
            {plan.id === "complete"
              ? `All 3 kits in one box (fecal, oral and respiratory), testing for ${kitCoverage("complete", pet.species)}. Then a follow-up test at month 6, and a plan that updates with every result.`
              : `One kit at a time, on the area you most want to watch: fecal, oral or respiratory. What's tested depends on the kit. A second test at month 6, and a plan that updates with every result.`}
          </p>

          {/* Plan toggle */}
          <div className="mt-6 inline-flex rounded-full bg-white/10 p-1 ring-1 ring-white/15">
            {PLANS.map((p) => (
              <Link
                key={p.id}
                href={href(`/membership?pet=${pet.id}&plan=${p.id}`)}
                className={`rounded-full px-5 py-2.5 text-[15px] font-semibold ${p.id === plan.id ? "bg-white text-[#0E4655]" : "text-white/80"}`}
              >
                {p.name}
              </Link>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-2">
            <span className="text-[44px] font-bold leading-none">{money(plan.price)}</span>
            <span className="text-[16px] text-white/80">per pet / year</span>
            <span className="rounded-full bg-[#CAB3FF] px-3 py-1 text-[13px] font-bold text-[#19242B]">Save {money(plan.save)}</span>
          </div>
          <p className="mt-2 text-[13.5px] text-white/70">The same tests bought one at a time: {money(oneOff)}</p>
        </div>
      </section>

      <div className="px-5 lg:px-0">
        {/* Complete vs Essentials, side by side */}
        <h2 className="mt-8 text-[22px] font-bold tracking-[-0.01em]">Compare plans</h2>
        <div className="mt-4 overflow-hidden rounded-[24px] bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
          <div className="grid grid-cols-2">
            {PLANS.map((p) => (
              <Link
                key={p.id}
                href={href(`/membership?pet=${pet.id}&plan=${p.id}`)}
                scroll={false}
                className={`px-4 py-4 ${p.id === plan.id ? "bg-[#0E4655] text-white" : "text-[#19242B]"}`}
              >
                <span className="block text-[17px] font-bold">{p.name}</span>
                <span className={`block text-[14px] ${p.id === plan.id ? "text-white/80" : "text-[#4A5565]"}`}>{money(p.price)} a year</span>
              </Link>
            ))}
          </div>
          {planCompare(pet.species).map((row) => (
            <div key={row.label} className="border-t border-[#19242B]/[0.07] px-4 pb-4 pt-3">
              <p className="text-[12.5px] font-bold uppercase tracking-[0.08em] text-[#4A5565]">{row.label}</p>
              <div className="mt-1.5 grid grid-cols-2 gap-4">
                {(["complete", "essentials"] as const).map((id) => {
                  const v = row[id];
                  return (
                    <div key={id} className={`text-[14.5px] leading-[21px] ${id === plan.id ? "font-semibold text-[#19242B]" : "text-[#4A5565]"}`}>
                      {v === true ? (
                        <span className="flex size-6 items-center justify-center rounded-full bg-[#2FA866]/15 text-[#1E7A48]">
                          <Check className="size-3.5" strokeWidth={3} />
                          <span className="sr-only">Included</span>
                        </span>
                      ) : Array.isArray(v) ? (
                        v.map((line) => (
                          <span key={line} className="block">
                            {line}
                          </span>
                        ))
                      ) : (
                        v
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <h2 className="mt-10 text-[22px] font-bold tracking-[-0.01em]">Your year with {plan.name}</h2>
        <ol className="relative mt-5 space-y-6">
          <span className="absolute bottom-6 left-[19px] top-6 w-px bg-[#19242B]/15" />
          {plan.year.map((s, i) => (
            <li key={s.when} className="relative flex gap-4">
              {s.when === "All year" ? (
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#2FA866]/15 text-[#1E7A48]">
                  <Check className="size-5" strokeWidth={2.5} />
                </span>
              ) : (
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#0E4655] text-[15px] font-bold text-white">{i + 1}</span>
              )}
              <span>
                <Eyebrow>{s.when}</Eyebrow>
                <span className="mt-0.5 block text-[18px] font-bold">{s.title}</span>
                <span className="block text-[15px] leading-[22px] text-[#4A5565]">{s.body.replace("Her", `${pet.pron === "her" ? "Her" : "His"}`).replace("her baseline", `${pet.pron} baseline`)}</span>
              </span>
            </li>
          ))}
        </ol>

        <p className="mt-6 text-[13.5px] text-[#4A5565]">Renews yearly. Change or cancel anytime in the app.</p>

        <div className="sticky bottom-0 -mx-5 mt-6 bg-gradient-to-t from-[#F8F2EA] via-[#F8F2EA] to-transparent px-5 pb-5 pt-6 lg:mx-0 lg:px-0">
          <Link href={href(`/membership/manage?welcome=1&plan=${plan.id}`)} className="flex min-h-[60px] items-center justify-center rounded-full bg-[#0E4655] text-[17px] font-semibold text-white">
            Join for {pet.name} · {money(plan.price)}/year
          </Link>
        </div>

        <MockNote>Mockup: Join goes to a Stripe checkout handoff (not wired) and lands on the membership screen. Prices are the owner&apos;s proposal, pending Anya&apos;s sign-off.</MockNote>
      </div>
    </Shell>
  );
}
