"use client";

import { useState, useTransition } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { Button } from "@petwealth/ui";
import { deleteKitAction } from "./actions";

/**
 * Frees the kit ID so it can be registered again (e.g. after a test). The
 * confirm says what goes with it; afterwards the kit page no longer exists,
 * so staff land on the order, customer or test list it came from.
 */
export function DeleteKitButton({ code, orderLabel, mailers, goTo }: { code: string; orderLabel: string | null; mailers: string[]; goTo: Route }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const confirmText = [
    `Delete kit ${code}?`,
    mailers.length ? `Its return mailer ${mailers.join(", ")} and FedEx label are deleted too (unless other kits share the mailer).` : null,
    orderLabel ? `It stays on order ${orderLabel} as a kit waiting for its tube.` : null,
    `The kit ID can then be registered again. This can't be undone.`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const run = () => {
    if (!confirm(confirmText)) return;
    start(async () => {
      const r = await deleteKitAction(code);
      if (!r.ok) return setError(r.error);
      router.push(goTo);
    });
  };

  return (
    <div className="space-y-2">
      <p className="text-sm text-ink-muted">
        Frees <span className="font-mono">{code}</span> so it can be registered again, for example after a test. Removes the pet, return mailer and label.
      </p>
      <Button type="button" variant="danger" size="sm" disabled={pending} onClick={run}>
        {pending ? "Deleting…" : "Delete kit"}
      </Button>
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
