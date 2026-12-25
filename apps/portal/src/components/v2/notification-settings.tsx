"use client";

import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { Bell, NotebookPen, Package, Pill, Syringe, type LucideIcon } from "lucide-react";
import type { AppV2Notifications } from "@petwealth/api";
import { LOG_REMINDER_OPTIONS, type NotificationSettings } from "@petwealth/domain";
import { saveNotificationSettingsAction } from "@/app/(app)/v2/notifications/actions";
import { href } from "./ui";

/** "Kaia", "Kaia and Miso", "Kaia, Miso and Pip", or "your pets". */
export function petList(names: string[]): string {
  if (!names.length) return "your pets";
  return names.length < 2 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (next: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E4655] ${on ? "bg-[#0E4655]" : "bg-[#19242B]/15"}`}
    >
      <span className={`absolute top-[2px] size-[27px] rounded-full bg-white shadow-[0_2px_6px_rgba(25,36,43,0.2)] transition-[left] ${on ? "left-[22px]" : "left-[2px]"}`} />
    </button>
  );
}

function SettingRow({ Icon, title, sub, on, onChange }: { Icon: LucideIcon; title: string; sub: string; on: boolean; onChange: (next: boolean) => void }) {
  return (
    <div className="flex items-start gap-3 px-5 py-4">
      <Icon className="mt-0.5 size-5 shrink-0 text-[#0E4655]" strokeWidth={1.8} />
      <div className="min-w-0 flex-1">
        <p className="text-[15.5px] font-semibold">{title}</p>
        <p className="mt-0.5 text-[13.5px] leading-5 text-[#4A5565]">{sub}</p>
      </div>
      <Switch on={on} label={title} onChange={onChange} />
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-[19px] font-bold tracking-[-0.01em]">{title}</h2>
      <div className="divide-y divide-[#19242B]/8 overflow-hidden rounded-[28px] bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)]">{children}</div>
    </section>
  );
}

/** The settings, saved as soon as they change (shown straight away, put back if saving fails). */
export function NotificationSettingsForm({ settings, petNames, kitAtHome }: AppV2Notifications) {
  const [shown, setShown] = useOptimistic(settings, (cur, change: Partial<NotificationSettings>) => ({ ...cur, ...change }));
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // The last choice of how often, so turning reminders back on keeps it.
  const [often, setOften] = useState<"daily" | "weekly">(settings.logReminders === "weekly" ? "weekly" : "daily");

  const save = (change: Partial<NotificationSettings>) =>
    start(async () => {
      setError(null);
      setShown(change);
      const res = await saveNotificationSettingsAction(change);
      if (!res.ok) setError(res.error);
    });

  const logOn = shown.logReminders !== "off";
  const when = LOG_REMINDER_OPTIONS.find((o) => o.id === (logOn ? shown.logReminders : often))!.when;

  return (
    <>
      <Section title="Health log">
        <SettingRow
          Icon={NotebookPen}
          title="Check-in reminders"
          sub={`A quick nudge to log anything new for ${petList(petNames)}: poop, gums, coughing or brushing.`}
          on={logOn}
          onChange={(next) => save({ logReminders: next ? often : "off" })}
        />
        {logOn ? (
          <div className="px-5 pb-5 pt-4">
            <p id="how-often" className="text-[13.5px] font-semibold text-[#4A5565]">
              How often
            </p>
            <div role="radiogroup" aria-labelledby="how-often" className="mt-2 flex max-w-[400px] gap-2">
              {LOG_REMINDER_OPTIONS.map((o) => {
                const on = shown.logReminders === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => {
                      setOften(o.id);
                      if (!on) save({ logReminders: o.id });
                    }}
                    className={`min-h-11 flex-1 rounded-full text-[14.5px] font-semibold ${on ? "bg-[#19242B] text-white" : "border border-[#19242B]/15 bg-white text-[#19242B]"}`}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2.5 text-[13.5px] leading-5 text-[#4A5565]">{when}</p>
          </div>
        ) : null}
        <SettingRow
          Icon={Syringe}
          title="Shot reminders"
          sub="A notification and an email a month before the next shot you logged is due."
          on={shown.shotReminders}
          onChange={(next) => save({ shotReminders: next })}
        />
        <SettingRow
          Icon={Pill}
          title="Medicine reminders"
          sub="A notification when a medicine on a schedule is due, and an email too when doses are a week or more apart."
          on={shown.medicineReminders}
          onChange={(next) => save({ medicineReminders: next })}
        />
      </Section>

      <Section title="Test kits">
        <SettingRow
          Icon={Package}
          title="Finish my kit"
          sub="Reminders to collect and send a kit that's waiting at home, until it's on its way to our lab."
          on={shown.kitReminders}
          onChange={(next) => save({ kitReminders: next })}
        />
        {kitAtHome ? (
          <div className="px-5 pb-5 pt-4">
            <p className="text-[12.5px] font-bold uppercase tracking-[0.08em] text-[#4A5565]">Waiting at home</p>
            <p className="mt-1.5 text-[16px] font-bold">{kitAtHome.petName ? `${kitAtHome.petName}'s ${kitAtHome.kitName}` : kitAtHome.kitName}</p>
            <Link
              href={href(`/kits/${encodeURIComponent(kitAtHome.code)}`)}
              className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#19242B] px-5 text-[14.5px] font-semibold text-white"
            >
              {kitAtHome.next === "register" ? "Register the kit" : kitAtHome.next === "ship" ? "Send it to our lab" : "Collect the sample"}
            </Link>
          </div>
        ) : null}
      </Section>

      <Section title="Everything else">
        <SettingRow
          Icon={Bell}
          title="Kit and result updates"
          sub="When a sample is on its way, reaches our lab, and when results are ready to read."
          on={shown.kitUpdates}
          onChange={(next) => save({ kitUpdates: next })}
        />
      </Section>

      {error ? (
        <p role="alert" className="mt-4 text-[14px] text-[#B42318]">
          {error}
        </p>
      ) : null}
    </>
  );
}
