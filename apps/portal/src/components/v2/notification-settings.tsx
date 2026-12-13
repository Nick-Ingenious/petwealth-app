"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Bell, Gift, NotebookPen, Package } from "lucide-react";
import { KIT_WINDOW_DAYS, LOG_REMINDERS, PENDING_KIT, PETS, kitWindow, petById, type LogReminder } from "./data";
import { href } from "./ui";

/** An on/off switch with a visible label, 44px tap target. */
function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className="flex min-h-11 shrink-0 items-center"
    >
      <span className={`relative h-[31px] w-[51px] rounded-full transition-colors ${on ? "bg-[#0E4655]" : "bg-[#19242B]/15"}`}>
        <span className={`absolute top-[2px] size-[27px] rounded-full bg-white shadow transition-[left] ${on ? "left-[22px]" : "left-[2px]"}`} />
      </span>
    </button>
  );
}

function SettingRow({ icon, title, sub, on, onChange }: { icon: ReactNode; title: string; sub: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start gap-3 px-5 py-4">
      <span className="mt-0.5 text-[#0E4655]">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] font-semibold">{title}</span>
        <span className="mt-0.5 block text-[13.5px] leading-5 text-[#4A5565]">{sub}</span>
      </span>
      <Toggle on={on} onChange={onChange} label={title} />
    </div>
  );
}

const card = "overflow-hidden rounded-[24px] bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)]";
const icon = "size-5";

/**
 * Notification settings: health log check-ins (how often), a nudge to finish a kit that has
 * arrived but isn't back at the lab yet, and the notifications we already send.
 */
export function NotificationSettings() {
  const [logOn, setLogOn] = useState(true);
  const [often, setOften] = useState<LogReminder>("weekly");
  const [kitOn, setKitOn] = useState(true);
  const [resultsOn, setResultsOn] = useState(true);
  const [referOn, setReferOn] = useState(true);
  const names = PETS.map((p) => p.name).join(" and ");
  const kitPet = petById(PENDING_KIT.petId);
  const { day, left } = kitWindow();
  const delivered = new Date(`${PENDING_KIT.delivered}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <>
      <h2 className="mt-8 text-[19px] font-bold tracking-[-0.01em]">Health log</h2>
      <div className={`mt-3 ${card}`}>
        <SettingRow
          icon={<NotebookPen className={icon} />}
          title="Check-in reminders"
          sub={`A quick nudge to log anything new for ${names}: poop, gums, coughing or brushing.`}
          on={logOn}
          onChange={setLogOn}
        />
        {logOn ? (
          <div className="border-t border-[#19242B]/[0.07] px-5 pb-5 pt-4">
            <p className="text-[13.5px] font-semibold text-[#4A5565]">How often</p>
            <div className="mt-2 flex gap-2" role="radiogroup" aria-label="How often">
              {LOG_REMINDERS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={often === r.id}
                  onClick={() => setOften(r.id)}
                  className={`min-h-11 flex-1 rounded-full text-[14.5px] font-semibold ${often === r.id ? "bg-[#19242B] text-white" : "bg-white ring-1 ring-[#19242B]/10"}`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-[13.5px] text-[#4A5565]">{LOG_REMINDERS.find((r) => r.id === often)!.when}</p>
          </div>
        ) : null}
      </div>

      <h2 className="mt-8 text-[19px] font-bold tracking-[-0.01em]">Test kits</h2>
      <div className={`mt-3 ${card}`}>
        <SettingRow
          icon={<Package className={icon} />}
          title="Finish my kit"
          sub="Reminders to collect and send a kit that's waiting at home, until it's on its way to the lab."
          on={kitOn}
          onChange={setKitOn}
        />
        <div className="border-t border-[#19242B]/[0.07] px-5 pb-5 pt-4">
          <p className="text-[12.5px] font-bold uppercase tracking-[0.08em] text-[#4A5565]">Waiting at home</p>
          <p className="mt-1.5 text-[16px] font-bold">
            {kitPet.name}&apos;s {PENDING_KIT.name}
          </p>
          <p className="text-[13.5px] text-[#4A5565]">Arrived {delivered}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#19242B]/[0.07]" aria-hidden>
            <div className="h-full rounded-full bg-[#0E4655]" style={{ width: `${(day / KIT_WINDOW_DAYS) * 100}%` }} />
          </div>
          <p className="mt-2 flex justify-between text-[13.5px]">
            <span className="text-[#4A5565]">
              Day {day} of {KIT_WINDOW_DAYS}
            </span>
            <span className="font-semibold">{left} days left</span>
          </p>
          <p className="mt-3 text-[14px] leading-[21px] text-[#4A5565]">
            Your kit is made for results from a sample collected and sent within {KIT_WINDOW_DAYS} days of it arriving.
          </p>
          <Link
            href={href(`/kits/${PENDING_KIT.code}`)}
            className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#19242B] px-5 text-[14.5px] font-semibold text-white"
          >
            Collect the sample
          </Link>
        </div>
      </div>

      <h2 className="mt-8 text-[19px] font-bold tracking-[-0.01em]">Everything else</h2>
      <div className={`mt-3 divide-y divide-[#19242B]/[0.07] ${card}`}>
        <SettingRow icon={<Bell className={icon} />} title="Results are in" sub="As soon as a report is ready to read." on={resultsOn} onChange={setResultsOn} />
        <SettingRow icon={<Gift className={icon} />} title="Referral rewards" sub="When a friend joins with your link and $30 off is yours." on={referOn} onChange={setReferOn} />
      </div>

      <Link href={href("/nudges")} className="mt-5 inline-flex min-h-11 items-center text-[14.5px] font-semibold text-[#0E4655]">
        See what these look like on your phone
      </Link>
    </>
  );
}
