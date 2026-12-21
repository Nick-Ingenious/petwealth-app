"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition, type ChangeEvent } from "react";
import { ArrowRight, Check, Lightbulb, Loader2, Plus, ScanLine, Trash2 } from "lucide-react";
import {
  MAX_KITS_PER_MAILER,
  PANEL_LABEL,
  SPECIES_LABEL,
  clearAutoPicked,
  kitCodeFromQr,
  normalizeKitCode,
  petForCheckedKit,
  registerReturnPath,
  type Panel,
  type RegisterDraftRow,
  type Species,
} from "@petwealth/domain";
import { cn } from "@petwealth/ui";
import { KitImage } from "@/components/brand";
import { PrimaryButton, TextField } from "@/components/fields";
import { ConfirmPets } from "./confirm-pets";
import { checkKitAction, registerKitsAction, type AddressInput } from "./actions";
import { Scanner, canScanInApp } from "./scanner";

interface Pet {
  id: string;
  name: string;
  species: Species;
  breed: string | null;
  sex: string | null;
  weightLbs: number | null;
}
interface Row {
  /** Stable for the row's life, so a slow check or a removed row never lands on another kit. */
  key: number;
  code: string;
  state: "empty" | "checking" | "ok" | "error";
  species?: Species;
  panel?: Panel;
  message?: string;
  petId: string;
  /** We picked the pet (the only one that fits), not the customer. */
  autoPicked: boolean;
}

const emptyRow = (key: number): Row => ({ key, code: "", state: "empty", petId: "", autoPicked: false });
const emptyAddress: AddressInput = { line1: "", line2: "", city: "", region: "", postalCode: "" };

