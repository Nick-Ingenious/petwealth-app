"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@petwealth/ui";

/** Month picker bound to `?month=YYYY-MM`. The newest month is the default, so it clears the param. */
export function MonthPicker({ value, months }: { value: string; months: { value: string; label: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  return (
    <label className={cn("relative inline-flex items-center", pending && "opacity-70")}>
      <span className="sr-only">Report month</span>
      <select
        value={value}
        onChange={(e) => {
          const month = e.target.value;
          const href = month === months[0]?.value ? pathname : `${pathname}?month=${month}`;
          start(() => router.replace(href as never, { scroll: false }));
        }}
        className="h-10 cursor-pointer appearance-none rounded-full border border-pw-line bg-white pr-10 pl-4 text-[13px] font-semibold text-pw-slate"
      >
        {months.map((m, i) => (
          <option key={m.value} value={m.value}>
            {m.label}
            {i === 0 ? " · month to date" : ""}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-4 size-3.5 text-pw-slate" />
    </label>
  );
}

/** The browser's print dialog saves the report as a PDF; the admin chrome hides itself in print. */
export function ExportButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="h-10 rounded-full bg-pw-slate px-[18px] text-[13px] font-semibold text-white hover:bg-pw-teal print:hidden"
    >
      Export PDF
    </button>
  );
}
