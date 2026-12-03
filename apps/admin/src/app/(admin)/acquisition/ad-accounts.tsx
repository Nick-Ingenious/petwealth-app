"use client";

import { useActionState } from "react";
import type { AdAccountOption } from "@petwealth/domain";
import { Button } from "@petwealth/ui";
import type { ActionResult } from "@/lib/action";
import { backfillAdSpendAction, disconnectGoogleAction, refreshGoogleAccountsAction, selectGoogleAccountsAction } from "./actions";

const formatId = (id: string) => (id.length === 10 ? `${id.slice(0, 3)}-${id.slice(3, 6)}-${id.slice(6)}` : id);

function Result({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  return (
    <p role="status" className={state.ok ? "text-[13px] text-pw-ink-2" : "text-[13px] font-semibold text-pw-bad"}>
      {state.ok ? state.message : state.error}
    </p>
  );
}

/** Checkboxes for the Google Ads accounts the connected sign-in can reach. */
export function GoogleAccountPicker({ available, selected }: { available: AdAccountOption[]; selected: AdAccountOption[] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(selectGoogleAccountsAction, null);
  const picked = new Set(selected.map((a) => a.id));
  return (
    <form action={action} className="flex flex-col gap-3">
      <fieldset>
        <legend className="mb-2 text-[13px] font-semibold">Accounts to sync</legend>
        <ul className="flex flex-col divide-y divide-pw-line-2 rounded-xl border border-pw-line-2 bg-white">
          {available.map((a) => (
            <li key={a.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3.5 py-2.5 text-[13px]">
                <input type="checkbox" name="account" value={a.id} defaultChecked={picked.has(a.id)} className="size-4 accent-pw-teal" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{a.name}</span>
                  <span className="block text-xs text-pw-ink-3">
                    <span className="whitespace-nowrap">{formatId(a.id)}</span>
                    {a.loginCustomerId ? (
                      <>
                        {" "}
                        <span className="whitespace-nowrap">· via manager {formatId(a.loginCustomerId)}</span>
                      </>
                    ) : null}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save accounts"}
        </Button>
        <Result state={state} />
      </div>
    </form>
  );
}

export function RefreshAccountsButton() {
  const [state, action, pending] = useActionState<ActionResult | null>(refreshGoogleAccountsAction, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <Button type="submit" variant="secondary" size="sm" disabled={pending}>
        {pending ? "Checking…" : "Check for new accounts"}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function DisconnectGoogleButton() {
  const [state, action, pending] = useActionState<ActionResult | null>(disconnectGoogleAction, null);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm("Disconnect Google Ads? The hourly sync stops reading it. Spend already synced stays.")) e.preventDefault();
      }}
      className="flex flex-wrap items-center gap-3"
    >
      <Button type="submit" variant="ghost" size="sm" disabled={pending}>
        {pending ? "Disconnecting…" : "Disconnect"}
      </Button>
      <Result state={state} />
    </form>
  );
}

/** Re-pull 90 days from every connected platform, for gaps like a platform connected mid-month. */
export function BackfillButton() {
  const [state, action, pending] = useActionState<ActionResult | null>(backfillAdSpendAction, null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="secondary" size="sm" disabled={pending}>
          {pending ? "Pulling 90 days…" : "Pull the last 90 days"}
        </Button>
        <span className="text-[13px] text-pw-ink-3">
          {pending ? "This can take a minute. Keep this page open." : "Re-syncs every connected platform. Use it when a month looks short."}
        </span>
      </div>
      <Result state={state} />
    </form>
  );
}
