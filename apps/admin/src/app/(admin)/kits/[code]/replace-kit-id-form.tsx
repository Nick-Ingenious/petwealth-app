"use client";

import { useState, useTransition } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { Button, Field, Input } from "@petwealth/ui";
import { replaceKitCodeAction } from "./actions";

/**
 * Staff "Replace kit ID": corrects a mistyped ID and keeps the pet, order,
 * status and return mailer. This page's address holds the old ID, so staff move
 * to the new one, where the timeline shows the change.
 */
export function ReplaceKitIdForm({ kitCode, atLab }: { kitCode: string; atLab: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [newKitCode, setNewKitCode] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await replaceKitCodeAction({ kitCode, newKitCode, note: note.trim() || undefined });
      if (!r.ok) return setError(r.fieldErrors?.newKitCode?.[0] ?? r.error);
      router.replace(`/kits/${r.data.code}` as Route);
    });
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Correct kit ID" htmlFor="replace-code" hint="As printed on the tube. The pet, order, status and return mailer stay the same." error={error ?? undefined}>
        <Input
          id="replace-code"
          value={newKitCode}
          onChange={(e) => setNewKitCode(e.target.value)}
          placeholder={`e.g. ${kitCode.slice(0, 4)}-001-725`}
          required
          autoComplete="off"
          className="font-mono uppercase placeholder:normal-case"
        />
      </Field>
      <Field label="Note" htmlFor="replace-note" hint="Optional, saved to the timeline.">
        <Input id="replace-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </Field>
      {atLab ? <p className="text-sm text-amber-700">{kitCode} is checked in at the lab. Make sure the lab has the tube with the correct ID, because the kit stays checked in.</p> : null}
      <Button type="submit" variant="secondary" disabled={pending || !newKitCode.trim()} className="w-full">
        {pending ? "Replacing…" : "Replace kit ID"}
      </Button>
    </form>
  );
}
