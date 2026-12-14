import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  CreditCard,
  ExternalLink,
  PartyPopper,
  Repeat,
  XCircle,
} from "lucide-react";
import type { ReactNode } from "react";
import { getAppV2Home, myMembershipDetail, storeOptionsFromEnv } from "@petwealth/api";
import {
  MEMBERSHIP_PLAN_INFO,
  PANEL_WORD,
  PLAN_SUMMARY,
  V2_PANEL_NAME,
  dollars,
  kitProgressLine,
  longDate,
  membershipYearProgress,
  month6Line,
  type MembershipPlan,
} from "@petwealth/domain";
import { Month6Picker } from "@/components/v2/month6-picker";
import {
  Avatar,
  Back,
  Card,
  Display,
  Eyebrow,
  SectionTitle,
  Shell,
  href,
} from "@/components/v2/ui";
import { requireAppV2 } from "@/lib/app-v2";

export const metadata = { title: "Manage membership" };

const rowBase = "flex min-h-[72px] items-center gap-4 px-5 py-4";

/** One row of a white list card; a link when it has somewhere to go. */
function Row({
  icon,
  children,
  right,
  to,
  external,
}: {
  icon: ReactNode;
  children: ReactNode;
  right?: ReactNode;
  to?: string;
  external?: boolean;
}) {
  const body = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center">{icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
      {right ??
        (to && !external ? (
          <ChevronRight className="size-5 shrink-0 text-[#4A5565]" aria-hidden />
        ) : null)}
    </>
  );
  if (!to) return <li className={rowBase}>{body}</li>;
  return (
    <li>
      {external ? (
        <a
          href={to}
          target="_blank"
          rel="noopener noreferrer"
          className={`${rowBase} hover:bg-[#F8F2EA]/60`}
        >
          {body}
        </a>
      ) : (
        <Link href={to as never} className={`${rowBase} hover:bg-[#F8F2EA]/60`}>
          {body}
        </Link>
      )}
    </li>
  );
}

function List({ children }: { children: ReactNode }) {
  return (
    <ul className="divide-y divide-[#19242B]/8 overflow-hidden rounded-[28px] bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
      {children}
    </ul>
  );
}

const Done = ({ done }: { done: boolean }) =>
  done ? (
    <CheckCircle2 className="size-6 text-[#2FA866]" aria-label="Done" />
  ) : (
    <Circle className="size-6 text-[#C9C2B8]" aria-hidden />
  );

const Opens = () => (
  <ExternalLink className="size-4 shrink-0 text-[#4A5565]" aria-label="Opens petwealth.com" />
);

