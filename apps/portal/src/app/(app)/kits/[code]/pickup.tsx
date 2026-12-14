"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { CalendarCheck, LoaderCircle, Truck } from "lucide-react";
import { formatPickupDate, formatPickupTime } from "@petwealth/domain";
import { cancelPickupAction, pickupDaysAction, schedulePickupAction } from "./actions";

type Day = { date: string; readyTimes: string[]; latestTimes: string[]; defaultReadyTime: string | null; defaultLatestTime: string | null };
type Options = { address: string; phone: string | null; days: Day[] };
export type BookedPickup = { confirmationCode: string; date: string; readyTime: string; latestTime: string; instructions: string | null };

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** FedEx needs at least an hour between ready and latest. */
const latestFor = (day: Day, ready: string) => day.latestTimes.filter((t) => minutes(t) >= minutes(ready) + 60);

const field = "h-12 w-full rounded-2xl border border-zinc-300 bg-white px-3 text-base";

/** "Schedule a free FedEx pickup": a driver collects the sealed mailer from the customer's door. */
export function SchedulePickup({ code, mailerId, hasQrCode }: { code: string; mailerId: string; hasQrCode: boolean }) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Options | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [saving, startSaving] = useTransition();
  const [date, setDate] = useState<string | null>(null);
  const [ready, setReady] = useState("");
  const [latest, setLatest] = useState("");
  const [note, setNote] = useState("");

  const day = useMemo(() => options?.days.find((d) => d.date === date) ?? null, [options, date]);
  const latestOptions = day && ready ? latestFor(day, ready) : [];

  const chooseDay = (d: Day) => {
    setDate(d.date);
    const r = d.defaultReadyTime && d.readyTimes.includes(d.defaultReadyTime) ? d.defaultReadyTime : d.readyTimes[0]!;
    setReady(r);
    const l = latestFor(d, r);
    setLatest(d.defaultLatestTime && l.includes(d.defaultLatestTime) ? d.defaultLatestTime : (l.at(-1) ?? ""));
  };
  const chooseReady = (r: string) => {
    setReady(r);
    const l = day ? latestFor(day, r) : [];
    if (!l.includes(latest)) setLatest(l.at(-1) ?? "");
  };

  const start = () => {
    setOpen(true);
    setError(null);
    startLoading(async () => {
      const r = await pickupDaysAction(mailerId);
      if (!r.ok) return setError(r.error);
      setOptions(r.data);
      if (r.data.days[0]) chooseDay(r.data.days[0]);
    });
  };

  const book = () =>
    startSaving(async () => {
      setError(null);
      const r = await schedulePickupAction(code, mailerId, { date, readyTime: ready, latestTime: latest, instructions: note });
      if (!r.ok) setError(r.error);
    });

  return (
    <div className="rounded-3xl border border-zinc-200 bg-white p-5">
      <div className="flex items-start gap-3">
        <Truck className="mt-1 size-6 shrink-0 text-violet-500" aria-hidden />
        <div>
          <p className="text-xl font-semibold">Schedule a free FedEx pickup</p>
          <p className="mt-1 text-base text-zinc-600">A FedEx driver collects your sealed mailer from your door, so you don&apos;t have to go anywhere.</p>
        </div>
      </div>

      {!open ? (
        <button type="button" onClick={start} className="mt-4 flex h-14 w-full items-center justify-center rounded-full bg-lilac-300 text-lg font-semibold">
          Choose a pickup time
        </button>
      ) : loading ? (
        <p className="mt-4 flex items-center gap-2 text-base text-zinc-600">
          <LoaderCircle className="size-5 animate-spin" aria-hidden /> Checking FedEx pickup times…
        </p>
      ) : options ? (
        <div className="mt-5 space-y-5">
          <div className="rounded-2xl bg-zinc-50 p-4 text-base">
            <p className="text-zinc-500">FedEx will come to</p>
            <p className="mt-0.5 font-medium text-zinc-800">{options.address}</p>
            <Link href="/my-information" className="mt-1 inline-block text-sm font-semibold underline underline-offset-2">
              Change address
            </Link>
          </div>

          {!options.phone ? (
            <p role="alert" className="text-base text-zinc-700">
              FedEx needs a phone number to book a pickup.{" "}
              <Link href="/my-information" className="font-semibold underline underline-offset-2">
                Add your phone number
              </Link>{" "}
              and come back to this page.
            </p>
          ) : !options.days.length ? (
            <p role="alert" className="text-base text-zinc-700">
              FedEx has no pickup times for your address right now. You can drop your mailer off at a FedEx location instead.
            </p>
          ) : (
            <>
              <fieldset>
                <legend className="text-base font-semibold">Day</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {options.days.map((d) => (
                    <button
                      key={d.date}
                      type="button"
                      aria-pressed={d.date === date}
                      onClick={() => chooseDay(d)}
                      className={`h-11 rounded-full border px-4 text-base font-medium ${d.date === date ? "border-ink bg-ink text-white" : "border-zinc-300 bg-white"}`}
                    >
                      {formatPickupDate(d.date, { short: true })}
                    </button>
                  ))}
                </div>
              </fieldset>

              {day ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-base font-semibold">Ready from</span>
                    <select value={ready} onChange={(e) => chooseReady(e.target.value)} className={`mt-2 ${field}`}>
                      {day.readyTimes.filter((t) => latestFor(day, t).length).map((t) => (
                        <option key={t} value={t}>
                          {formatPickupTime(t)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-base font-semibold">Available until</span>
                    <select value={latest} onChange={(e) => setLatest(e.target.value)} className={`mt-2 ${field}`}>
                      {latestOptions.map((t) => (
                        <option key={t} value={t}>
                          {formatPickupTime(t)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : null}

              <label className="block">
                <span className="text-base font-semibold">Note for the driver</span> <span className="text-sm text-zinc-500">(optional)</span>
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={40} placeholder="For example: front porch" className={`mt-2 ${field}`} />
              </label>

              {hasQrCode ? (
                <p className="rounded-2xl bg-sun-50 p-4 text-base text-zinc-700">
                  <span className="font-semibold text-zinc-800">You&apos;ll need a printer.</span> Drivers can&apos;t scan QR codes, so we&apos;ll swap yours for a prepaid
                  label to print and attach to your mailer.
                </p>
              ) : null}

              <button
                type="button"
                onClick={book}
                disabled={saving || !date || !ready || !latest}
                aria-busy={saving}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-ink text-lg font-semibold text-white disabled:opacity-75"
              >
                {saving ? (
                  <>
                    <LoaderCircle className="size-5 animate-spin" aria-hidden /> Booking your pickup…
                  </>
                ) : (
                  "Book free pickup"
                )}
              </button>
            </>
          )}
          <button type="button" onClick={() => setOpen(false)} className="w-full text-center text-base font-semibold text-zinc-600 underline underline-offset-2">
            I&apos;ll drop it off myself
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The booked pickup: when, the confirmation number, and what to do before the driver comes. */
export function PickupBooked({ code, mailerId, pickup }: { code: string; mailerId: string; pickup: BookedPickup }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="rounded-3xl border border-zinc-200 bg-white p-5">
      <div className="flex items-start gap-3">
        <CalendarCheck className="mt-1 size-6 shrink-0 text-emerald-600" aria-hidden />
        <div>
          <p className="text-xl font-semibold">FedEx pickup booked</p>
          <p className="mt-1 text-lg text-zinc-800">
            {formatPickupDate(pickup.date)}, between {formatPickupTime(pickup.readyTime)} and {formatPickupTime(pickup.latestTime)}
          </p>
          <p className="mt-1 text-base text-zinc-500">
            Confirmation number {pickup.confirmationCode}
            {pickup.instructions ? ` · Note: ${pickup.instructions}` : ""}
          </p>
        </div>
      </div>
      <ol className="mt-4 list-decimal space-y-1 pl-6 text-base text-zinc-700">
        <li>Print your label below and attach it to your sealed mailer.</li>
        <li>Leave the mailer at your door by {formatPickupTime(pickup.readyTime)}, or hand it to the driver.</li>
      </ol>
      <button
        type="button"
        disabled={pending}
        aria-busy={pending}
        onClick={() =>
          confirm("Cancel your FedEx pickup? Your printed label still works if you drop the mailer off instead.") &&
          start(async () => {
            setError(null);
            const r = await cancelPickupAction(code, mailerId);
            if (!r.ok) setError(r.error);
          })
        }
        className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-zinc-300 bg-white px-4 text-base font-semibold disabled:opacity-75"
      >
        {pending ? (
          <>
            <LoaderCircle className="size-5 animate-spin" aria-hidden /> Cancelling…
          </>
        ) : (
          "Cancel pickup"
        )}
      </button>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}
