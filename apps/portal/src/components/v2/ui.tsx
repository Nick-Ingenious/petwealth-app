import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ChevronLeft, FileText, Home, ListChecks, MessageCircle, User } from "lucide-react";
import { STATUS, type Pet, type Result } from "./data";

/**
 * v2 customer app redesign: shared pieces for the web mockups. Design review only, behind the
 * mockups flag. Tokens: stone #F8F2EA canvas, slate #19242B type, teal #0E4655 primary, dark
 * surface slate to deep teal, lilac #CAB3FF accent, Creolia for one display moment per screen.
 */

export const BASE = "/v2";
export const href = (path = "") => `${BASE}${path}` as never;

export type Tab = "home" | "results" | "plan" | "ask" | "profile";

const TABS: { id: Tab; label: string; path: string; Icon: typeof Home }[] = [
  { id: "home", label: "Home", path: "", Icon: Home },
  { id: "results", label: "Results", path: "/results", Icon: FileText },
  { id: "plan", label: "Plan", path: "/plan", Icon: ListChecks },
  { id: "ask", label: "Ask", path: "/ask", Icon: MessageCircle },
  { id: "profile", label: "Profile", path: "/profile", Icon: User },
];

/**
 * App frame. Phones: one column with a floating tab bar. Desktop (lg): a left rail with the same
 * five destinations, and the page in a wider column.
 */
export function Shell({ tab, children, dark, bleed }: { tab?: Tab; children: ReactNode; dark?: boolean; bleed?: boolean }) {
  return (
    <div className={`min-h-dvh ${dark ? "bg-gradient-to-b from-[#19242B] to-[#143E4A] text-white" : "bg-[#F8F2EA] text-[#19242B]"}`}>
      <div className="lg:mx-auto lg:grid lg:max-w-[1180px] lg:grid-cols-[232px_1fr] lg:gap-10 lg:px-8">
        <Rail tab={tab} dark={dark} />
        <main className={`mx-auto w-full ${bleed ? "max-w-[480px] lg:max-w-[860px] lg:pt-10" : "max-w-[480px] px-5 pt-6 lg:max-w-[860px] lg:px-0 lg:pt-10"} pb-32 lg:pb-16`}>
          {children}
        </main>
      </div>
      {tab ? <TabBar tab={tab} /> : null}
      <MockFlag />
    </div>
  );
}

