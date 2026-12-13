import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  FileText,
  Home,
  ListChecks,
  MessageCircle,
  NotebookPen,
  User,
} from "lucide-react";
import {
  DROP_OFF_WITHIN_DAYS,
  KIT_PATH,
  PAWP_URL,
  STATUS,
  bandWidths,
  barSegments,
  ctPosition,
  loadBand,
  type Pet,
  type Result,
  testPrice,
  type Product,
  type LogEntry,
  PETS,
  logText,
} from "./data";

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

/** Home and Plan are per pet: their tab links keep the pet you're looking at (Mochi is the default). */
const PER_PET: Tab[] = ["home", "plan"];
const tabPath = (id: Tab, path: string, pet?: string) =>
  pet && pet !== "kaia" && PER_PET.includes(id) ? `${path}?pet=${pet}` : path;

/**
 * App frame. Phones: one column with a floating tab bar. Desktop (lg): a left rail with the same
 * five destinations, and the page in a wider column.
 */
export function Shell({
  tab,
  children,
  dark,
  bleed,
  pet,
}: {
  tab?: Tab;
  children: ReactNode;
  dark?: boolean;
  bleed?: boolean;
  pet?: string;
}) {
  return (
    <div
      className={`min-h-dvh ${dark ? "bg-gradient-to-b from-[#19242B] to-[#143E4A] text-white" : "bg-[#F8F2EA] text-[#19242B]"}`}
    >
      <div className="lg:mx-auto lg:grid lg:max-w-[1180px] lg:grid-cols-[232px_1fr] lg:gap-10 lg:px-8">
        <Rail tab={tab} dark={dark} pet={pet} />
        <main
          className={`mx-auto w-full ${bleed ? "max-w-[480px] lg:max-w-[860px] lg:pt-10" : "max-w-[480px] px-5 pt-6 lg:max-w-[860px] lg:px-0 lg:pt-10"} pb-32 lg:pb-16`}
        >
          {children}
        </main>
      </div>
      {tab ? <TabBar tab={tab} pet={pet} /> : null}
      <MockFlag />
    </div>
  );
}

