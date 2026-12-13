import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ChevronLeft, FileText, Home, User } from "lucide-react";
import type { AppV2Pet } from "@petwealth/api";
import { V2_CT, V2_STATUS, v2BarSegments, v2CtPosition, type V2ResultSummary } from "@petwealth/domain";

/**
 * v2 customer app: shared web pieces (behind the APP_V2 flag). Tokens: stone #F8F2EA canvas,
 * slate #19242B type, teal #0E4655 primary, dark surface slate to deep teal, lilac #CAB3FF accent,
 * Creolia for one display moment per screen.
 */

export const BASE = "/v2";
export const href = (path = "") => `${BASE}${path}` as never;
export const PAWP_URL = "https://app.pawp.com/partner/petwealth/otp/";
export const SHOP_URL = "https://petwealth.com/collections/all";

export type Tab = "home" | "results" | "account";

/** Plan and Ask come in later slices; Account opens the live My Information page for now. */
const TABS: { id: Tab; label: string; to: string; Icon: typeof Home }[] = [
  { id: "home", label: "Home", to: BASE, Icon: Home },
  { id: "results", label: "Results", to: `${BASE}/results`, Icon: FileText },
  { id: "account", label: "Account", to: "/my-information", Icon: User },
];

/** Home is per pet: its tab keeps the pet you're looking at. */
const tabTo = (id: Tab, to: string, pet?: string) => (pet && id === "home" ? `${to}?pet=${pet}` : to);

/**
 * App frame. Phones: one column with a floating tab bar. Desktop (lg): a left rail with the same
 * destinations, and the page in a wider column.
 */
export function Shell({ tab, children, bleed, pet }: { tab?: Tab; children: ReactNode; bleed?: boolean; pet?: string }) {
  return (
    <div className="relative min-h-dvh bg-[#F8F2EA] text-[#19242B]">
      <div className="lg:mx-auto lg:grid lg:max-w-[1180px] lg:grid-cols-[232px_1fr] lg:gap-10 lg:px-8">
        <Rail tab={tab} pet={pet} />
        <main
          className={`mx-auto w-full ${bleed ? "max-w-[480px] lg:max-w-[860px] lg:pt-10" : "max-w-[480px] px-5 pt-11 lg:max-w-[860px] lg:px-0 lg:pt-10"} pb-32 lg:pb-16`}
        >
          {children}
        </main>
      </div>
      {tab ? <TabBar tab={tab} pet={pet} /> : null}
      <PreviewFlag />
    </div>
  );
}

function Rail({ tab, pet }: { tab?: Tab; pet?: string }) {
  const quiet = "text-[#4A5565] hover:text-[#19242B]";
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col pt-10 lg:flex">
      <Link href={href()}>
        <Image src="/brand/logo-dark.svg" alt="Petwealth" width={140} height={22} className="h-[22px] w-auto" />
      </Link>
      <nav className="mt-10 space-y-1">
        {TABS.map(({ id, label, to, Icon }) => (
          <Link
            key={id}
            href={tabTo(id, to, pet) as never}
            aria-current={tab === id ? "page" : undefined}
            className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-[15px] font-semibold ${tab === id ? "bg-[#0E4655]/10 text-[#0E4655]" : quiet}`}
          >
            <Icon className="size-5" strokeWidth={1.8} />
            {label}
          </Link>
        ))}
      </nav>
      <div className="mt-8 space-y-1 border-t border-[#19242B]/10 pt-6 text-[14px]">
        <Link href="/register" className={`block rounded-full px-4 py-2 ${quiet}`}>
          Register a kit
        </Link>
        <a href={SHOP_URL} target="_blank" rel="noopener noreferrer" className={`block rounded-full px-4 py-2 ${quiet}`}>
          Shop tests
        </a>
        <Link href="/pets" className={`block rounded-full px-4 py-2 ${quiet}`}>
          Manage pets
        </Link>
      </div>
    </aside>
  );
}

function TabBar({ tab, pet }: { tab: Tab; pet?: string }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden">
      <div className="mx-auto flex max-w-[448px] items-center justify-between rounded-full bg-white/95 p-1.5 shadow-[0_10px_30px_rgba(25,36,43,0.16)] backdrop-blur">
        {TABS.map(({ id, label, to, Icon }) => (
          <Link
            key={id}
            href={tabTo(id, to, pet) as never}
            aria-current={tab === id ? "page" : undefined}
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

/** Small top pill so testers know they're on the new app, with the way back to the current one. */
function PreviewFlag() {
  return (
    <Link
      href="/"
      className="absolute left-1/2 top-1.5 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#CAB3FF] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#19242B] shadow"
    >
      New app preview · Switch back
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

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[28px] bg-white p-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)] ${className}`}>{children}</div>;
}

export function SectionTitle({ children, right, className = "" }: { children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={`mb-3 flex items-baseline justify-between gap-3 ${className}`}>
      <h2 className="text-[19px] font-bold tracking-[-0.01em]">{children}</h2>
      {right}
    </div>
  );
}

/** Full-width teal pill with a round white arrow. */
export function NextPill({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link href={to as never} className="flex min-h-[64px] items-center gap-3 rounded-full bg-[#0E4655] py-2 pl-6 pr-2 text-[16px] font-semibold text-white">
      <span className="flex-1">{children}</span>
      <span className="flex size-12 items-center justify-center rounded-full bg-white text-[#0E4655]">
        <ArrowRight className="size-5" />
      </span>
    </Link>
  );
}

/** Proportional findings bar: green for clear, one orange pill per finding, grey while waiting. */
export function FindingsBar({ result, className = "" }: { result: V2ResultSummary; className?: string }) {
  return (
    <div className={`flex gap-1.5 ${className}`} aria-hidden>
      {v2BarSegments(result).map((s, i) => (
        <span key={i} className="h-2 rounded-full" style={{ background: s.color, flexGrow: s.flex, flexBasis: 0 }} />
      ))}
    </div>
  );
}

export function StatusDot({ color }: { color: string }) {
  return <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: color }} />;
}

