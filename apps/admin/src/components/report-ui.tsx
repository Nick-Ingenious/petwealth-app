import type { ReactNode } from "react";
import { cn } from "@petwealth/ui";

/** Building blocks shared by the report pages (monthly report, acquisition). */

const signed = (pct: number) => (pct > 0 ? `+${pct}%` : `${pct}%`);

export function Section({ id, title, sub, children }: { id: string; title: string; sub: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 sm:scroll-mt-48 border-t border-pw-line pt-10 print:break-inside-avoid">
      <h2 className="font-display text-2xl font-normal tracking-[-0.02em]">{title}</h2>
      <p className="mt-1.5 mb-5 max-w-3xl text-[13px] leading-relaxed text-pw-ink-2">{sub}</p>
      {children}
    </section>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-[14px] border border-pw-line bg-white px-[22px] py-5", className)}>{children}</div>;
}

export function Eyebrow({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn("text-[11px] font-bold tracking-[0.14em] text-pw-ink-3", className)}>{children}</p>;
}

export function CardTitle({ children }: { children: ReactNode }) {
  return <p className="text-[13px] font-bold tracking-[0.055em] uppercase">{children}</p>;
}

export function StatLabel({ children }: { children: ReactNode }) {
  return <p className="text-[10px] font-bold tracking-[0.12em] text-pw-ink-3">{children}</p>;
}

/** Keeps "Oct 1-28" on one line. */
export const NoWrap = ({ children }: { children: ReactNode }) => <span className="whitespace-nowrap">{children}</span>;

/**
 * A labelled number with its change on the comparison period. `goodWhen`
 * says which direction is good news (costs going down, for example).
 */
export function StatTile({
  label,
  value,
  change,
  vs,
  note,
  goodWhen = "up",
}: {
  label: string;
  value: string;
  change?: number | null;
  vs?: string;
  note?: ReactNode;
  goodWhen?: "up" | "down";
}) {
  const good = change != null && (goodWhen === "up" ? change >= 0 : change <= 0);
  return (
    <div className="rounded-[14px] border border-pw-line bg-white px-[18px] py-4">
      <StatLabel>{label}</StatLabel>
      <p className="mt-2 text-[22px] font-bold tracking-[-0.01em]">{value}</p>
      {vs !== undefined ? (
        <p className="mt-1 text-xs">
          {change == null ? (
            <span className="text-pw-ink-3">
              Nothing to compare in <NoWrap>{vs}</NoWrap>
            </span>
          ) : (
            <>
              <span className={cn("font-semibold", good ? "text-pw-good" : "text-pw-bad")}>{signed(change)}</span>{" "}
              <span className="text-pw-ink-3">
                vs <NoWrap>{vs}</NoWrap>
              </span>
            </>
          )}
        </p>
      ) : null}
      {note ? <p className="mt-1 text-xs text-pw-ink-2">{note}</p> : null}
    </div>
  );
}

export function Swatch({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={cn("size-2.5 rounded-[3px]", className)} />
      {label}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-pw-ink-2">{children}</p>;
}
