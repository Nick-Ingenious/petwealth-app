"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Search } from "lucide-react";
import { Button, Input, Select, cn } from "@petwealth/ui";

/** Update one or more query params, resetting pagination. */
function useSetParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in patch)) next.delete("page");
    start(() => router.replace(`${pathname}?${next.toString()}` as never, { scroll: false }));
  };
  return { params, set, pending };
}

/** Debounced search box bound to `?q=`. */
export function SearchBox({ placeholder }: { placeholder: string }) {
  const { params, set, pending } = useSetParams();
  const [value, setValue] = useState(params.get("q") ?? "");
  useEffect(() => {
    if (value === (params.get("q") ?? "")) return;
    const t = setTimeout(() => set({ q: value.trim() || null }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
      <Input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className={cn("pl-9", pending && "opacity-70")}
      />
    </div>
  );
}

/** Select bound to a query param. */
export function FilterSelect({ name, label, options }: { name: string; label: string; options: { value: string; label: string }[] }) {
  const { params, set } = useSetParams();
  return (
    <Select aria-label={label} value={params.get(name) ?? ""} onChange={(e) => set({ [name]: e.target.value || null })} className="w-auto min-w-44">
      <option value="">{label}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}

/**
 * Period picker bound to `?range=`, with a "Custom range" option that takes a
 * first and last day (`?from=&to=`). It opens on the days already showing, so
 * nothing jumps until new dates are applied.
 */
export function DateRangeSelect({
  range,
  defaultRange,
  options,
  firstDay,
  lastDay,
  today,
}: {
  range: string;
  defaultRange: string;
  options: { value: string; label: string }[];
  firstDay: string;
  lastDay: string;
  today: string;
}) {
  const { set, pending } = useSetParams();
  const choose = (value: string) =>
    set(
      value === "custom"
        ? { range: value, from: firstDay, to: lastDay, days: null }
        : { range: value === defaultRange ? null : value, from: null, to: null, days: null },
    );
  return (
    <div className={cn("flex flex-wrap items-center gap-2", pending && "opacity-70")}>
      <Select aria-label="Date range" value={range} onChange={(e) => choose(e.target.value)} className="w-auto min-w-44">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        <option value="custom">Custom range</option>
      </Select>
      {range === "custom" ? (
        <CustomDates key={`${firstDay}:${lastDay}`} firstDay={firstDay} lastDay={lastDay} today={today} pending={pending} onApply={(from, to) => set({ from, to })} />
      ) : null}
    </div>
  );
}

function CustomDates({
  firstDay,
  lastDay,
  today,
  pending,
  onApply,
}: {
  firstDay: string;
  lastDay: string;
  today: string;
  pending: boolean;
  onApply: (from: string, to: string) => void;
}) {
  const [from, setFrom] = useState(firstDay);
  const [to, setTo] = useState(lastDay);
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onApply(from, to);
      }}
    >
      <Input type="date" aria-label="From" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} className="w-40" required />
      <span className="text-sm text-ink-muted">to</span>
      <Input type="date" aria-label="Through" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} className="w-40" required />
      <Button type="submit" disabled={pending || (from === firstDay && to === lastDay)}>
        Apply
      </Button>
    </form>
  );
}

/** Segmented control bound to a query param (e.g. species). */
export function Segmented({ name, options }: { name: string; options: { value: string; label: string }[] }) {
  const { params, set } = useSetParams();
  const current = params.get(name) ?? "";
  return (
    <div role="group" className="inline-flex rounded-lg border border-line bg-surface p-0.5">
      {[{ value: "", label: "All" }, ...options].map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={current === o.value}
          onClick={() => set({ [name]: o.value || null })}
          className={cn("rounded-md px-3 py-1.5 text-sm font-medium", current === o.value ? "bg-ink text-white" : "text-ink-muted hover:text-ink")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PageSizeSelect() {
  const { params, set } = useSetParams();
  return (
    <Select aria-label="Rows per page" value={params.get("pageSize") ?? "25"} onChange={(e) => set({ pageSize: e.target.value })} className="h-8 w-auto text-xs">
      {[10, 25, 50, 100].map((n) => (
        <option key={n} value={n}>
          {n} / page
        </option>
      ))}
    </Select>
  );
}
