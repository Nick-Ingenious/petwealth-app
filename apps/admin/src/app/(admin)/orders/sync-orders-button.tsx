"use client";

import { useState, useTransition } from "react";
import { Download } from "lucide-react";
import { Button } from "@petwealth/ui";
import { syncShopifyOrdersAction, type OrderSyncResult } from "./sync-actions";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDay = (s: string) => {
  const d = new Date(`${s}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return iso(d);
};
const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Catch-up: bring in Shopify orders the webhooks never delivered (e.g. Faire, $0 samples). */
export function SyncOrdersButton({ configured }: { configured: boolean }) {
  const now = new Date();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
  const [through, setThrough] = useState(iso(now));
  const [result, setResult] = useState<OrderSyncResult | null>(null);
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <Button
        variant="secondary"
        disabled={!configured}
        title={configured ? undefined : "Add SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET in Vercel to enable"}
        onClick={() => setOpen(true)}
      >
        <Download className="size-4" aria-hidden />
        Sync orders from Shopify
      </Button>
    );
  }
  const created = result?.ok ? result.data.created : [];
  return (
    <div className="w-full max-w-md rounded-xl border border-line bg-white p-4 text-sm shadow-sm">
      <p className="font-medium">Sync orders from Shopify</p>
      <p className="mt-1 text-xs text-ink-muted">Adds paid or free orders Shopify has and the admin doesn&apos;t. Orders already here are left alone.</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-ink-muted">
          From
          <input type="date" value={from} max={through} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border border-line px-2 py-1.5 text-sm text-ink" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">
          Through
          <input type="date" value={through} min={from} onChange={(e) => setThrough(e.target.value)} className="rounded-lg border border-line px-2 py-1.5 text-sm text-ink" />
        </label>
        <Button disabled={pending || !from || !through} onClick={() => start(async () => setResult(await syncShopifyOrdersAction(from, addDay(through))))}>
          {pending ? "Syncing…" : "Sync"}
        </Button>
        <Button variant="ghost" disabled={pending} onClick={() => { setOpen(false); setResult(null); }}>
          Close
        </Button>
      </div>
      {result ? (
        <div role="status" className="mt-3 space-y-1 text-xs">
          {result.ok ? (
            <>
              <p className="text-ink">
                Shopify has {result.data.found} orders in these dates. {result.data.alreadyHere} were already here,{" "}
                <strong>{created.length} added</strong>
                {created.length ? ` (${money(created.reduce((a, c) => a + c.totalCents, 0))})` : ""}.
              </p>
              {created.length ? <p className="text-ink-muted">Added: {created.map((c) => c.name).join(", ")}</p> : null}
              {result.data.refunded.length ? (
                <p className="text-ink">
                  Marked refunded: {result.data.refunded.map((r) => `${r.name} (${money(r.totalCents)}${r.kitsCancelled ? `, ${r.kitsCancelled} kits cancelled` : ""})`).join(", ")}
                </p>
              ) : null}
              {result.data.skipped.length ? (
                <p className="text-ink-muted">Not added: {result.data.skipped.map((s) => `${s.name} (${s.reason})`).join(", ")}</p>
              ) : null}
              {result.data.errors.length ? <p className="text-red-600">Failed: {result.data.errors.join("; ")}</p> : null}
            </>
          ) : (
            <p className="text-red-600">{result.error}</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
