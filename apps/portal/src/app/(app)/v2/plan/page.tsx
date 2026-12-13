import Link from "next/link";
import { ArrowRight, Check, Lock, NotebookPen } from "lucide-react";
import { BrushStreak } from "@/components/v2/brush-streak";
import {
  JOURNEY,
  PETS,
  logsThisMonth,
  membershipPerks,
  petById,
  planById,
  previewSteps,
} from "@/components/v2/data";
import { Avatar, Card, Display, Eyebrow, MockNote, Shell, href, money } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Plan (v2 mockup)" };

/** Step positions along the winding path, in % of the 340-wide viewBox. */
const POINTS = [
  { x: 40, y: 40, side: "right" },
  { x: 300, y: 250, side: "left" },
  { x: 40, y: 460, side: "right" },
  { x: 300, y: 660, side: "left" },
] as const;

export default async function V2Plan({
  searchParams,
}: {
  searchParams: Promise<{ pet?: string }>;
}) {
  requireMockups();
  const pet = petById((await searchParams).pet);
  const done = JOURNEY.plan.filter((p) => p.done).length;
  // A pet without a membership sees the same journey as a preview: what joining would add, locked.
  const preview = !pet.member;
  const steps = preview ? previewSteps(pet) : JOURNEY.steps;
  const plan = planById("complete");

  return (
    <Shell tab="plan" dark pet={pet.id}>
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <Eyebrow light>{preview ? "No membership yet" : JOURNEY.yearLabel}</Eyebrow>
          <Display className="mt-2 text-[44px] lg:text-[56px]">
            {pet.name}&apos;s health journey
          </Display>
          <div className="mt-4 flex gap-2">
            {PETS.map((p) => (
              <Link
                key={p.id}
                href={href(`/plan?pet=${p.id}`)}
                className={`rounded-full px-4 py-1.5 text-[14px] font-semibold ${p.id === pet.id ? "bg-white text-[#19242B]" : "text-white/80 ring-1 ring-white/25"}`}
              >
                {p.name}
              </Link>
            ))}
          </div>
        </div>
        <span className="relative mt-1 inline-flex">
          <svg
            viewBox="0 0 100 100"
            className="absolute -inset-2 size-[calc(100%+16px)] -rotate-90"
          >
            <circle
              cx="50"
              cy="50"
              r="47"
              fill="none"
              stroke="rgba(255,255,255,0.15)"
              strokeWidth="3"
            />
            {preview ? null : (
              <circle
                cx="50"
                cy="50"
                r="47"
                fill="none"
                stroke="#5FC9C4"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={`${(1 / 12) * 295} 295`}
              />
            )}
          </svg>
          <Avatar pet={pet} size={92} />
        </span>
      </div>

      {preview ? (
        <p className="mt-6 max-w-[42ch] text-[15.5px] leading-[23px] text-white/80">
          Here&apos;s {pet.name}&apos;s year with a membership: a full baseline, a follow-up at
          month 6 and a plan that keeps up with every result.
        </p>
      ) : (
        <div className="mt-7 grid grid-cols-3 gap-2.5">
          {JOURNEY.stats.map((s) => (
            <div key={s.label} className="rounded-[20px] bg-white/[0.07] p-4 ring-1 ring-white/10">
              <p
                className={`text-[26px] font-bold leading-none ${s.accent ? "text-[#FFB27A]" : s.label === "plan steps" ? "text-[#5FC9C4]" : ""}`}
              >
                {s.value}
              </p>
              <p className="mt-1.5 text-[13.5px] text-white/70">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Winding timeline */}
      <div className="relative mx-auto mt-8 h-[740px] max-w-[400px]">
        <svg
          viewBox="0 0 340 720"
          className="absolute inset-0 size-full"
          preserveAspectRatio="none"
          aria-hidden
        >
          {preview ? (
            <path
              d="M40 40 C 40 140, 300 120, 300 250 C 300 380, 40 330, 40 460 C 40 590, 300 540, 300 660"
              fill="none"
              stroke="#CAB3FF"
              strokeOpacity="0.6"
              strokeWidth="2.5"
              strokeDasharray="2 9"
              strokeLinecap="round"
            />
          ) : (
            <>
              <path
                d="M40 40 C 40 140, 300 120, 300 250"
                fill="none"
                stroke="#5FC9C4"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d="M300 250 C 300 380, 40 330, 40 460 C 40 590, 300 540, 300 660"
                fill="none"
                stroke="rgba(255,255,255,0.35)"
                strokeWidth="2.5"
                strokeDasharray="2 9"
                strokeLinecap="round"
              />
            </>
          )}
        </svg>
        {steps.map((s, i) => {
          const p = POINTS[i]!;
          const left = `${(p.x / 340) * 100}%`;
          const top = `${(p.y / 720) * 100}%`;
          return (
            <div key={s.title} className="absolute" style={{ left, top }}>
              {s.state === "locked" ? (
                <span className="absolute flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-dashed border-[#CAB3FF] bg-[#2A2F55] text-[#CAB3FF]">
                  <Lock className="size-4" strokeWidth={2.25} />
                </span>
              ) : (
                <span
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${
                    s.state === "done"
                      ? "size-7 bg-[#5FC9C4]"
                      : s.state === "now"
                        ? "size-9 bg-[#FFB27A] shadow-[0_0_0_8px_rgba(255,178,122,0.2)]"
                        : "size-7 border-2 border-white/50 bg-[#173540]"
                  }`}
                />
              )}
              <div
                className={`absolute w-[200px] -translate-y-1/2 ${p.side === "right" ? "left-7" : "right-7 text-right"}`}
              >
                <p
                  className={`text-[12.5px] font-bold uppercase tracking-[0.12em] ${s.state === "done" ? "text-[#5FC9C4]" : s.state === "now" ? "text-[#FFB27A]" : s.state === "locked" ? "text-[#CAB3FF]" : "text-white/55"}`}
                >
                  {s.when}
                </p>
                <p
                  className={`text-[19px] font-semibold ${s.state === "next" || s.state === "locked" ? "text-white/85" : ""}`}
                >
                  {s.title}
                </p>
                <p className="text-[14.5px] text-white/70">{s.body}</p>
              </div>
            </div>
          );
        })}
      </div>

      {preview ? (
        <section className="mx-auto max-w-[560px] rounded-[28px] bg-[#F1EBFF] p-5 text-[#19242B] lg:p-7">
          <Eyebrow>Comes with membership</Eyebrow>
          <p className="mt-1 text-[22px] font-bold leading-tight">Unlock {pet.name}&apos;s year</p>
          <ul className="mt-4 space-y-4">
            {membershipPerks(pet).map((p) => (
              <li key={p.title} className="flex gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#CAB3FF]">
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
            <span className="text-[20px] font-bold">{money(plan.price)}</span> a year ·{" "}
            <span className="font-semibold text-[#155C36]">save {money(plan.save)}</span>
          </p>
          <Link
            href={href(`/membership?pet=${pet.id}`)}
            className="mt-4 flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#0E4655] px-5 text-[16px] font-semibold text-white"
          >
            Add {pet.name} to membership <ArrowRight className="size-4" />
          </Link>
          <Link
            href={href(`/membership?pet=${pet.id}&plan=essentials`)}
            className="mt-3 block text-center text-[14.5px] font-semibold text-[#0E4655]"
          >
            Or test twice a year with Essentials
          </Link>
        </section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card dark>
            <div className="flex items-baseline justify-between">
              <p className="text-[18px] font-bold">{pet.name}&apos;s action plan</p>
              <p className="text-[14px] text-white/70">
                {done} of {JOURNEY.plan.length}
              </p>
            </div>
            <ul className="mt-3 space-y-3">
              {JOURNEY.plan.map((p) => (
                <li key={p.title} className="flex items-center gap-3">
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full ${p.done ? "bg-[#5FC9C4] text-[#19242B]" : "border-2 border-white/35"}`}
                  >
                    {p.done ? <Check className="size-4" strokeWidth={3} /> : null}
                  </span>
                  <span className={`text-[15.5px] ${p.done ? "text-white/60 line-through" : ""}`}>
                    {p.title}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <BrushStreak />
          <Link
            href={href(pet.id === "kaia" ? "/log/poop" : `/log/poop?pet=${pet.id}`)}
            className="flex items-center gap-4 rounded-[28px] bg-white/[0.07] p-5 ring-1 ring-white/10 hover:bg-white/[0.1]"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#CAB3FF]/20 text-[#CAB3FF]">
              <NotebookPen className="size-5" />
            </span>
            <span className="flex-1">
              <span className="block text-[16px] font-bold">Something off?</span>
              <span className="block text-[14px] text-white/70">Log an irregular poop: when it happened and what {pet.name} ate.</span>
            </span>
            <ArrowRight className="size-5 text-white/60" />
          </Link>
          {logsThisMonth(pet.id) ? (
            <Link
              href={href("/results?pet=" + pet.id + "#health-log")}
              className="-mt-2 flex min-h-11 items-center justify-between px-2 text-[14.5px] font-semibold text-white/80 hover:text-white"
            >
              <span>
                {logsThisMonth(pet.id)} logged this month
              </span>
              <span className="underline underline-offset-4">See {pet.name}&apos;s health log</span>
            </Link>
          ) : null}
        </div>
      )}
      {preview ? (
        <MockNote light>
          Mockup: {pet.name}&apos;s first step is sample data. Membership dates start from the day
          you join.
        </MockNote>
      ) : null}
    </Shell>
  );
}
