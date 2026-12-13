import Link from "next/link";
import { Bell, CircleHelp, CreditCard, Gift, Package, ScanLine, ShoppingBag, User } from "lucide-react";
import { PETS, planById } from "@/components/v2/data";
import { Avatar, Display, Eyebrow, List, Row, SectionTitle, Shell, href, money } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Profile (v2 mockup)" };

const icon = "size-5 text-[#0E4655]";

export default async function V2Profile() {
  requireMockups();
  const plan = planById("complete");

  return (
    <Shell tab="profile">
      <Eyebrow>Profile</Eyebrow>
      <Display className="mt-1 text-[44px] lg:text-[56px]">Eddie</Display>
      <p className="mt-1 text-[15px] text-[#4A5565]">Member since Dec 2026</p>

      <SectionTitle className="mt-8" right={<span className="text-[14.5px] font-semibold text-[#0E4655]">Add a pet</span>}>
        Your pets
      </SectionTitle>
      <div className="grid gap-3 sm:grid-cols-2">
        {PETS.map((p) => (
          <Link key={p.id} href={href(`?pet=${p.id}`)} className="flex items-center gap-4 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
            <Avatar pet={p} size={56} />
            <span className="flex-1">
              <span className="block text-[17px] font-bold">{p.name}</span>
              <span className="block text-[13.5px] text-[#4A5565]">
                {p.breed} · {p.age}
              </span>
            </span>
            {p.member ? (
              <span className="rounded-full bg-[#0E4655]/10 px-2.5 py-1 text-[12px] font-bold text-[#0E4655]">Member</span>
            ) : (
              <span className="rounded-full bg-[#F3ECE3] px-2.5 py-1 text-[12px] font-bold text-[#4A5565]">One-off</span>
            )}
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
                  <span className="block text-[15.5px] font-semibold">Kaia&apos;s membership</span>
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
            <Row to="/refer" right={<span className="rounded-full bg-[#CAB3FF] px-2.5 py-1 text-[12px] font-bold">20%</span>}>
              <span className="flex items-center gap-3">
                <Gift className={icon} />
                <span className="text-[15.5px] font-semibold">Give 20%, get 20%</span>
              </span>
            </Row>
          </List>
        </div>
        <div>
          <SectionTitle>Account</SectionTitle>
          <List>
            <Row to="/nudges">
              <span className="flex items-center gap-3">
                <Bell className={icon} />
                <span className="text-[15.5px] font-semibold">Notifications</span>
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