function Rail({ tab, dark }: { tab?: Tab; dark?: boolean }) {
  const quiet = dark ? "text-white/70 hover:text-white" : "text-[#4A5565] hover:text-[#19242B]";
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col pt-10 lg:flex">
      <Link href={href()}>
        <Image src={dark ? "/home/wordmark-plain-white.svg" : "/brand/logo-dark.svg"} alt="Petwealth" width={140} height={22} className="h-[22px] w-auto" />
      </Link>
      <nav className="mt-10 space-y-1">
        {TABS.map(({ id, label, path, Icon }) => (
          <Link
            key={id}
            href={href(path)}
            className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-[15px] font-semibold ${
              tab === id ? (dark ? "bg-white/15 text-white" : "bg-[#0E4655]/10 text-[#0E4655]") : quiet
            }`}
          >
            <Icon className="size-5" strokeWidth={1.8} />
            {label}
          </Link>
        ))}
      </nav>
      <div className={`mt-8 space-y-1 border-t pt-6 text-[14px] ${dark ? "border-white/10" : "border-[#19242B]/10"}`}>
        <Link href={href("/shop")} className={`block rounded-full px-4 py-2 ${quiet}`}>Shop tests</Link>
        <Link href={href("/membership")} className={`block rounded-full px-4 py-2 ${quiet}`}>Membership</Link>
        <Link href={href("/refer")} className={`block rounded-full px-4 py-2 ${quiet}`}>Give 20%, get 20%</Link>
      </div>
    </aside>
  );
}

function TabBar({ tab }: { tab: Tab }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden">
      <div className="mx-auto flex max-w-[448px] items-center justify-between rounded-full bg-white/95 p-1.5 shadow-[0_10px_30px_rgba(25,36,43,0.16)] backdrop-blur">
        {TABS.map(({ id, label, path, Icon }) => (
          <Link
            key={id}
            href={href(path)}
            className={`flex flex-1 flex-col items-center gap-0.5 rounded-full py-2 text-[11.5px] ${tab === id ? "bg-[#0E4655]/10 font-bold text-[#0E4655]" : "text-[#4A5565]"}`}
          >
            <Icon className="size-[22px]" strokeWidth={1.7} />
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Small corner flag so nobody mistakes the mockups for the live app. Links to the index. */
function MockFlag() {
  return (
    <Link href="/mockups" className="fixed left-1/2 top-1.5 z-30 -translate-x-1/2 rounded-full bg-[#CAB3FF] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#19242B] shadow">
      Mockup
    </Link>
  );
}

export function Back({ to = "", light, label }: { to?: string; light?: boolean; label?: string }) {
  return (
    <Link
      href={href(to)}
      aria-label={label ?? "Back"}
      className={`inline-flex size-11 items-center justify-center rounded-full border ${light ? "border-white/40 text-white" : "border-[#19242B]/10 bg-white text-[#19242B]"}`}
    >
      <ChevronLeft className="size-5" />
    </Link>
  );
}

export function Eyebrow({ children, className = "", light }: { children: ReactNode; className?: string; light?: boolean }) {
  return <p className={`text-[12.5px] font-bold uppercase tracking-[0.12em] ${light ? "text-white/75" : "text-[#4A5565]"} ${className}`}>{children}</p>;
}

/** The one Creolia moment on a screen. */
export function Display({ children, className = "", as: As = "h1" }: { children: ReactNode; className?: string; as?: "h1" | "h2" | "p" }) {
  return <As className={`font-display leading-[1.02] tracking-[-0.03em] ${className}`}>{children}</As>;
}

export function Card({ children, className = "", dark }: { children: ReactNode; className?: string; dark?: boolean }) {
  return (
    <div className={`rounded-[28px] p-5 ${dark ? "bg-white/[0.07] ring-1 ring-white/10" : "bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)]"} ${className}`}>{children}</div>
  );
}

export function Button({
  to,
  children,
  variant = "primary",
  className = "",
  arrow,
}: {
  to: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "light";
  className?: string;
  arrow?: boolean;
}) {
  const v =
    variant === "primary"
      ? "bg-[#0E4655] text-white"
      : variant === "light"
        ? "bg-white text-[#0E4655]"
        : "bg-white text-[#19242B] ring-1 ring-[#19242B]/10";
  return (
    <Link href={href(to)} className={`flex min-h-[56px] items-center justify-center gap-3 rounded-full px-6 text-center text-[16px] font-semibold ${v} ${className}`}>
      {children}
      {arrow ? <ArrowRight className="size-5" /> : null}
    </Link>
  );
}

/** Full-width dark pill with a round white arrow, as on the home "Next:" row. */
export function NextPill({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link href={href(to)} className="flex min-h-[64px] items-center gap-3 rounded-full bg-[#0E4655] py-2 pl-6 pr-2 text-[16px] font-semibold text-white">
      <span className="flex-1">{children}</span>
      <span className="flex size-12 items-center justify-center rounded-full bg-white text-[#0E4655]">
        <ArrowRight className="size-5" />
      </span>
    </Link>
  );
}

/** One bar segment per pathogen listed: orange detected, green not detected, grey waiting. */
export function FindingsBar({ result, className = "" }: { result: Result; className?: string }) {
  const segs =
    result.status === "processing"
      ? Array.from({ length: 4 }, () => STATUS.pending)
      : result.findings.length
        ? [...result.findings].sort((a, b) => Number(b.detected) - Number(a.detected)).map((f) => (f.detected ? STATUS.detected : STATUS.clear))
        : Array.from({ length: 4 }, () => STATUS.clear);
  return (
    <div className={`flex gap-1.5 ${className}`}>
      {segs.map((c, i) => (
        <span key={i} className="h-2 flex-1 rounded-full" style={{ background: c }} />
      ))}
    </div>
  );
}

export function StatusDot({ result }: { result: Result }) {
  const detected = result.findings.some((f) => f.detected);
  const c = result.status === "processing" ? STATUS.pending : detected ? STATUS.detected : STATUS.clear;
  return <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: c }} />;
}

/** Pet photo filling its (relative) parent, or a lilac initial when there is none. */
export function PetPhoto({ pet, className = "", sizes = "100vw", priority }: { pet: Pet; className?: string; sizes?: string; priority?: boolean }) {
  if (pet.photo) {
    return <Image src={`/home/${pet.photo}.jpg`} alt={pet.name} fill sizes={sizes} priority={priority} className={`object-cover object-[62%_40%] ${className}`} />;
  }
  return <span className={`absolute inset-0 bg-gradient-to-br from-[#E9DFFF] to-[#CAB3FF] ${className}`} />;
}

export function Avatar({ pet, size = 56, ring }: { pet: Pet; size?: number; ring?: boolean }) {
  return (
    <span className={`relative inline-block shrink-0 overflow-hidden rounded-full ${ring ? "ring-2 ring-white" : ""}`} style={{ width: size, height: size }}>
      <PetPhoto pet={pet} sizes={`${size}px`} />
      {!pet.photo ? (
        <span className="absolute inset-0 flex items-center justify-center font-display text-[#19242B]" style={{ fontSize: size * 0.42 }}>
          {pet.name[0]}
        </span>
      ) : null}
    </span>
  );
}

/** Rows with a hairline between, inside a white card. */
export function List({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`divide-y divide-[#19242B]/[0.07] overflow-hidden rounded-[24px] bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)] ${className}`}>{children}</div>;
}

export function Row({ to, children, right }: { to?: string; children: ReactNode; right?: ReactNode }) {
  const inner = (
    <>
      <span className="min-w-0 flex-1">{children}</span>
      {right ?? (to ? <ArrowRight className="size-4 shrink-0 text-[#4A5565]" /> : null)}
    </>
  );
  const cls = "flex min-h-[60px] items-center gap-3 px-5 py-3.5";
  return to ? (
    <Link href={href(to)} className={cls}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export function SectionTitle({ children, right, className = "" }: { children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={`mb-3 flex items-baseline justify-between gap-3 ${className}`}>
      <h2 className="text-[19px] font-bold tracking-[-0.01em]">{children}</h2>
      {right}
    </div>
  );
}

/** Note at the foot of a mock screen: what is sample data or not wired. */
export function MockNote({ children }: { children: ReactNode }) {
  return <p className="mt-8 rounded-2xl border border-dashed border-[#7D61C7]/40 bg-[#CAB3FF]/15 px-4 py-3 text-[13px] leading-5 text-[#4A3A7A]">{children}</p>;
}

export const money = (n: number) => `$${n.toLocaleString("en-US")}`;
