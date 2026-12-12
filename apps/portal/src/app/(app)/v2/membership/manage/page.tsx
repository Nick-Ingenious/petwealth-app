import Link from "next/link";
import { Check, PartyPopper } from "lucide-react";
import { PANEL_NAME, petById, planById, type Panel } from "@/components/v2/data";
import { Back, Card, Display, Eyebrow, List, MockNote, Row, SectionTitle, Shell, href, money } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "My membership (v2 mockup)" };

const FOLLOW_UP: Panel = "oral";

export default async function V2MembershipManage({ searchParams }: { searchParams: Promise<{ welcome?: string; plan?: string }> }) {
  requireMockups();
  const sp = await searchParams;
  const pet = petById("kaia");
  const plan = planById(sp.plan);
  const other = planById(plan.id === "complete" ? "essentials" : "complete");

  return (
    <Shell tab="profile">
      <Back to="/profile" />
      {sp.welcome ? (
        <div className="mt-5 flex items-center gap-3 rounded-[24px] bg-[#2FA866]/12 p-4 text-[#155C36]">
          <PartyPopper className="size-6 shrink-0" />
          <p className="text-[15px] font-semibold">Welcome. {pet.name}&apos;s membership year starts now.</p>
        </div>
      ) : null}
      <Eyebrow className="mt-6">{plan.name} membership</Eyebrow>
      <Display className="mt-1 text-[44px] lg:text-[56px]">{pet.name}&apos;s year</Display>
      <p className="mt-1 text-[15px] text-[#4A5565]">
        {money(plan.price)} a year · renews Dec 6, 2027
      </p>

      <Card className="mt-6">
        <div className="flex items-baseline justify-between">
          <p className="text-[16px] font-bold">Month 1 of 12</p>
          <p className="text-[13.5px] text-[#4A5565]">Next: June 2027</p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#19242B]/10">
          <div className="h-full w-[8.3%] rounded-full bg-[#0E4655]" />
        </div>
      </Card>

      <SectionTitle className="mt-8">What&apos;s included</SectionTitle>
      <List>
        <Row right={<span className="flex items-center gap-1 text-[13px] font-semibold text-[#1E7A48]"><Check className="size-4" /> Done</span>}>
          <span className="block text-[15.5px] font-semibold">{plan.id === "complete" ? "Complete Health Kit" : `${PANEL_NAME[FOLLOW_UP]} test`}</span>
          <span className="block text-[13px] text-[#4A5565]">Results ready Dec 9, 2026</span>
        </Row>
        <Row right={<span className="text-[14px] font-semibold text-[#0E4655]">Change</span>}>
          <span className="block text-[15.5px] font-semibold">Follow-up {PANEL_NAME[FOLLOW_UP].toLowerCase()} test</span>
          <span className="block text-[13px] text-[#4A5565]">Ships June 2027 · picked from her results</span>
        </Row>
        <Row to="/plan">
          <span className="block text-[15.5px] font-semibold">Action plan and reminders</span>
          <span className="block text-[13px] text-[#4A5565]">1 of 4 steps done</span>
        </Row>
        <Row to="/ask">
          <span className="block text-[15.5px] font-semibold">Questions answered</span>
          <span className="block text-[13px] text-[#4A5565]">Ask the Petwealth care team anytime</span>
        </Row>
      </List>

      <SectionTitle className="mt-8">Billing</SectionTitle>
      <List>
        <Row right={<span className="text-[14px] font-semibold text-[#0E4655]">Update</span>}>
          <span className="block text-[15.5px] font-semibold">Visa ending 4242</span>
          <span className="block text-[13px] text-[#4A5565]">Next charge {money(plan.price)} on Dec 6, 2027</span>
        </Row>
        <Row to={`/membership?pet=${pet.id}&plan=${other.id}`}>
          <span className="block text-[15.5px] font-semibold">Switch to {other.name}</span>
          <span className="block text-[13px] text-[#4A5565]">
            {money(other.price)} a year · {other.summary.toLowerCase()}
          </span>
        </Row>
        <Row to="/membership?pet=miso">
          <span className="block text-[15.5px] font-semibold">Add Miso</span>
          <span className="block text-[13px] text-[#4A5565]">Each pet has their own membership year</span>
        </Row>
      </List>

      <Link href={href("/membership/manage")} className="mt-6 block text-center text-[15px] font-semibold text-[#BE123C]">
        Cancel membership
      </Link>

      <MockNote>Mockup: billing, switching and cancelling aren&apos;t wired. The card is sample data.</MockNote>
    </Shell>
  );
}
