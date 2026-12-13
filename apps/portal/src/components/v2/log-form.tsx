"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Camera, Check, MessageCircle, TriangleAlert, X } from "lucide-react";
import { PANEL_NAME, PAWP_URL, POOP_DAY, POOP_TIME, headline, planById, productById, recentResult, testPrice, type Panel, type Pet } from "./data";
import { productImage } from "./shop";

/** Shared pieces of the log forms: choice chips, numbered questions, the vet prompt and the test offer. */

const money = (n: number) => `$${Number.isInteger(n) ? n.toLocaleString("en-US") : n.toFixed(2)}`;

export const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** Pill-shaped toggle used for every choice on the forms. */
/** `multi` chips show a tick when picked; single-choice chips just fill. */
export function Chip({ on, onClick, children, multi = true }: { on: boolean; onClick: () => void; children: React.ReactNode; multi?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[14.5px] font-semibold transition-colors ${
        on ? "border-[#0E4655] bg-[#0E4655] text-white" : "border-[#19242B]/15 bg-white text-[#19242B] hover:border-[#19242B]/35"
      }`}
    >
      {on && multi ? <Check className="size-3.5" strokeWidth={3} /> : null}
      {children}
    </button>
  );
}

export function Question({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="mt-7">
      <legend className="flex items-baseline gap-2 text-[17px] font-bold">
        <span className="text-[#4A5565]">{n}.</span>
        {title}
      </legend>
      {hint ? <p className="mt-1 text-[14px] text-[#4A5565]">{hint}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

/** One labelled row of single-choice chips inside a question. */
function PickOne({ label, options, value, onChange }: { label: string; options: readonly string[]; value: string; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="mt-3">
      <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#4A5565]">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => (
          <Chip key={o} on={value === o} onClick={() => onChange(o)} multi={false}>
            {o}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/** "When did it happen?": the day and the time of day, as two separate picks. */
export function WhenPicker({ n, day, setDay, time, setTime }: { n: number; day: string; setDay: (v: string) => void; time: string; setTime: (v: string) => void }) {
  return (
    <fieldset className="mt-7">
      <legend className="flex items-baseline gap-2 text-[17px] font-bold">
        <span className="text-[#4A5565]">{n}.</span>
        When did it happen?
      </legend>
      <p className="mt-1 text-[14px] text-[#4A5565]">Pick a day and a time of day.</p>
      <PickOne label="Day" options={POOP_DAY} value={day} onChange={setDay} />
      <PickOne label="Time of day" options={POOP_TIME} value={time} onChange={setTime} />
    </fieldset>
  );
}

/** Optional photo for any log. Mockup: "taking" one just marks it added. */
export function PhotoField({ n, on, set }: { n: number; on: boolean; set: (v: boolean) => void }) {
  return (
    <div className="mt-7">
      <p className="flex items-baseline gap-2 text-[17px] font-bold">
        <span className="text-[#4A5565]">{n}.</span>
        Add a photo
      </p>
      <p className="mt-1 text-[14px] text-[#4A5565]">Optional. A photo helps a vet see what you saw.</p>
      {on ? (
        <div className="mt-3 flex min-h-[56px] items-center justify-between rounded-[20px] bg-white pl-4 pr-2 ring-1 ring-[#19242B]/10">
          <span className="flex items-center gap-2 text-[15px] font-semibold">
            <Check className="size-4 text-[#2FA866]" strokeWidth={3} />
            Photo added
          </span>
          <button type="button" onClick={() => set(false)} aria-label="Remove photo" className="flex size-11 items-center justify-center rounded-full text-[#4A5565] hover:bg-[#19242B]/5">
            <X className="size-5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => set(true)}
          className="mt-3 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[20px] border border-dashed border-[#19242B]/25 bg-white text-[15px] font-semibold"
        >
          <Camera className="size-5" />
          Take or choose a photo
        </button>
      )}
    </div>
  );
}

/** Green "Logged" banner at the top of a saved log. */
export function LoggedBanner({ pet, panel }: { pet: Pet; panel: Panel | null }) {
  return (
    <div className="mt-6 flex items-start gap-3 rounded-[24px] bg-[#2FA866]/12 p-4 text-[#155C36]">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#2FA866] text-white">
        <Check className="size-3.5" strokeWidth={3} />
      </span>
      <p className="text-[15px] leading-[22px]">
        <span className="font-semibold">Logged for {pet.name}.</span> It&apos;s in {pet.pron} health log
        {panel ? `, and shows on ${pet.pron} ${PANEL_NAME[panel].toLowerCase()} results` : ""}, so you and {pet.pron} vet can spot patterns.
      </p>
    </div>
  );
}

/** Amber prompt to talk with a vet, for signs worth a vet's eye. */
export function VetPrompt({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-4 rounded-[24px] bg-[#FDF6E3] p-5">
      <p className="flex items-start gap-2.5 text-[15px] leading-[22px] text-[#8A4B0F]">
        <TriangleAlert className="mt-0.5 size-5 shrink-0" />
        <span>{children}</span>
      </p>
      <a
        href={PAWP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#CAB3FF] text-[15px] font-semibold text-[#19242B] hover:bg-[#B89FFF]"
      >
        <MessageCircle className="size-4" />
        Talk with a vet now
      </a>
      <p className="mt-2 text-center text-[12.5px] text-[#4A5565]">Licensed vets available 24/7. Powered by Pawp.</p>
    </div>
  );
}

/** Done (to Home) and See health log, under every saved log. */
export function SavedActions({ pet, onAnother }: { pet: Pet; onAnother?: () => void }) {
  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-2">
      <Link href={`/v2?pet=${pet.id}` as never} className="flex min-h-[52px] items-center justify-center rounded-full bg-[#0E4655] text-[15.5px] font-semibold text-white">
        Done
      </Link>
      <Link
        href={`/v2/log?pet=${pet.id}` as never}
        className="flex min-h-[52px] items-center justify-center rounded-full border border-[#19242B]/15 bg-white text-[15.5px] font-semibold"
      >
        See {pet.name}&apos;s health log
      </Link>
      {onAnother ? (
        <button type="button" onClick={onAnother} className="min-h-11 text-[14.5px] font-semibold text-[#0E4655] underline-offset-4 hover:underline sm:col-span-2">
          Log another
        </button>
      ) : null}
    </div>
  );
}

/** One buy option: a radio-style card with its price. */
function Option({ on, onClick, title, price, body, badge }: { on: boolean; onClick: () => void; title: string; price: React.ReactNode; body: string; badge?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex w-full items-start gap-3 rounded-[20px] bg-white p-4 text-left ${on ? "ring-2 ring-[#0E4655]" : "ring-1 ring-[#19242B]/10"}`}
    >
      <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-[#0E4655]" : "border-[#19242B]/25"}`}>
        {on ? <span className="size-2.5 rounded-full bg-[#0E4655]" /> : null}
      </span>
      <span className="flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="text-[16px] font-bold">{title}</span>
          <span className="whitespace-nowrap text-[16.5px] font-bold">{price}</span>
        </span>
        <span className="block text-[14px] leading-[20px] text-[#4A5565]">{body}</span>
        {badge ? <span className="mt-2 inline-block rounded-full bg-[#CAB3FF] px-2.5 py-1 text-[12.5px] font-bold">{badge}</span> : null}
      </span>
    </button>
  );
}

