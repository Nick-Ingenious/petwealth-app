import Link from "next/link";
import { Bell, CheckCircle2, CircleHelp, CreditCard, Gift, Package, Pencil, ScanLine, ShoppingBag, User } from "lucide-react";
import { PETS, planById } from "@/components/v2/data";
import { Avatar, Display, Eyebrow, List, Row, SectionTitle, Shell, href, money } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Profile (v2 mockup)" };

const icon = "size-5 text-[#0E4655]";

export default async function V2Profile({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  requireMockups();
  const { saved: savedId } = await searchParams;
  const saved = PETS.find((p) => p.id === savedId);
  const plan = planById("complete");

  return (
    <Shell tab="profile">
      <Eyebrow>Profile</Eyebrow>
      <Display className="mt-1 text-[44px] lg:text-[56px]">Eddie</Display>
      <p className="mt-1 text-[15px] text-[#4A5565]">Member since Dec 2026</p>

      {saved ? (
        <div className="mt-5 flex items-center gap-3 rounded-[20px] bg-[#2FA866]/12 p-4 text-[15px] font-semibold text-[#155C36]">
          <CheckCircle2 className="size-5 shrink-0" /> {saved.name}&apos;s details are saved.
        </div>
      ) : null}

      <SectionTitle className="mt-8" right={<Link href={href("/pets/new")} className="text-[14.5px] font-semibold text-[#0E4655]">Add a pet</Link>}>
        Your pets
      </SectionTitle>
      <div className="grid gap-3 lg:grid-cols-2">
        {PETS.map((p) => (
          <Link key={p.id} href={href(`/pets/${p.id}`)} className="flex items-center gap-4 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
            <Avatar pet={p} size={56} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-[17px] font-bold">{p.name}</span>
                {p.member ? <span className="shrink-0 whitespace-nowrap rounded-full bg-[#CAB3FF] px-2 py-0.5 text-[11.5px] font-bold text-[#19242B]">Member</span> : null}
              </span>
              <span className="block truncate text-[13.5px] text-[#4A5565]">{p.breed}</span>
              <span className="block truncate text-[13.5px] text-[#4A5565]">
                {p.age} · {p.weight}
              </span>
            </span>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#19242B]/[0.05] text-[#0E4655]" aria-hidden>
              <Pencil className="size-4" />
            </span>
            <span className="sr-only">Edit {p.name}</span>
          </Link>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div>
          <SectionTitle>Membership and orders</SectionTitle>
          <List>
            <Row to="/membership/manage" right={<span className="text-[13.5px] text-[#4A5565]">{money(plan.price)}/yr</span>}>
              <span className="flex items-center gap-3">
                <CreditCard className={icon} />
                <span>
                  <span className="block text-[15.5px] font-semibold">Mochi&apos;s membership</span>
                  <span className="block text-[13px] text-[#4A5565]">Complete · renews Dec 6, 2027</span>
                </span>
              </span>
            </Row>
            <Row to="/membership?pet=miso">
              <span className="flex items-center gap-3">
                <CreditCard className={icon} />
                <span className="text-[15.5px] font-semibold">Add Miso to membership</span>
              </span>
            </Row>
            <Row to="/register">
              <span className="flex items-center gap-3">
                <ScanLine className={icon} />
                <span className="text-[15.5px] font-semibold">Register a kit</span>
              </span>
            </Row>
            <Row to="/shop">
              <span className="flex items-center gap-3">
                <ShoppingBag className={icon} />
                <span className="text-[15.5px] font-semibold">Shop tests</span>
              </span>
            </Row>
            <Row to="/results">
              <span className="flex items-center gap-3">
                <Package className={icon} />
                <span className="text-[15.5px] font-semibold">Orders and kits</span>
              </span>
            </Row>
            <Row to="/refer" right={<span className="rounded-full bg-[#CAB3FF] px-2.5 py-1 text-[12px] font-bold">$30</span>}>
              <span className="flex items-center gap-3">
                <Gift className={icon} />
                <span className="text-[15.5px] font-semibold">Give $30, get $30</span>
              </span>
            </Row>
          </List>
        </div>
        <div>
          <SectionTitle>Account</SectionTitle>
          <List>
            <Row to="/notifications">
              <span className="flex items-center gap-3">
                <Bell className={icon} />
                <span>
                  <span className="block text-[15.5px] font-semibold">Notifications</span>
                  <span className="block text-[13px] text-[#4A5565]">Log check-ins, kit reminders, results</span>
                </span>
              </span>
            </Row>
            <Row to="/profile">
              <span className="flex items-center gap-3">
                <User className={icon} />
                <span className="text-[15.5px] font-semibold">My information</span>
              </span>
            </Row>
            <Row to="/ask">
              <span className="flex items-center gap-3">
                <CircleHelp className={icon} />
                <span className="text-[15.5px] font-semibold">Help</span>
              </span>
            </Row>
            <Row>
              <span className="text-[15.5px] font-semibold text-[#BE123C]">Sign out</span>
            </Row>
          </List>
        </div>
      </div>
    </Shell>
  );
}
