"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import type { AppV2Pet, AppV2PetStatus } from "@petwealth/api";
import { V2_STATUS } from "@petwealth/domain";
import { Avatar } from "./ui";

export type PickerPet = AppV2Pet & { status: AppV2PetStatus };

const STATUS_LABEL: Record<AppV2PetStatus, string> = { attention: "Need a look", pending: "At the lab", clear: "All clear", none: "No tests yet" };

/** A pet's row in the picker: photo or initial, name, details and where it stands. */
function Row({ pet, href, on }: { pet: PickerPet; href: string; on: boolean }) {
  return (
    <li>
      <Link href={href as never} aria-current={on ? "page" : undefined} className="flex min-h-[60px] items-center gap-3 px-4 py-2.5 hover:bg-[#19242B]/[0.03]">
        <Avatar pet={pet} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15.5px] font-bold">{pet.name}</span>
          {pet.details ? <span className="block truncate text-[13px] text-[#4A5565]">{pet.details}</span> : null}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-[13px] text-[#4A5565]">
          <span className="size-2.5 rounded-full" style={{ background: V2_STATUS[pet.status === "attention" ? "detected" : pet.status] }} />
          {STATUS_LABEL[pet.status]}
        </span>
        {on ? <Check className="size-4 shrink-0 text-[#0E4655]" strokeWidth={3} /> : null}
      </Link>
    </li>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className="px-1 text-[12.5px] font-bold uppercase tracking-[0.08em] text-[#4A5565]">{title}</h3>
      <ul className="mt-2 divide-y divide-[#19242B]/[0.07] overflow-hidden rounded-[20px] bg-white">{children}</ul>
    </section>
  );
}

/**
 * For accounts with many pets: one button in place of the pet chips. It opens a sheet with search,
 * the pets that need a look and those at the lab first, then everyone A to Z. Each row links to
 * `base?pet=`; `allHref` adds an "All" row.
 */
export function PetPicker({
  pets,
  current,
  base,
  allHref,
  tone = "light",
}: {
  pets: PickerPet[];
  current?: PickerPet;
  base: string;
  allHref?: string;
  tone?: "light" | "hero";
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const noun = pets.every((p) => p.species === "dog") ? "dogs" : pets.every((p) => p.species === "cat") ? "cats" : "pets";
  const one = noun.slice(0, -1);
  const sorted = useMemo(() => [...pets].sort((a, b) => a.name.localeCompare(b.name)), [pets]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const term = q.trim().toLowerCase();
  const filtered = sorted.filter((p) => !term || p.name.toLowerCase().includes(term));
  const attention = sorted.filter((p) => p.status === "attention");
  const pending = sorted.filter((p) => p.status === "pending");
  const link = (p: PickerPet) => `${base}?pet=${p.id}`;
  const trigger = tone === "hero" ? "bg-[#19242B]/35 text-white ring-1 ring-white/45 backdrop-blur-sm px-4" : "bg-white text-[#19242B] ring-1 ring-[#19242B]/10 pl-1.5 pr-4";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={tone === "hero" ? `Switch ${one}` : undefined}
        className={`inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full py-1 text-[14.5px] font-semibold ${trigger}`}
      >
        {tone === "hero" ? null : current ? (
          <Avatar pet={current} size={32} />
        ) : (
          <span className="flex size-8 items-center justify-center rounded-full bg-[#CAB3FF] text-[12px] font-bold text-[#19242B]">{pets.length}</span>
        )}
        {tone === "hero" ? "Switch" : current ? current.name : `All ${noun}`}
        <ChevronDown className="size-4" />
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#19242B]/45 lg:items-center" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Choose a ${one}`}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88dvh] w-full max-w-[520px] flex-col rounded-t-[32px] bg-[#F8F2EA] text-[#19242B] lg:rounded-[32px]"
          >
            <div className="px-5 pb-3 pt-5">
              <div className="flex items-center justify-between">
                <p className="text-[22px] font-bold">
                  Your {noun} <span className="font-normal text-[#4A5565]">({pets.length})</span>
                </p>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="flex size-11 items-center justify-center rounded-full hover:bg-[#19242B]/5">
                  <X className="size-5" />
                </button>
              </div>
              <label className="mt-3 flex h-12 items-center gap-2 rounded-full bg-white px-4 ring-1 ring-[#19242B]/10 focus-within:ring-[#0E4655]">
                <Search className="size-4 text-[#4A5565]" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={`Search ${pets.length} ${noun} by name`}
                  aria-label={`Search ${noun} by name`}
                  className="h-full min-w-0 flex-1 bg-transparent text-[15.5px] outline-none"
                  autoFocus
                />
              </label>
            </div>

            <div className="flex-1 overflow-y-auto px-5 pb-8">
              {allHref && !term ? (
                <ul className="overflow-hidden rounded-[20px] bg-white">
                  <li>
                    <Link href={allHref as never} aria-current={!current ? "page" : undefined} className="flex min-h-[60px] items-center gap-3 px-4 py-2.5">
                      <span className="flex size-10 items-center justify-center rounded-full bg-[#CAB3FF] text-[14px] font-bold">{pets.length}</span>
                      <span className="flex-1 text-[15.5px] font-bold">All {noun}</span>
                      {!current ? <Check className="size-4 text-[#0E4655]" strokeWidth={3} /> : null}
                    </Link>
                  </li>
                </ul>
              ) : null}
              {!term ? (
                <>
                  {attention.length ? (
                    <Group title="Need a look">
                      {attention.map((p) => (
                        <Row key={p.id} pet={p} href={link(p)} on={p.id === current?.id} />
                      ))}
                    </Group>
                  ) : null}
                  {pending.length ? (
                    <Group title="At the lab">
                      {pending.map((p) => (
                        <Row key={p.id} pet={p} href={link(p)} on={p.id === current?.id} />
                      ))}
                    </Group>
                  ) : null}
                  <Group title="Everyone, A to Z">
                    {sorted.map((p) => (
                      <Row key={p.id} pet={p} href={link(p)} on={p.id === current?.id} />
                    ))}
                  </Group>
                </>
              ) : filtered.length ? (
                <Group title={`${filtered.length} ${filtered.length === 1 ? one : noun}`}>
                  {filtered.map((p) => (
                    <Row key={p.id} pet={p} href={link(p)} on={p.id === current?.id} />
                  ))}
                </Group>
              ) : (
                <p className="mt-6 text-center text-[14.5px] text-[#4A5565]">No {noun} match &ldquo;{q}&rdquo;.</p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
