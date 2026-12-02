"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { TR } from "@petwealth/ui";

/**
 * A table row that opens `href` when clicked anywhere on it. Replaces the
 * stretched-link trick (an `::after` overlay on a `relative` row), which some
 * Safari versions don't support: the overlay escapes the row and covers the
 * whole page, so clicking the search box opened a random record.
 * Keep a real <Link> inside the row for keyboard and screen-reader users.
 */
export function RowLink({ href, children }: { href?: string; children: ReactNode }) {
  const router = useRouter();
  if (!href) return <TR>{children}</TR>;
  function onClick(e: MouseEvent<HTMLTableRowElement>) {
    // Links, buttons and fields inside the row handle their own clicks.
    if ((e.target as HTMLElement).closest("a, button, input, select, textarea, label")) return;
    if (window.getSelection()?.toString()) return; // selecting text, not navigating
    if (e.metaKey || e.ctrlKey) window.open(href!, "_blank");
    else router.push(href as Route);
  }
  return <TR className="cursor-pointer" onClick={onClick}>{children}</TR>;
}
