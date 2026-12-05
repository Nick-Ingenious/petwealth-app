import Link from "next/link";
import { Gift } from "lucide-react";
import { Screen } from "@/components/brand";
import { INVITES, INVITE_STATUS } from "@/components/revenue/data";
import { Chip, MockBanner, PageHeader } from "@/components/revenue/ui";
import { requireCustomer } from "@/lib/auth";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Your invites" };

export default async function InvitesPage() {
  requireMockups();
  await requireCustomer({ next: "/refer/invites" });
  const count = (s: keyof typeof INVITE_STATUS) => INVITES.filter((i) => i.status === s).length;
  const stats = [
    { n: INVITES.length, label: "Invited" },
    { n: count("joined") + count("pending") + count("earned"), label: "Signed up" },
    { n: count("earned"), label: "Rewards earned" },
  ];

  return (
    <>
      <MockBanner />
      <Screen size="medium">
        <PageHeader title="Your invites" back="/refer" />

        <section className="grid grid-cols-3 gap-2.5">
          {stats.map((s) => (
            <div key={s.label} className="rounded-[18px] bg-white p-4 text-center shadow-[0_6px_14px_rgba(15,23,41,0.04)]">
              <p className="font-display text-[30px] leading-none text-[#19242B]">{s.n}</p>
              <p className="mt-1.5 text-[12.5px] font-medium text-[#4A5565]">{s.label}</p>
            </div>
          ))}
        </section>

        <section className="mt-4 flex items-center gap-3 rounded-[20px] bg-[#EFEAFE] p-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white">
            <Gift className="size-5 text-[#5B3FA8]" aria-hidden />
          </span>
          <span className="flex-1">
            <span className="block text-[15px] font-semibold text-[#19242B]">20% off your next order is ready</span>
            <span className="block text-[13px] text-[#4A5565]">Applied automatically at checkout or on your next subscription shipment.</span>
          </span>
        </section>

        <h2 className="mb-3 mt-6 text-[14.5px] font-bold text-[#19242B]">Invites</h2>
        <ul className="space-y-2">
          {INVITES.map((i) => {
            const s = INVITE_STATUS[i.status];
            return (
              <li key={i.id} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_6px_14px_rgba(15,23,41,0.04)]">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#F3ECE3] text-[15px] font-bold text-[#19242B]" aria-hidden>
                  {i.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-bold text-[#101828]">{i.name}</span>
                    <Chip tone={s.tone}>{s.label}</Chip>
                  </span>
                  <span className="mt-0.5 block truncate text-[13px] text-[#4A5565]">
                    {i.via} · {i.sent} · {s.detail}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>

        <Link href={"/refer" as never} className="mt-6 flex h-12 items-center justify-center rounded-full bg-[#19242B] text-[15px] font-semibold text-white lg:w-72">
          Invite more friends
        </Link>
      </Screen>
    </>
  );
}