export default async function V2MembershipManage({
  searchParams,
}: {
  searchParams: Promise<{ pet?: string; welcome?: string }>;
}) {
  const ctx = await requireAppV2("/v2/membership/manage");
  const [home, sp] = await Promise.all([getAppV2Home(ctx), searchParams]);
  const pet = home.pets.find((p) => p.id === sp.pet) ?? home.pets[0];
  if (!pet) redirect("/pets/new");

  const {
    membership: m,
    firstKit,
    month6Kit,
    accountUrl,
  } = await myMembershipDetail(ctx, pet.id, storeOptionsFromEnv());
  const welcome = sp.welcome === "1";

  if (!m || m.state !== "active") {
    return (
      <Shell tab="home" pet={pet.id}>
        <Header pet={pet} />
        {welcome && !m ? (
          // Checkout went through, but the order hasn't reached us yet (it comes by webhook).
          <Card className="mt-6">
            <PartyPopper className="size-7 text-[#0E4655]" />
            <p className="mt-3 text-[22px] font-bold leading-tight tracking-[-0.02em]">
              Thanks for joining. We&apos;re setting up {pet.name}&apos;s membership.
            </p>
            <p className="mt-2 text-[14.5px] leading-[22px] text-[#4A5565]">
              It usually takes a minute or two. Refresh this page to see it.
            </p>
          </Card>
        ) : (
          <Card className="mt-6">
            <p className="text-[22px] font-bold leading-tight tracking-[-0.02em]">
              {m
                ? `${pet.name}'s ${MEMBERSHIP_PLAN_INFO[m.plan].name} membership has ended`
                : `${pet.name} isn't a member yet`}
            </p>
            <p className="mt-2 text-[14.5px] leading-[22px] text-[#4A5565]">
              Two tests a year, six months apart, so you can spot a change early.
            </p>
            <Link
              href={href(`/membership?pet=${pet.id}`)}
              className="mt-5 inline-flex min-h-12 items-center rounded-full bg-[#0E4655] px-6 text-[15px] font-semibold text-white"
            >
              {m ? "Join again" : "See memberships"}
            </Link>
          </Card>
        )}
      </Shell>
    );
  }

  const info = MEMBERSHIP_PLAN_INFO[m.plan];
  const otherId: MembershipPlan = m.plan === "complete" ? "essentials" : "complete";
  const other = MEMBERSHIP_PLAN_INFO[otherId];
  const progress = membershipYearProgress(new Date(m.currentPeriodStart), new Date(m.renewsAt));
  const year = Math.max(
    1,
    Math.round(
      (new Date(m.currentPeriodStart).getTime() - new Date(m.startedAt).getTime()) /
        (365.25 * 86_400_000),
    ) + 1,
  );
  const firstTitle =
    m.plan === "complete"
      ? "Complete Health Kit"
      : `${V2_PANEL_NAME[m.firstPanel ?? "fecal"]} test`;
  const firstInSentence =
    m.plan === "complete" ? "Complete Health Kit" : `${PANEL_WORD[m.firstPanel ?? "fecal"]} test`;
  const month6Name = V2_PANEL_NAME[m.month6Panel];
  const firstLink = firstKit?.kitCode
    ? href(`/kits/${encodeURIComponent(firstKit.kitCode)}`)
    : undefined;

  return (
    <Shell tab="home" pet={pet.id}>
      <Header pet={pet} />

      {welcome ? (
        <div className="mt-6 rounded-[28px] bg-[linear-gradient(180deg,#19242B_0%,#143E4A_100%)] p-6 text-white">
          <PartyPopper className="size-7 text-[#CAB3FF]" />
          <p className="mt-3 text-[22px] font-bold leading-tight tracking-[-0.02em]">
            Welcome to {info.name}. {pet.name}&apos;s year starts now.
          </p>
          <p className="mt-2 text-[14.5px] leading-[22px] text-white/80">
            {!firstKit || firstKit.status === "preparing"
              ? `The ${firstInSentence} ships this week. `
              : ""}
            {m.month6Changeable ? "Pick the month 6 test below any time before it ships." : null}
          </p>
        </div>
      ) : null}

      <Display className="mt-7 text-[44px] lg:text-[56px]">{info.name}</Display>
      <p className="mt-2 text-[15px] text-[#4A5565]">
        {dollars(info.priceCents)} a year · Renews {longDate(m.renewsAt)}
      </p>

      <Card className="mt-6">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[16px] font-bold">Month {progress.month} of 12</p>
          <p className="text-[13.5px] text-[#4A5565]">Year {year}</p>
        </div>
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-[#19242B]/10"
          role="progressbar"
          aria-label="Membership year"
          aria-valuemin={1}
          aria-valuemax={12}
          aria-valuenow={progress.month}
        >
          <div
            className="h-full rounded-full bg-[#0E4655]"
            style={{ width: `${Math.max(4, progress.fraction * 100)}%` }}
          />
        </div>
      </Card>

      <SectionTitle className="mt-9">What&apos;s included</SectionTitle>
      <List>
        <Row icon={<Done done={firstKit?.status === "done"} />} to={firstLink}>
          <Eyebrow>Month 1</Eyebrow>
          <span className="block text-[15.5px] font-semibold">{firstTitle}</span>
          <span className="block text-[13.5px] text-[#4A5565]">{kitProgressLine(firstKit)}</span>
        </Row>
        <Row icon={<Done done={month6Kit?.status === "done"} />}>
          <Eyebrow>Month 6</Eyebrow>
          <span className="block text-[15.5px] font-semibold">
            Follow-up {month6Name.toLowerCase()} test
          </span>
          <span className="block text-[13.5px] text-[#4A5565]">{month6Line(m, month6Kit)}</span>
        </Row>
        <Row icon={<Done done={false} />} to={href(`/plan?pet=${pet.id}`)}>
          <Eyebrow>All year</Eyebrow>
          <span className="block text-[15.5px] font-semibold">Action plan and reminders</span>
          <span className="block text-[13.5px] text-[#4A5565]">
            What each result means for {pet.name}, and a nudge when it&apos;s time to test
          </span>
        </Row>
      </List>

      <SectionTitle className="mt-9">Your month 6 test</SectionTitle>
      {m.month6Changeable ? (
        <>
          <p className="-mt-1 mb-3 text-[14.5px] leading-[21px] text-[#4A5565]">
            Pick the area to recheck. You can change it until it ships.
          </p>
          <Month6Picker petId={pet.id} value={m.month6Panel} />
        </>
      ) : (
        <Card>
          <p className="text-[15.5px] font-semibold">{month6Name} test</p>
          <p className="mt-1 text-[14px] leading-[20px] text-[#4A5565]">
            This year&apos;s month 6 kit is on its way, so the test can&apos;t be changed now.
          </p>
        </Card>
      )}

      <SectionTitle className="mt-7">Billing</SectionTitle>
      <p className="-mt-1 mb-3 text-[14.5px] leading-[21px] text-[#4A5565]">
        Payment, plan changes and cancelling are handled in your account on petwealth.com.
      </p>
      <List>
        <Row
          icon={<CreditCard className="size-5 text-[#0E4655]" />}
          to={accountUrl}
          external
          right={<Opens />}
        >
          <span className="block text-[15.5px] font-semibold">Manage billing</span>
          <span className="block text-[13.5px] text-[#4A5565]">
            Next charge {dollars(info.priceCents)} on {longDate(m.renewsAt)}
          </span>
        </Row>
        <Row
          icon={<Repeat className="size-5 text-[#0E4655]" />}
          to={accountUrl}
          external
          right={<Opens />}
        >
          <span className="block text-[15.5px] font-semibold">Switch to {other.name}</span>
          <span className="block text-[13.5px] text-[#4A5565]">
            {dollars(other.priceCents)} a year · {PLAN_SUMMARY[otherId]}
          </span>
        </Row>
        <Row
          icon={<XCircle className="size-5 text-[#4A5565]" />}
          to={accountUrl}
          external
          right={<Opens />}
        >
          <span className="block text-[15.5px] font-semibold">Cancel membership</span>
          <span className="block text-[13.5px] text-[#4A5565]">Stop the yearly renewal</span>
        </Row>
      </List>
    </Shell>
  );
}

function Header({ pet }: { pet: { id: string; name: string; photoUrl: string | null } }) {
  return (
    <div className="flex items-center gap-3">
      <Back to={`?pet=${pet.id}`} />
      <Avatar pet={pet} size={44} />
      <Eyebrow className="min-w-0 flex-1 truncate">{pet.name}&apos;s membership</Eyebrow>
    </div>
  );
}
