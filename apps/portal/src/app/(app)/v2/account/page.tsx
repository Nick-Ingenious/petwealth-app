import Link from "next/link";
import type { ReactNode } from "react";
import { Bell, ChevronRight, CircleHelp, Gift, Pencil, Plus, ScanLine, ShoppingBag, Sparkles, UserRound, type LucideIcon } from "lucide-react";
import { getAppV2Account } from "@petwealth/api";
import { MEMBERSHIP_PLAN_INFO, REFERRAL_HEADLINE, dollars } from "@petwealth/domain";
import { SignOutRow } from "@/components/v2/sign-out-row";
import { Avatar, Display, Eyebrow, SectionTitle, Shell, href, shopHref } from "@/components/v2/ui";
import { requireAppV2 } from "@/lib/app-v2";
import { CLERK_ENABLED } from "@/lib/env";
import { SUPPORT_EMAIL } from "@/lib/support";

export const metadata = { title: "Account" };

const ROW = "flex min-h-[64px] w-full items-center gap-3 px-4 py-3 hover:bg-[#19242B]/[0.03]";
const DOT = "flex size-9 shrink-0 items-center justify-center rounded-full bg-[#0E4655]/[0.08] text-[#0E4655]";

/** A white card of rows, split by hairlines. */
function List({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-[#19242B]/[0.07] overflow-hidden rounded-[24px] bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)]">{children}</div>;
}

function Row({ to, Icon, title, sub, external }: { to: string; Icon: LucideIcon; title: string; sub?: string; external?: boolean }) {
  const body = (
    <>
      <span className={DOT}>
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] font-semibold">{title}</span>
        {sub ? <span className="block text-[13.5px] leading-[19px] text-[#4A5565]">{sub}</span> : null}
      </span>
      <ChevronRight className="size-5 shrink-0 text-[#4A5565]" aria-hidden />
    </>
  );
  return external ? (
    <a href={to} className={ROW}>
      {body}
    </a>
  ) : (
    <Link href={to as never} className={ROW}>
      {body}
    </Link>
  );
}

/**
 * v2 Account: who is signed in, their pets (member badge), membership, kits and shop, and the
 * settings (notifications, My information, help, sign out, delete account). Pets open the live
 * pet pages until the v2 pet forms exist. Orders and referrals have no back end yet, so
 * they're left out.
 */
export default async function V2Account() {
  const ctx = await requireAppV2("/v2/account");
  const { owner, pets } = await getAppV2Account(ctx);
  const name = [owner.firstName, owner.lastName].filter(Boolean).join(" ");

  return (
    <Shell tab="account">
      <Eyebrow>Account</Eyebrow>
      <Display className="mt-1 break-words text-[44px] lg:text-[56px]">{owner.firstName || "Your account"}</Display>
      {name && owner.firstName !== name ? <p className="mt-2 text-[15px] text-[#4A5565]">{name}</p> : null}
      <p className={`${name && owner.firstName !== name ? "" : "mt-2 "}text-[15px] text-[#4A5565] [overflow-wrap:anywhere]`}>{owner.email}</p>

      <SectionTitle className="mt-8">Your pets</SectionTitle>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {pets.map((p) => (
          <Link key={p.id} href={`/pets/${p.id}` as never} className="flex min-w-0 items-center gap-4 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
            <Avatar pet={p} size={56} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-[17px] font-bold">{p.name}</span>
                {p.membership ? <span className="shrink-0 whitespace-nowrap rounded-full bg-[#CAB3FF] px-2 py-0.5 text-[11.5px] font-bold text-[#19242B]">Member</span> : null}
              </span>
              {p.details ? <span className="line-clamp-2 block text-[13.5px] leading-[19px] text-[#4A5565]">{p.details}</span> : null}
            </span>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#19242B]/[0.05] text-[#0E4655]" aria-hidden>
              <Pencil className="size-4" />
            </span>
            <span className="sr-only">Edit {p.name}</span>
          </Link>
        ))}
        <Link
          href={"/pets/new" as never}
          className="flex min-h-[72px] items-center gap-4 rounded-[24px] border border-dashed border-[#19242B]/20 p-4 text-[15.5px] font-semibold text-[#0E4655]"
        >
          <span className={DOT}>
            <Plus className="size-[18px]" />
          </span>
          Add a pet
        </Link>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-6">
        <section className="min-w-0">
          <SectionTitle>Account</SectionTitle>
          <List>
            {pets.map((p) =>
              p.membership ? (
                <Row
                  key={p.id}
                  to={`/v2/membership/manage?pet=${p.id}`}
                  Icon={Sparkles}
                  title="Manage membership"
                  sub={`${p.name} · ${MEMBERSHIP_PLAN_INFO[p.membership.plan].name} · ${dollars(MEMBERSHIP_PLAN_INFO[p.membership.plan].priceCents)}/year`}
                />
              ) : (
                <Row key={p.id} to={`/v2/membership?pet=${p.id}`} Icon={Sparkles} title={`Add ${p.name} to a membership`} sub="Test twice a year and save" />
              ),
            )}
            <Row to="/register" Icon={ScanLine} title="Register a kit" sub="Scan the tube to link it to your pet" />
            <Row to={shopHref() as string} Icon={ShoppingBag} title="Shop tests" sub="Fecal, oral, respiratory or all three" />
            <Row to="/v2/refer" Icon={Gift} title="Refer a friend" sub={REFERRAL_HEADLINE} />
          </List>
        </section>

        <section className="min-w-0">
          <SectionTitle>Settings</SectionTitle>
          <List>
            <Row to="/v2/notifications" Icon={Bell} title="Notifications" sub="Log check-ins, kit reminders, results" />
            <Row to="/my-information" Icon={UserRound} title="My information" sub="Name, email, phone and address" />
            <Row to={`mailto:${SUPPORT_EMAIL}`} external Icon={CircleHelp} title="Help" sub={SUPPORT_EMAIL} />
            <SignOutRow clerk={CLERK_ENABLED} className={`${ROW} text-[#BE123C]`} iconClassName="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#BE123C]/[0.08] text-[#BE123C]" />
          </List>
          <Link href={"/delete-account" as never} className="mt-4 inline-block px-1 text-[14px] font-medium text-[#BE123C]">
            Delete account
          </Link>
        </section>
      </div>
    </Shell>
  );
}