const PITCH: Record<Panel, { title: string; covers: string }> = {
  fecal: { title: "Find the cause with a fecal test", covers: "parasites, bacteria and viruses" },
  oral: { title: "See what's behind it with an oral test", covers: "the bacteria behind gum disease" },
  respiratory: { title: "See what's behind it with a respiratory test", covers: "common viruses and bacteria" },
};

/**
 * After a log: the test that looks into it. A pet tested for it in the last 90 days gets a link to
 * that result instead. Otherwise the same buy options as the product page: member price for a
 * member, or one-time vs Essentials for a pet without a membership.
 */
export function TestOffer({ pet, panel }: { pet: Pet; panel: Panel }) {
  const [member, setMember] = useState(false);
  const recent = recentResult(pet.id, panel);
  const name = PANEL_NAME[panel].toLowerCase();
  const shop = `/v2/shop/${panel}?pet=${pet.id}`;

  if (recent) {
    return (
      <section className="mt-6 rounded-[28px] bg-white p-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
        <p className="text-[12.5px] font-bold uppercase tracking-[0.1em] text-[#4A5565]">
          {pet.name}&apos;s last {name} test · {recent.date}
        </p>
        <Link href={`/v2/results/${recent.id}` as never} className="mt-2 flex items-center justify-between gap-3">
          <span className="text-[20px] font-bold tracking-[-0.01em]">{headline(recent)}</span>
          <ArrowRight className="size-5 shrink-0 text-[#4A5565]" />
        </Link>
        <p className="mt-2 text-[14.5px] leading-[22px] text-[#4A5565]">
          {recent.status === "processing"
            ? "Results are on the way. What you logged will show next to them."
            : "If it keeps happening, test again to see what's changed, or talk with a vet."}
        </p>
        {recent.status === "processing" ? null : (
          <Link href={shop as never} className="mt-3 inline-flex min-h-11 items-center text-[14.5px] font-semibold text-[#0E4655] underline-offset-4 hover:underline">
            Test again
          </Link>
        )}
      </section>
    );
  }

  const p = productById(panel)!;
  const t = testPrice(p, pet);
  const plan = planById("essentials");
  const save = p.price * 2 - plan.price;
  const pitch = PITCH[panel];

  return (
    <section className="mt-6 overflow-hidden rounded-[28px] bg-[#F1EBFF] p-5">
      <p className="text-[12.5px] font-bold uppercase tracking-[0.1em] text-[#19242B]/70">Recommended for {pet.name}</p>
      <div className="mt-3 flex items-center gap-4">
        <span className="relative size-20 shrink-0 overflow-hidden rounded-[18px] bg-white">
          <Image src={productImage(p, pet.species)} alt={`${PANEL_NAME[panel]} test`} fill sizes="80px" className="object-contain p-1.5" />
        </span>
        <span>
          <span className="block text-[19px] font-bold leading-tight">{pitch.title}</span>
          <span className="mt-1 block text-[14px] leading-[20px] text-[#4A5565]">
            {/* Oral never quotes its count. */}
            {panel === "oral" ? `Screens for ${pitch.covers}.` : `Screens for ${p.counts[pet.species]} targets, including ${pitch.covers}.`} Results in 24 to 48 hours.*
          </span>
        </span>
      </div>

      <div className="mt-4 space-y-2.5">
        <Option
          on={!member}
          onClick={() => setMember(false)}
          title="One-time purchase"
          price={
            <>
              {money(t.price)}
              {t.was ? <s className="ml-1.5 text-[14px] font-normal text-[#4A5565]">{money(t.was)}</s> : null}
            </>
          }
          body={pet.member ? `Member price for ${pet.name}: 20% off with ${pet.pron} membership.` : `Just this test, for ${pet.name}.`}
        />
        {pet.member ? null : (
          <Option
            on={member}
            onClick={() => setMember(true)}
            title={`${plan.name} membership`}
            price={`${money(plan.price)}/yr`}
            body="This test now and again in 6 months, plus an action plan and 20% off any extra test."
            badge={save > 0 ? `Save ${money(save)}` : undefined}
          />
        )}
      </div>

      <Link
        href={(member ? `/v2/membership?pet=${pet.id}&plan=essentials` : `${shop}&added=1`) as never}
        className="mt-4 flex min-h-[56px] items-center justify-center rounded-full bg-[#0E4655] text-[16px] font-semibold text-white"
      >
        {member ? `Join ${plan.name} · ${money(plan.price)}/year` : `Buy ${name} test · ${money(t.price)}`}
      </Link>
      <p className="mt-2 text-center text-[13px] text-[#4A5565]">Ships back free with the prepaid return label</p>
      <p className="mt-3 text-[12.5px] text-[#4A5565]">*Once your sample reaches our lab.</p>
      <Link href={shop as never} className="mt-2 block text-[14px] font-semibold text-[#0E4655] underline-offset-4 hover:underline">
        See what the {name} test checks for
      </Link>
    </section>
  );
}
