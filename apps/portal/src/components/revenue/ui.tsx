import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, Check } from "lucide-react";
import { cn } from "@petwealth/ui";

/** An amount that isn't decided yet, highlighted so reviewers can't mistake it for a real number. */
export function Ph({ children = "$XX" }: { children?: ReactNode }) {
  return (
    <span className="rounded-[5px] border border-dashed border-[#C99A2E] bg-[#FDF3D0] px-1 font-semibold text-[#6B4E12]" title="Placeholder: amount not decided yet">
      {children}
    </span>
  );
}

/** Thin bar on every mockup screen so nobody mistakes it for a live page. */
export function MockBanner() {
  return (
    <div className="bg-[#19242B] px-4 py-2 text-center text-[12px] font-medium tracking-[0.02em] text-[#CAB3FF]">
      Design mockup, not live. Nothing is saved or charged.{" "}
      <Link href={"/mockups" as never} className="underline underline-offset-2">
        All mockup screens
      </Link>
    </div>
  );
}

/** Back chevron and title, as on Manage Pets. */
export function PageHeader({ title, back = "/", right }: { title: string; back?: string; right?: ReactNode }) {
  return (
    <header className="-mx-5 mb-6 flex items-center gap-4 border-b border-zinc-200 px-5 py-5">
      <Link href={back as never} aria-label="Back" className="p-1">
        <ChevronLeft className="size-7" aria-hidden />
      </Link>
      <h1 className="flex-1 text-3xl font-semibold text-[#19242B]">{title}</h1>
      {right}
    </header>
  );
}

/** Small uppercase label with a short drawn rule before it. */
export function Eyebrow({ children, className, light }: { children: ReactNode; className?: string; light?: boolean }) {
  return (
    <p className={cn("flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em]", light ? "text-white/70" : "text-[#6F6A64]", className)}>
      <span className={cn("h-px w-6", light ? "bg-white/50" : "bg-[#6F6A64]")} aria-hidden />
      {children}
    </p>
  );
}

/** Lilac check circle with a dark tick, one benefit per line. */
export function CheckList({ items, className }: { items: ReactNode[]; className?: string }) {
  return (
    <ul className={cn("space-y-2.5", className)}>
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-2.5 text-[14.5px] leading-[21px] text-[#19242B]">
          <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-[#CAB3FF]" aria-hidden>
            <Check className="size-3 text-[#19242B]" strokeWidth={3} />
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

const TONE = {
  neutral: "bg-[#F1F5F9] text-[#334155]",
  lilac: "bg-[#EFEAFE] text-[#5B3FA8]",
  amber: "bg-[#FFF7ED] text-[#C2410C]",
  green: "bg-[#DCFCE7] text-[#065F46]",
  muted: "bg-[#F1F5F9] text-[#64748B]",
} as const;

export function Chip({ tone, children }: { tone: keyof typeof TONE; children: ReactNode }) {
  return <span className={cn("shrink-0 rounded-[7px] px-2 py-1 text-[11px] font-bold leading-[15px]", TONE[tone])}>{children}</span>;
}

/** Text with every "$XX" shown as a placeholder. */
export function WithPh({ text }: { text: string }) {
  const parts = text.split("$XX");
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 ? <Ph /> : null}
        </span>
      ))}
    </>
  );
}
