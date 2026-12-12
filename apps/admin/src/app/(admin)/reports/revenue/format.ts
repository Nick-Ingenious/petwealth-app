import type { PlanStatus, SalesChannel } from "@petwealth/domain";

/** Whole dollars: "$73,967". */
export const money = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
/** "$446K", "$1.2M": for axis ends and the plan headline. */
export const moneyShort = (cents: number) => {
  const d = cents / 100;
  if (d >= 1_000_000) return `$${(d / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (d >= 10_000) return `$${Math.round(d / 1_000)}K`;
  if (d >= 1_000) return `$${(d / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return `$${Math.round(d)}`;
};
/** Accounting style: under plan reads "($4,210)". */
export const overUnder = (cents: number) => (cents < 0 ? `(${money(-cents)})` : money(cents));
export const pct = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : null;

export const STATUS: Record<PlanStatus, { label: string; dot: string; text: string; bg: string }> =
  {
    ahead: { label: "On plan", dot: "bg-pw-good", text: "text-[#1F5A43]", bg: "bg-[#DCEFE6]" },
    close: { label: "Close", dot: "bg-pw-warn", text: "text-[#6B5212]", bg: "bg-[#F6E7C4]" },
    behind: { label: "Behind", dot: "bg-pw-bad", text: "text-[#8A2E4D]", bg: "bg-[#F5DCE4]" },
    no_plan: { label: "No plan", dot: "bg-pw-ink-3", text: "text-pw-ink-2", bg: "bg-pw-line-2" },
  };

/** Series colours from the dashboard palette, one per plan line. */
export const CHANNEL_COLOR: Record<SalesChannel, string> = {
  dtc: "#5B84D6",
  pawp: "#9C7BE6",
  kennel_connection: "#3F9DB5",
  retail: "#C9A24B",
  vet: "#4FA98A",
  independents: "#D06B8A",
};

/** Product lines on the weekly chart, in rank order. */
export const SERIES = [
  "#3F9DB5",
  "#5B84D6",
  "#9C7BE6",
  "#C9A24B",
  "#D06B8A",
  "#4FA98A",
  "#0E4655",
  "#8A7D6A",
];
