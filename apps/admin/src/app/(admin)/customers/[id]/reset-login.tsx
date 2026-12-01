"use client";

import { useState, useTransition } from "react";
import { Button } from "@petwealth/ui";
import { resetPortalLoginAction } from "./actions";

export function ResetLogin({ customerId, email }: { customerId: string; email: string }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="space-y-2">
      <Button
        size="sm"
        variant="secondary"
        disabled={pending}
        onClick={() => {
          if (!confirm(`Reset the app login for ${email}?\n\nThe next login with this email attaches to this customer. Their orders, pets, kits and results stay.`)) return;
          start(async () => {
            const r = await resetPortalLoginAction(customerId);
            setMessage(r.ok ? { ok: true, text: r.message ?? "Login reset." } : { ok: false, text: r.error });
          });
        }}
      >
        {pending ? "Resetting…" : "Reset app login"}
      </Button>
      {message ? <p className={`text-xs ${message.ok ? "text-ink-muted" : "text-red-600"}`}>{message.text}</p> : null}
    </div>
  );
}