function Rail({ tab, dark, pet }: { tab?: Tab; dark?: boolean; pet?: string }) {
  const quiet = dark ? "text-white/70 hover:text-white" : "text-[#4A5565] hover:text-[#19242B]";
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col pt-10 lg:flex">
      <Link href={href()}>
        <Image
          src={dark ? "/home/wordmark-plain-white.svg" : "/brand/logo-dark.svg"}
          alt="Petwealth"
          width={140}
          height={22}
          className="h-[22px] w-auto"
        />
      </Link>
      <nav className="mt-10 space-y-1">
        {TABS.map(({ id, label, path, Icon }) => (
          <Link
            key={id}
            href={href(tabPath(id, path, pet))}
            className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-[15px] font-semibold ${
              tab === id
                ? dark
                  ? "bg-white/15 text-white"
                  : "bg-[#0E4655]/10 text-[#0E4655]"
                : quiet
            }`}
          >
            <Icon className="size-5" strokeWidth={1.8} />
            {label}
          </Link>
        ))}
      </nav>
      <div
        className={`mt-8 space-y-1 border-t pt-6 text-[14px] ${dark ? "border-white/10" : "border-[#19242B]/10"}`}
      >
        <Link href={href("/register")} className={`block rounded-full px-4 py-2 ${quiet}`}>
          Register a kit
        </Link>
        <Link href={href("/shop")} className={`block rounded-full px-4 py-2 ${quiet}`}>
          Shop tests
        </Link>
        <Link href={href("/membership")} className={`block rounded-full px-4 py-2 ${quiet}`}>
          Membership
        </Link>
        <Link href={href("/refer")} className={`block rounded-full px-4 py-2 ${quiet}`}>
          Give $30, get $30
        </Link>
      </div>
    </aside>
  );
}

function TabBar({ tab, pet }: { tab: Tab; pet?: string }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden">
      <div className="mx-auto flex max-w-[448px] items-center justify-between rounded-full bg-white/95 p-1.5 shadow-[0_10px_30px_rgba(25,36,43,0.16)] backdrop-blur">
        {TABS.map(({ id, label, path, Icon }) => (
          <Link
            key={id}
            href={href(tabPath(id, path, pet))}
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
    <Link
      href="/mockups"
      className="fixed left-1/2 top-1.5 z-30 -translate-x-1/2 rounded-full bg-[#CAB3FF] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#19242B] shadow"
    >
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

export function Eyebrow({
  children,
  className = "",
  light,
}: {
  children: ReactNode;
  className?: string;
  light?: boolean;
}) {
  return (
    <p
      className={`text-[12.5px] font-bold uppercase tracking-[0.12em] ${light ? "text-white/75" : "text-[#4A5565]"} ${className}`}
    >
      {children}
    </p>
  );
}

/** The one Creolia moment on a screen. */
export function Display({
  children,
  className = "",
  as: As = "h1",
}: {
  children: ReactNode;
  className?: string;
  as?: "h1" | "h2" | "p";
}) {
  return (
    <As className={`font-display leading-[1.02] tracking-[-0.03em] ${className}`}>{children}</As>
  );
}

export function Card({
  children,
  className = "",
  dark,
}: {
  children: ReactNode;
  className?: string;
  dark?: boolean;
}) {
  return (
    <div
      className={`rounded-[28px] p-5 ${dark ? "bg-white/[0.07] ring-1 ring-white/10" : "bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)]"} ${className}`}
    >
      {children}
    </div>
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
    <Link
      href={href(to)}
      className={`flex min-h-[56px] items-center justify-center gap-3 rounded-full px-6 text-center text-[16px] font-semibold ${v} ${className}`}
    >
      {children}
      {arrow ? <ArrowRight className="size-5" /> : null}
    </Link>
  );
}

/** Full-width dark pill with a round white arrow, as on the home "Next:" row. */
export function NextPill({
  to,
  children,
  keepScroll,
}: {
  to: string;
  children: ReactNode;
  keepScroll?: boolean;
}) {
  return (
    <Link
      href={href(to)}
      scroll={keepScroll ? false : undefined}
      className="flex min-h-[64px] items-center gap-3 rounded-full bg-[#0E4655] py-2 pl-6 pr-2 text-[16px] font-semibold text-white"
    >
      <span className="flex-1">{children}</span>
      <span className="flex size-12 items-center justify-center rounded-full bg-white text-[#0E4655]">
        <ArrowRight className="size-5" />
      </span>
    </Link>
  );
}

/** Proportional findings bar: green for clear, one orange pill per finding, grey while waiting. */
export function FindingsBar({ result, className = "" }: { result: Result; className?: string }) {
  return (
    <div className={`flex gap-1.5 ${className}`}>
      {barSegments(result).map((s, i) => (
        <span
          key={i}
          className="h-2 rounded-full"
          style={{ background: s.color, flexGrow: s.flex, flexBasis: 0 }}
        />
      ))}
    </div>
  );
}

/** How much was found, on the lab's Ct scale: a banded bar from High to None with a marker. */
export function AmountFound({ ct }: { ct: number }) {
  const band = loadBand(ct);
  const widths = bandWidths();
  const dark = band.id === "high";
  return (
    <div className="mt-4 rounded-[20px] p-4 ring-1 ring-[#19242B]/[0.08]">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#4A5565]">
          Amount found
        </p>
        <p className="text-[13px] text-[#4A5565]">
          Lab Ct value: <span className="font-bold text-[#19242B]">{ct.toFixed(1)}</span>
        </p>
      </div>
      <div className="relative mt-12">
        <div className="flex gap-1">
          {widths.map(({ band: b, width }) => (
            <span
              key={b.id}
              className="h-2.5 rounded-full"
              style={{
                flexGrow: width,
                flexBasis: 0,
                background: `linear-gradient(90deg, ${b.from}, ${b.to})`,
              }}
            />
          ))}
        </div>
        <div className="absolute top-1/2" style={{ left: `${ctPosition(ct) * 100}%` }}>
          <span
            className="absolute left-0 top-0 block size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_2px_6px_rgba(25,36,43,0.25)]"
            style={{ background: band.color }}
          />
          <span
            className={`absolute bottom-5 left-0 -translate-x-1/2 whitespace-nowrap rounded-xl px-3 py-1.5 text-[13px] font-semibold ${dark ? "text-white" : "text-[#19242B]"}`}
            style={{ background: band.color }}
          >
            {band.label} load
            <span
              className="absolute -bottom-1 left-1/2 size-2.5 -translate-x-1/2 rotate-45"
              style={{ background: band.color }}
            />
          </span>
        </div>
      </div>
      <div className="mt-3 flex gap-1 text-center text-[12.5px] text-[#4A5565]">
        {widths.map(({ band: b, width }) => (
          <span
            key={b.id}
            style={{ flexGrow: width, flexBasis: 0 }}
            className={b.id === band.id ? "font-semibold text-[#19242B]" : ""}
          >
            {b.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function StatusDot({ result }: { result: Result }) {
  const detected = result.findings.some((f) => f.detected);
  const c =
    result.status === "processing" ? STATUS.pending : detected ? STATUS.detected : STATUS.clear;
  return <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: c }} />;
}

/** Pet photo filling its (relative) parent, or a lilac initial when there is none. */
export function PetPhoto({
  pet,
  className = "",
  sizes = "100vw",
  priority,
  focus = "62% 40%",
}: {
  pet: Pet;
  className?: string;
  sizes?: string;
  priority?: boolean;
  /** Crop focus as an object-position, e.g. "0% 40%" to keep the face clear of text on the left. */
  focus?: string;
}) {
  if (pet.photo) {
    return (
      <Image
        src={`/home/${pet.photo}.jpg`}
        alt={pet.name}
        fill
        sizes={sizes}
        priority={priority}
        className={`object-cover ${className}`}
        style={{ objectPosition: focus }}
      />
    );
  }
  return (
    <span
      className={`absolute inset-0 bg-gradient-to-br from-[#E9DFFF] to-[#CAB3FF] ${className}`}
    />
  );
}

export function Avatar({ pet, size = 56, ring }: { pet: Pet; size?: number; ring?: boolean }) {
  return (
    <span
      className={`relative inline-block shrink-0 overflow-hidden rounded-full ${ring ? "ring-2 ring-white" : ""}`}
      style={{ width: size, height: size }}
    >
      <PetPhoto pet={pet} sizes={`${size}px`} />
      {!pet.photo ? (
        <span
          className="absolute inset-0 flex items-center justify-center font-display text-[#19242B]"
          style={{ fontSize: size * 0.42 }}
        >
          {pet.name[0]}
        </span>
      ) : null}
    </span>
  );
}

/** Rows with a hairline between, inside a white card. */
export function List({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`divide-y divide-[#19242B]/[0.07] overflow-hidden rounded-[24px] bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)] ${className}`}
    >
      {children}
    </div>
  );
}

export function Row({
  to,
  children,
  right,
}: {
  to?: string;
  children: ReactNode;
  right?: ReactNode;
}) {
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

export function SectionTitle({
  children,
  right,
  className = "",
}: {
  children: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mb-3 flex items-baseline justify-between gap-3 ${className}`}>
      <h2 className="text-[19px] font-bold tracking-[-0.01em]">{children}</h2>
      {right}
    </div>
  );
}

export type KitStep = "collect" | "pack" | "ship" | "shipped";

const PATH_TODO: Record<string, string> = {
  collect: "Follow the steps below when you're ready.",
  pack: "Seal the specimen bag inside the white mailer.",
  ship: `Your FedEx code shows up here, and by email. Drop off within ${DROP_OFF_WITHIN_DAYS} days of collecting.`,
  results: "Usually 24 to 48 hours*",
};

/** A kit's path from registered to results, with where it is now. */
export function KitPath({ current, petName }: { current: KitStep; petName: string }) {
  const at =
    current === "shipped" ? KIT_PATH.length - 1 : KIT_PATH.findIndex((s) => s.id === current);
  const doneText: Record<string, string> = {
    activate: `Linked to ${petName}`,
    collect: "Sample collected",
    pack: "Packed",
    ship: "Dropped off Dec 13",
  };
  return (
    <Card>
      <ol>
        {KIT_PATH.map((s, i) => {
          const done = i < at;
          const now = i === at;
          const last = i === KIT_PATH.length - 1;
          return (
            <li key={s.id} className="flex gap-4">
              <div className="flex flex-col items-center">
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-full text-[14px] font-bold ${
                    done
                      ? "bg-[#2FA866] text-white"
                      : now
                        ? "bg-[#0E4655] text-white"
                        : "bg-[#19242B]/[0.06] text-[#4A5565]"
                  }`}
                >
                  {done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                </span>
                {!last ? (
                  <span
                    className={`my-1 w-0.5 flex-1 ${done ? "bg-[#2FA866]" : "bg-[#19242B]/10"}`}
                  />
                ) : null}
              </div>
              <div className={last ? "" : "pb-5"}>
                <p
                  className={`pt-1 text-[16px] font-bold ${!done && !now ? "text-[#4A5565]" : ""}`}
                >
                  {s.title}
                  {now ? (
                    <span className="ml-2 rounded-full bg-[#CAB3FF] px-2 py-0.5 align-middle text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#19242B]">
                      Now
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-[14px] leading-[21px] text-[#4A5565]">
                  {done ? doneText[s.id] : PATH_TODO[s.id]}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/** Stand-in QR code (see mockQr): black modules on white. */
export function MockQr({ cells, className = "" }: { cells: boolean[][]; className?: string }) {
  const n = cells.length;
  return (
    <svg
      viewBox={`-2 -2 ${n + 4} ${n + 4}`}
      className={className}
      role="img"
      aria-label="FedEx return QR code (sample)"
    >
      <rect x={-2} y={-2} width={n + 4} height={n + 4} fill="#fff" />
      {cells.flatMap((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect key={`${r}-${c}`} x={c} y={r} width={1.02} height={1.02} fill="#19242B" />
          ) : null,
        ),
      )}
    </svg>
  );
}

/** Pawp tele-vet card, as in the live app: the Ask a Vet artwork on the lilac gradient. */
export function PawpCard({ className = "" }: { className?: string }) {
  return (
    <section
      className={`rounded-[28px] px-5 pb-6 pt-5 text-center ${className}`}
      style={{ background: "linear-gradient(160deg, #EAC8F4 0%, #EAC8F4 60%, #DEDCFC 100%)" }}
    >
      <Image
        src="/report/pawp-phone.png"
        alt="Pawp: ask a vet"
        width={599}
        height={399}
        className="mx-auto h-auto w-full max-w-[320px]"
      />
      <h2 className="mx-auto mt-3 max-w-[22ch] text-balance text-[24px] font-bold leading-[1.2] tracking-[-0.01em] text-[#2B2570]">
        Join Pawp. Ask an online vet anything, 24/7.
      </h2>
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

/** Note at the foot of a mock screen: what is sample data or not wired. */
export function MockNote({ children, light }: { children: ReactNode; light?: boolean }) {
  return (
    <p
      className={`mt-8 rounded-2xl border border-dashed px-4 py-3 text-[13px] leading-5 ${light ? "border-[#CAB3FF]/40 bg-[#CAB3FF]/10 text-[#E4D9FF]" : "border-[#7D61C7]/40 bg-[#CAB3FF]/15 text-[#4A3A7A]"}`}
    >
      {children}
    </p>
  );
}

/** A one-off test's price for this pet: the member price with the regular one struck through, or the regular price (and the bundle saving, if asked). */
export function TestPrice({
  product,
  pet,
  save = true,
}: {
  product: Product;
  pet: Pet;
  save?: boolean;
}) {
  const t = testPrice(product, pet);
  if (t.was) {
    return (
      <span className="whitespace-nowrap">
        <span className="font-bold text-[#0E4655]">{money(t.price)}</span>{" "}
        <s className="font-normal text-[#4A5565]">{money(t.was)}</s>
      </span>
    );
  }
  return (
    <span>
      {money(t.price)}
      {save && product.save ? ` · save ${money(product.save)}` : ""}
    </span>
  );
}

/** $139, or $111.20 when there are cents. */
export const money = (n: number) =>
  `$${Number.isInteger(n) ? n.toLocaleString("en-US") : n.toFixed(2)}`;

// ── Health log ──────────────────────────────────────────────────────────

/** A list of health log entries: when, what it looked like, what they ate, and the note. */
export function HealthLogList({ entries, showPet, className = "" }: { entries: LogEntry[]; showPet?: boolean; className?: string }) {
  return (
    <ul className={"divide-y divide-[#19242B]/[0.07] rounded-[24px] bg-white px-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)] " + className}>
      {entries.map((e) => {
        const t = logText(e);
        const pet = PETS.find((p) => p.id === e.petId)!;
        return (
          <li key={e.id} className="flex gap-3 py-4">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-[#F1EBFF] text-[#0E4655]">
              <NotebookPen className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold">
                {t.title}{showPet ? " · " + pet.name : ""}
              </span>
              <span className="block text-[13px] font-semibold uppercase tracking-[0.06em] text-[#4A5565]">{t.when}</span>
              {t.detail.map((d, i) => (
                <span key={d} className={i ? "block text-[14px] leading-[20px] text-[#4A5565]" : "mt-1 block text-[14.5px] leading-[21px]"}>
                  {d}
                </span>
              ))}
              {e.note ? <span className="mt-1 block text-[14px] italic leading-[20px] text-[#4A5565]">&ldquo;{e.note}&rdquo;</span> : null}
              {e.photo ? <span className="mt-1.5 inline-flex rounded-full bg-[#F3ECE3] px-2.5 py-1 text-[12.5px] font-semibold text-[#4A5565]">1 photo</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