export const resultColor = (r: V2ResultSummary) => (r.status === "processing" ? V2_STATUS.pending : r.detected ? V2_STATUS.detected : V2_STATUS.clear);

/**
 * How much was found, on the lab's Ct scale (15, a high load, to 40, nothing found), with our
 * detection cutoff marked. No named load bands: those need the lab's sign-off first.
 */
export function AmountFound({ ct }: { ct: number | null }) {
  const at = v2CtPosition(ct);
  const cutoff = v2CtPosition(V2_CT.cutoff);
  return (
    <div className="mt-4 rounded-[20px] p-4 ring-1 ring-[#19242B]/[0.08]">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#4A5565]">Amount found</p>
        <p className="text-[13px] text-[#4A5565]">
          Lab Ct value: <span className="font-bold text-[#19242B]">{(ct ?? V2_CT.max).toFixed(1)}</span>
        </p>
      </div>
      <div className="relative mt-5">
        <div className="h-2.5 rounded-full bg-gradient-to-r from-[#4F9F66] via-[#E9C25B] to-[#DF5F4E]" />
        <span className="absolute top-[-4px] h-[18px] w-0.5 bg-[#19242B]/40" style={{ left: `${cutoff * 100}%` }} aria-hidden />
        <span
          className="absolute top-1/2 block size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-[#19242B] shadow-[0_2px_6px_rgba(25,36,43,0.25)]"
          style={{ left: `${at * 100}%` }}
          aria-hidden
        />
      </div>
      <div className="mt-3 flex justify-between text-[12.5px] text-[#4A5565]">
        <span>None found</span>
        <span>More found</span>
      </div>
      <p className="mt-2 text-[12.5px] leading-[18px] text-[#4A5565]">Lower Ct means more was found. The line marks our detection cutoff ({V2_CT.cutoff}).</p>
    </div>
  );
}

/** A pet's own photo filling its (relative) parent; otherwise the deep teal to ink wash. */
export function HeroBackdrop({ pet }: { pet: AppV2Pet }) {
  if (pet.ownPhoto && pet.photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={pet.photoUrl} alt={pet.name} className="absolute inset-0 size-full object-cover" style={{ objectPosition: "50% 40%" }} />;
  }
  return <span className="absolute inset-0 bg-[radial-gradient(120%_90%_at_85%_10%,#2C6A78_0%,#0E4655_45%,#19242B_100%)]" />;
}

/** Round pet photo (own photo or breed picture), or a lilac initial when there is none. */
export function Avatar({ pet, size = 56, ring }: { pet: Pick<AppV2Pet, "name" | "photoUrl">; size?: number; ring?: boolean }) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#E9DFFF] to-[#CAB3FF] ${ring ? "ring-2 ring-white" : ""}`}
      style={{ width: size, height: size }}
    >
      {pet.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={pet.photoUrl} alt="" className="absolute inset-0 size-full object-cover" />
      ) : (
        <span className="font-display text-[#19242B]" style={{ fontSize: size * 0.42 }}>
          {pet.name.slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}

/** Pawp tele-vet card, as in the live app: the Ask a Vet artwork on the lilac gradient. */
export function PawpCard({ className = "" }: { className?: string }) {
  return (
    <section className={`rounded-[28px] px-5 pb-6 pt-5 text-center ${className}`} style={{ background: "linear-gradient(160deg, #EAC8F4 0%, #EAC8F4 60%, #DEDCFC 100%)" }}>
      <Image src="/report/pawp-phone.png" alt="Pawp: ask a vet" width={599} height={399} className="mx-auto h-auto w-full max-w-[320px]" />
      <h2 className="mx-auto mt-3 max-w-[22ch] text-balance text-[24px] font-bold leading-[1.2] tracking-[-0.01em] text-[#2B2570]">Join Pawp. Ask an online vet anything, 24/7.</h2>
      <a
        href={PAWP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-5 inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#5546D6] px-7 text-[16px] font-semibold text-white shadow-[0_6px_18px_rgba(85,70,214,0.3)] hover:bg-[#4A3CC4]"
      >
        Ask a Vet Anything <ArrowRight className="size-5" />
      </a>
    </section>
  );
}

/** "Test something new": the way to buy another test, on the store, until purchasing moves in-app. */
export function ShopCard({ className = "" }: { className?: string }) {
  return (
    <a href={SHOP_URL} target="_blank" rel="noopener noreferrer" className={`flex items-center gap-4 rounded-[28px] border border-dashed border-[#19242B]/20 p-5 ${className}`}>
      <span className="flex-1">
        <span className="block text-[16px] font-bold">Test something new</span>
        <span className="block text-[14px] text-[#4A5565]">Fecal, oral or respiratory, on its own. No membership needed.</span>
      </span>
      <ArrowRight className="size-5 text-[#4A5565]" />
    </a>
  );
}