export function RegisterForm({
  pets,
  initialRows,
  newPetId,
  newPetFor,
  needsAddress,
}: {
  pets: Pet[];
  initialRows: RegisterDraftRow[];
  newPetId: string | null;
  newPetFor: string | null;
  needsAddress: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(initialRows.length ? initialRows.map((r, i) => ({ ...emptyRow(i), code: r.code, petId: r.petId })) : [emptyRow(0)]);
  const nextKey = useRef(Math.max(initialRows.length, 1));
  const [scanFor, setScanFor] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // No address on file means no FedEx label: ask for it here instead of failing at the end.
  const [address, setAddress] = useState<AddressInput>(emptyAddress);
  const [addressError, setAddressError] = useState<string | null>(null);
  const setAddr = (k: keyof AddressInput) => (e: ChangeEvent<HTMLInputElement>) => setAddress((a) => ({ ...a, [k]: e.target.value }));
  const [pending, start] = useTransition();
  const [scannable, setScannable] = useState(false);
  useEffect(() => setScannable(canScanInApp()), []);

  // Every change names its row by key and touches that row only.
  const update = (key: number, patch: Partial<Row>) => setRows((r) => r.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const check = useCallback(async (key: number, raw: string) => {
    const code = normalizeKitCode(raw);
    if (!code) return update(key, { state: "empty" });
    update(key, { code, state: "checking" });
    const res = await checkKitAction(code);
    if (!res.ok) return update(key, { state: "error", message: res.error });
    if (!res.data.ok) return update(key, { state: "error", message: res.data.message });
    const d = res.data; // narrowed: a valid, available kit code
    setRows((all) => {
      if (all.some((r) => r.key !== key && r.code === d.code && r.state === "ok")) {
        return all.map((r) => (r.key === key ? { ...r, state: "error", message: "You've already added this kit." } : r));
      }
      return all.map((r) => {
        if (r.key !== key) return r;
        const pick = petForCheckedKit({ code: d.code, species: d.species, currentPetId: r.petId, pets, newPetId, newPetFor, kitCount: all.length });
        return { ...r, code: d.code, state: "ok" as const, species: d.species, panel: d.panel, message: undefined, petId: pick.petId, autoPicked: pick.autoPicked || (r.autoPicked && r.petId === pick.petId) };
      });
    });
  }, [pets, newPetId, newPetFor]);

  // Validate codes that arrived via the QR link (?kit=…) or after adding a pet.
  useEffect(() => {
    rows.forEach((r) => r.code && r.state === "empty" && check(r.key, r.code));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [confirming, setConfirming] = useState(false);
  const addKit = () => {
    const key = nextKey.current++;
    setRows((r) => [...clearAutoPicked(r), emptyRow(key)]);
  };

  const ready = rows.filter((r) => r.state === "ok" && r.petId);
  const blocked = rows.some((r) => r.code && (r.state !== "ok" || !r.petId));

  const submit = () =>
    start(async () => {
      setError(null);
      setAddressError(null);
      const res = await registerKitsAction(
        ready.map((r) => ({ kitCode: r.code, petId: r.petId })),
        needsAddress ? address : undefined,
      );
      if (!res.ok) {
        if (res.fieldErrors?.address) return setAddressError("Check your address: use a 2-letter state and a 5-digit ZIP.");
        return setError(res.error);
      }
      router.push(`/kits/${res.data.firstCode}?registered=1` as never);
    });

  // The way back carries every kit's pet, and which kit the new pet is for.
  const addPetHref = (forRow: Row) => {
    const back = registerReturnPath(rows, forRow.code);
    return `/pets/new?${forRow.species ? `species=${forRow.species}&` : ""}returnTo=${encodeURIComponent(back)}`;
  };

  return (
    <div className="space-y-5">
      {rows.map((row, i) => {
        const choices = row.species ? pets.filter((p) => p.species === row.species) : [];
        return (
          <section key={row.key} className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-2xl font-semibold">Kit #{i + 1}</h2>
              {rows.length > 1 ? (
                <button type="button" onClick={() => setRows((r) => r.filter((x) => x.key !== row.key))} aria-label={`Remove kit ${i + 1}`} className="p-2 text-zinc-400">
                  <Trash2 className="size-5" />
                </button>
              ) : null}
            </div>
            <label className="relative block">
              <span className="absolute -top-2.5 left-4 bg-white px-1 text-sm text-zinc-500">
                Test Kit ID<span className="text-red-500">*</span>
              </span>
              <input
                value={row.code}
                onChange={(e) => update(row.key, { code: e.target.value.toUpperCase(), state: "empty", message: undefined })}
                onBlur={(e) => check(row.key, e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), check(row.key, (e.target as HTMLInputElement).value))}
                placeholder="FRES-001-937"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={row.state === "error"}
                className={cn("h-16 w-full rounded-2xl border bg-white pl-5 pr-28 font-mono text-xl tracking-wide focus:outline-none focus:ring-4 focus:ring-lilac-100", row.state === "error" ? "border-red-400" : "border-zinc-200")}
              />
              <span className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1">
                {scannable && row.state !== "ok" && row.state !== "checking" ? (
                  <button
                    type="button"
                    onClick={() => setScanFor(row.key)}
                    className="flex h-10 items-center gap-1.5 rounded-full bg-lilac-100 px-3.5 text-base font-semibold text-ink"
                    aria-label="Scan the QR code on the tube"
                  >
                    <ScanLine className="size-5" aria-hidden /> Scan
                  </button>
                ) : null}
                {row.state === "checking" ? <Loader2 className="size-6 animate-spin text-zinc-400" /> : null}
                {row.state === "ok" ? (
                  <span className="grid size-9 place-items-center rounded-full bg-emerald-50 text-emerald-500"><Check className="size-5" /></span>
                ) : null}
              </span>
            </label>
            {row.state === "error" ? <p role="alert" className="mt-2 text-sm text-red-600">{row.message}</p> : null}
            {row.state === "ok" && row.species && row.panel ? (
              <>
                <KitImage species={row.species} panel={row.panel} className="mx-auto mt-4 h-auto w-full max-w-xs object-contain" />
                <p className="mt-2 text-sm text-zinc-500">{SPECIES_LABEL[row.species].noun} {PANEL_LABEL[row.panel]} Health Kit</p>
              </>
            ) : null}

            {row.state === "ok" ? (
              <div className="mt-5">
                <h3 className="mb-3 text-xl">Who is this kit for?</h3>
                {choices.length && !row.petId ? <p className="-mt-2 mb-3 text-zinc-500">Choose a pet to continue.</p> : null}
                <div className="space-y-2">
                  {choices.map((p) => (
                    <label key={p.id} className={cn("flex cursor-pointer items-center gap-4 rounded-3xl border-2 p-4", row.petId === p.id ? "border-indigo-500 bg-indigo-50/60" : "border-zinc-100")}>
                      <input type="radio" name={`pet-${row.key}`} className="sr-only" checked={row.petId === p.id} onChange={() => update(row.key, { petId: p.id, autoPicked: false })} />
                      <span className="grid size-14 shrink-0 place-items-center rounded-full bg-lilac-100 text-2xl" aria-hidden>{p.species === "dog" ? "🐶" : "🐱"}</span>
                      <span>
                        <span className="block text-xl font-semibold">{p.name}</span>
                        <span className="text-zinc-500">{[p.breed, p.sex && p.sex[0]!.toUpperCase() + p.sex.slice(1), p.weightLbs && `${p.weightLbs} lbs`].filter(Boolean).join(" · ")}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <Link href={addPetHref(row) as never} className={cn("mt-3 flex h-14 items-center justify-center gap-2 rounded-full text-lg font-semibold", choices.length ? "border border-zinc-200 bg-white" : "bg-lilac-300")}>
                  <Plus className="size-5" /> {choices.length ? "Add another pet" : "Add Pet to Kit"}
                </Link>
              </div>
            ) : null}
          </section>
        );
      })}

      <section>
        <h2 className="mb-3 text-3xl font-semibold">Have another test kit?</h2>
        <button
          type="button"
          disabled={rows.length >= MAX_KITS_PER_MAILER}
          onClick={() => addKit()}
          className="flex h-14 w-full items-center justify-center rounded-full border border-zinc-200 bg-white text-lg font-semibold disabled:opacity-50"
        >
          Enter Kit ID
        </button>
      </section>

      <div className="flex gap-3 rounded-3xl bg-sun-50 p-5 text-lg text-zinc-700">
        <Lightbulb className="mt-1 size-6 shrink-0 text-amber-500" aria-hidden />
        <p>Kits you register together ship in one mailer with one FedEx code. Up to {MAX_KITS_PER_MAILER} tubes.</p>
      </div>

      {needsAddress ? (
        <fieldset className="space-y-3 rounded-3xl bg-white p-5 shadow-sm">
          <legend className="float-left mb-1 w-full text-2xl font-semibold">Your shipping address</legend>
          <p className="clear-left text-zinc-500">FedEx needs it for your return label. We&apos;ll save it to your account.</p>
          <TextField name="line1" label="Street address" required autoComplete="address-line1" value={address.line1} onChange={setAddr("line1")} />
          <TextField name="line2" label="Apt, suite (optional)" autoComplete="address-line2" value={address.line2} onChange={setAddr("line2")} />
          <div className="grid grid-cols-[1fr_5rem_7rem] gap-2">
            <TextField name="city" label="City" required autoComplete="address-level2" value={address.city} onChange={setAddr("city")} />
            <TextField name="region" label="ST" required maxLength={2} autoComplete="address-level1" className="uppercase" value={address.region} onChange={setAddr("region")} />
            <TextField name="postalCode" label="ZIP" required inputMode="numeric" autoComplete="postal-code" value={address.postalCode} onChange={setAddr("postalCode")} />
          </div>
          {addressError ? <p role="alert" className="text-sm text-red-600">{addressError}</p> : null}
        </fieldset>
      ) : null}

      {error ? <p role="alert" className="text-center text-red-600">{error}</p> : null}
      <PrimaryButton type="button" disabled={pending || !ready.length || blocked} onClick={() => setConfirming(true)}>
        {pending ? "Registering…" : `Register ${ready.length || ""} kit${ready.length === 1 ? "" : "s"}`} <ArrowRight className="size-5" aria-hidden />
      </PrimaryButton>
      <p className="text-center text-zinc-500">You&apos;ll get your FedEx shipping code on the next screen and by email.</p>

      {confirming ? (
        <ConfirmPets
          kits={ready.map((r) => ({ code: r.code, panel: r.panel, petId: r.petId, petName: pets.find((p) => p.id === r.petId)?.name ?? "your pet" }))}
          onBack={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            submit();
          }}
        />
      ) : null}

      {scanFor !== null ? (
        <Scanner
          onClose={() => setScanFor(null)}
          onResult={(value) => {
            const key = scanFor;
            setScanFor(null);
            check(key, kitCodeFromQr(value));
          }}
        />
      ) : null}
    </div>
  );
}
