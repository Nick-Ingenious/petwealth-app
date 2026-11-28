import type { ReactNode } from "react";
import { KIT_STATUS_META, type KitStatus } from "@petwealth/domain";
import { cn } from "./cn";

export type Tone = "neutral" | "info" | "progress" | "success" | "warning" | "danger" | "brand";

const TONES: Record<Tone, string> = {
  neutral: "bg-canvas text-ink-muted ring-line",
  info: "bg-brand-50 text-brand-700 ring-brand-200",
  progress: "bg-accent-50 text-accent-700 ring-accent-200",
  // Traffic-light colours are for states only (petwealth-design skill).
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warning: "bg-amber-50 text-amber-800 ring-amber-200",
  danger: "bg-red-50 text-red-700 ring-red-200",
  // The lilac pill: a highlight, used sparingly.
  brand: "bg-accent-300 text-ink ring-accent-300",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", TONES[tone], className)}>
      {children}
    </span>
  );
}

export function KitStatusBadge({ status }: { status: KitStatus }) {
  const meta = KIT_STATUS_META[status];
  return (
    <Badge tone={meta.tone} className="cursor-default">
      <span title={meta.description}>{meta.label}</span>
    </Badge>
  );
}
