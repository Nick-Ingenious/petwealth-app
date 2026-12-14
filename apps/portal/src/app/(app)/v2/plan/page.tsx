import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { getAppV2Plan, type AppV2Plan, type PlanStep } from "@petwealth/api";
import { MEMBERSHIP_PLAN_INFO, dollars } from "@petwealth/domain";
import { ActionPlan, BrushCard, LogCard, MINT } from "@/components/v2/plan";
import { Avatar, Display, Eyebrow, Shell, href } from "@/components/v2/ui";
import { requireAppV2 } from "@/lib/app-v2";

export const metadata = { title: "Plan" };

const PEACH = "#FFB27A";

export default async function V2Plan({ searchParams }: { searchParams: Promise<{ pet?: string }> }) {
  const ctx = await requireAppV2("/v2/plan");
  const plan = await getAppV2Plan(ctx, (await searchParams).pet);
  const { pet } = plan;

  if (!pet) {
    return (
      <Shell tab="plan" dark>
        <Eyebrow light>{plan.eyebrow}</Eyebrow>
        <Display className="mt-2 text-[44px] lg:text-[56px]">Your pet&apos;s health journey</Display>
        <p className="mt-3 text-[15.5px] leading-[23px] text-white/80">Add your pet to start a plan: results, next steps and a daily log, all in one place.</p>
        <Link href="/pets/new" className="mt-6 flex min-h-[56px] items-center justify-center gap-2 rounded-full bg-white px-6 text-[16px] font-semibold text-[#0E4655]">
          <Plus className="size-5" /> Add your pet
        </Link>
      </Shell>
    );
  }

  const progress = plan.stats.stepsTotal ? plan.stats.stepsDone / plan.stats.stepsTotal : null;

  return (
    <Shell tab="plan" dark pet={pet.id}>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <Eyebrow light>{plan.eyebrow}</Eyebrow>
          <Display className="mt-2 break-words text-[clamp(34px,10.5vw,44px)] lg:text-[56px]">{pet.name}&apos;s health journey</Display>
        </div>
        <ProgressAvatar pet={pet} progress={progress} />
      </div>

      {plan.pets.length > 1 ? (
        <nav aria-label="Pets" className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 lg:mx-0 lg:px-0">
          {plan.pets.map((p) => (
            <Link
              key={p.id}
              href={href(`/plan?pet=${p.id}`)}
              aria-current={p.id === pet.id ? "page" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-[14.5px] font-semibold ${p.id === pet.id ? "bg-white text-[#19242B]" : "text-white/80 ring-1 ring-white/25 hover:bg-white/10"}`}
            >
              {p.name}
            </Link>
          ))}
        </nav>
      ) : null}

      <Stats stats={plan.stats} />

      <Timeline steps={plan.timeline} />

      <div className="mt-2 grid gap-4 lg:grid-cols-2">
        <ActionPlan petId={pet.id} petName={pet.name} items={plan.items} />
        <BrushCard petId={pet.id} petName={pet.name} brush={plan.brush} today={plan.today} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <LogCard petId={pet.id} petName={pet.name} logs={plan.logs} today={plan.today} />
        {plan.membership ? null : <JoinCard pet={pet} />}
      </div>
    </Shell>
  );
}

function Stats({ stats }: { stats: AppV2Plan["stats"] }) {
  const tiles = [
    { value: String(stats.testsDone), label: stats.testsDone === 1 ? "test done" : "tests done", color: undefined },
    { value: String(stats.toReview), label: "to review", color: stats.toReview ? PEACH : undefined },
    { value: stats.stepsTotal ? `${stats.stepsDone} of ${stats.stepsTotal}` : "0", label: "plan steps", color: stats.stepsTotal ? MINT : undefined },
  ];
  return (
    <div className="mt-7 grid grid-cols-3 gap-2.5">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-[20px] bg-white/[0.07] px-3.5 py-4 ring-1 ring-white/10">
          <p className="whitespace-nowrap text-[22px] font-bold leading-none min-[375px]:text-[26px]" style={{ color: t.color }}>
            {t.value}
          </p>
          <p className="mt-1.5 text-[13.5px] text-white/70">{t.label}</p>
        </div>
      ))}
    </div>
  );
}

/** The pet inside a ring that fills as plan steps are ticked off (an empty ring with no plan). */
function ProgressAvatar({ pet, progress }: { pet: Pick<AppV2Plan["pets"][number], "name" | "photoUrl">; progress: number | null }) {
  const c = 2 * Math.PI * 47;
  return (
    <span
      className="relative mt-1 inline-flex shrink-0 p-2"
      role={progress === null ? undefined : "img"}
      aria-label={progress === null ? undefined : `${Math.round(progress * 100)}% of plan steps done`}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r="47" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="3" />
        {progress ? <circle cx="50" cy="50" r="47" fill="none" stroke={MINT} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${c * progress} ${c}`} /> : null}
      </svg>
      <Avatar pet={pet} size={80} />
    </span>
  );
}

/** Done, now and next on a winding path: solid up to the last step that's done or happening, dotted after. */
function Timeline({ steps }: { steps: PlanStep[] }) {
  if (!steps.length) return null;
  const W = 340;
  const GAP = 170;
  const TOP = 44;
  const pts = steps.map((_, i) => ({ x: i % 2 === 0 ? 40 : 300, y: TOP + i * GAP }));
  const H = TOP + (steps.length - 1) * GAP + 60;
  const lastLive = steps.reduce((n, s, i) => (s.state === "next" ? n : i), 0);
  const seg = (i: number) => {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    return `M${a.x} ${a.y} C ${a.x} ${a.y + GAP * 0.6}, ${b.x} ${b.y - GAP * 0.6}, ${b.x} ${b.y}`;
  };
  return (
    <ol className="relative mx-auto mt-8 w-full max-w-[420px]" style={{ height: H }} aria-label="Health journey">
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full" preserveAspectRatio="none" aria-hidden>
        {steps.slice(1).map((_, i) =>
          i < lastLive ? (
            <path key={i} d={seg(i)} fill="none" stroke={MINT} strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ) : (
            <path key={i} d={seg(i)} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2.5" strokeDasharray="2 9" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ),
        )}
      </svg>
      {steps.map((s, i) => {
        const p = pts[i]!;
        const right = p.x < W / 2;
        const tone = s.state === "done" ? MINT : s.state === "now" ? PEACH : "rgba(255,255,255,0.6)";
        const title = <span className={`block text-[18px] font-semibold leading-[23px] ${s.state === "next" ? "text-white/85" : ""}`}>{s.title}</span>;
        return (
          <li key={i} className="absolute" style={{ left: `${(p.x / W) * 100}%`, top: p.y }}>
            <span
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${s.state === "done" ? "size-7" : s.state === "now" ? "size-9 shadow-[0_0_0_8px_rgba(255,178,122,0.2)]" : "size-7 border-2 border-white/50 bg-[#173540]"}`}
              style={{ background: s.state === "next" ? undefined : tone }}
              aria-hidden
            />
            <div className={`absolute w-[min(200px,56vw)] -translate-y-1/2 ${right ? "left-7" : "right-7 text-right"}`}>
              <p className="text-[12.5px] font-bold uppercase tracking-[0.12em]" style={{ color: tone }}>
                <span className="sr-only">{s.state === "done" ? "Done: " : s.state === "now" ? "Now: " : "Next: "}</span>
                {s.when}
              </p>
              {s.link ? (
                <Link href={href(s.link)} className="underline-offset-4 hover:underline">
                  {title}
                </Link>
              ) : (
                title
              )}
              <p className="mt-0.5 text-[14.5px] leading-[20px] text-white/70">{s.body}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** A pet without a membership: what a year with one adds. */
function JoinCard({ pet }: { pet: { id: string; name: string } }) {
  const complete = MEMBERSHIP_PLAN_INFO.complete;
  return (
    <section className="rounded-[28px] bg-[#F1EBFF] p-5 text-[#19242B] lg:p-6">
      <Eyebrow>Membership</Eyebrow>
      <p className="mt-1 text-[22px] font-bold leading-tight tracking-[-0.01em]">Stay ahead of {pet.name}&apos;s health, all year</p>
      <p className="mt-2 text-[14.5px] leading-[21px] text-[#4A5565]">A Complete Health Kit now, a follow-up test at month 6, and a plan that keeps up with every result.</p>
      <p className="mt-4 text-[15px]">
        <span className="text-[20px] font-bold">{dollars(complete.priceCents)}</span> a year ·{" "}
        <span className="font-semibold text-[#155C36]">save {dollars(complete.saveCents)}</span>
      </p>
      <Link href={href(`/membership?pet=${pet.id}`)} className="mt-4 flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#0E4655] px-5 text-[16px] font-semibold text-white">
        Join for {pet.name} <ArrowRight className="size-4" />
      </Link>
    </section>
  );
}
