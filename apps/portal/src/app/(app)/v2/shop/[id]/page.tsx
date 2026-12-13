import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Mail, Microscope, Package } from "lucide-react";
import { PRICE, petById, planById, productById, testPrice } from "@/components/v2/data";
import { productImage, productStat, productTitle } from "@/components/v2/shop";
import {
  Back,
  Card,
  Display,
  MockNote,
  SectionTitle,
  Shell,
  TestPrice,
  href,
  money,
} from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Test (v2 mockup)" };

export default async function V2Product({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pet?: string; buy?: string; added?: string }>;
}) {
  requireMockups();
  const p = productById((await params).id);
  if (!p) notFound();
  const sp = await searchParams;
  const pet = petById(sp.pet);
  const plan = planById(p.id === "complete" ? "complete" : "essentials");
  // A member pet already has a membership: just the 20% off one-off, no membership option.
  const member = !pet.member && sp.buy === "member";
  const t = testPrice(p, pet);
  const oneOffYear = p.id === "complete" ? PRICE.complete + PRICE.oral : p.price * 2;
  const save = oneOffYear - plan.price;
  const base = `/shop/${p.id}?pet=${pet.id}`;

  return (
    <Shell tab="home">
      <Back to={`/shop?pet=${pet.id}`} />
      <div className="mt-5 lg:grid lg:grid-cols-2 lg:gap-10">
        <div className="relative aspect-[4/3] overflow-hidden rounded-[28px] bg-white">
          <Image
            src={productImage(p, pet.species)}
            alt={productTitle(p)}
            fill
            priority
            sizes="(min-width: 1024px) 420px, 100vw"
            className="object-contain p-6"
          />
        </div>
        <div>
          <p className="mt-6 text-[13.5px] font-semibold text-[#0E4655] lg:mt-0">
            {productStat(p, pet.species)} · for {pet.species === "dog" ? "dogs" : "cats"}
          </p>
          <Display className="mt-1 text-[40px] lg:text-[48px]">{productTitle(p)}</Display>
          <p className="mt-2 text-[15.5px] leading-6 text-[#4A5565]">{p.blurb}</p>

          {/* One-off vs membership */}
          <div className="mt-6 space-y-3">
            <Link
              href={href(base)}
              className={`flex items-start gap-3 rounded-[24px] bg-white p-4 ${!member ? "ring-2 ring-[#0E4655]" : "ring-1 ring-[#19242B]/10"}`}
            >
              <Radio on={!member} />
              <span className="flex-1">
                <span className="flex items-baseline justify-between">
                  <span className="text-[16.5px] font-bold">One-time purchase</span>
                  <span className="text-[17px] font-bold">
                    <TestPrice product={p} pet={pet} save={false} />
                  </span>
                </span>
                <span className="block text-[14px] text-[#4A5565]">
                  {pet.member
                    ? `Member price for ${pet.name}: 20% off with ${pet.pron} membership.`
                    : `Just this test, for ${pet.name}.${p.save ? ` Save ${money(p.save)} on all 3.` : ""}`}
                </span>
              </span>
            </Link>
            {pet.member ? null : (
              <Link
                href={href(`${base}&buy=member`)}
                className={`flex items-start gap-3 rounded-[24px] bg-white p-4 ${member ? "ring-2 ring-[#0E4655]" : "ring-1 ring-[#19242B]/10"}`}
              >
                <Radio on={member} />
                <span className="flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-[16.5px] font-bold">{plan.name} membership</span>
                    <span className="whitespace-nowrap text-[17px] font-bold">
                      {money(plan.price)}/yr
                    </span>
                  </span>
                  <span className="block text-[14px] leading-[21px] text-[#4A5565]">
                    {p.id === "complete"
                      ? "This kit now, a follow-up test at month 6, and an action plan."
                      : "This test now and again in 6 months, plus an action plan and reminders."}
                  </span>
                  <span className="mt-2 inline-block rounded-full bg-[#CAB3FF] px-2.5 py-1 text-[12.5px] font-bold">
                    Save {money(save)}
                  </span>
                </span>
              </Link>
            )}
          </div>

          <Link
            href={href(member ? `/membership?pet=${pet.id}&plan=${plan.id}` : `${base}&added=1`)}
            className="mt-5 flex min-h-[60px] items-center justify-center rounded-full bg-[#0E4655] text-[17px] font-semibold text-white"
          >
            {member
              ? `Join ${plan.name} · ${money(plan.price)}/year`
              : `Buy once · ${money(t.price)}`}
          </Link>
          <p className="mt-2 text-center text-[13px] text-[#4A5565]">
            Ships back free with the prepaid return label
          </p>
          {sp.added ? (
            <p className="mt-3 rounded-2xl bg-[#CAB3FF]/25 px-4 py-3 text-center text-[13.5px] text-[#4A3A7A]">
              Here the order goes to checkout (not wired in the mockup).
            </p>
          ) : null}
        </div>
      </div>

      <SectionTitle className="mt-10">How it works</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          {
            Icon: Package,
            title: "Collect at home",
            body: "A quick sample, with step-by-step help in the app.",
          },
          {
            Icon: Mail,
            title: "Send it back",
            body: "Ships back free with FedEx. Use the prepaid return label at any FedEx drop-off.",
          },
          {
            Icon: Microscope,
            title: "Results in 24 to 48 hours*",
            body: "PCR testing in our lab, with a plan for what to do next.",
          },
        ].map(({ Icon, title, body }) => (
          <Card key={title}>
            <Icon className="size-6 text-[#0E4655]" />
            <p className="mt-3 text-[16px] font-bold">{title}</p>
            <p className="mt-1 text-[14px] leading-[21px] text-[#4A5565]">{body}</p>
          </Card>
        ))}
      </div>
      <p className="mt-3 text-[12.5px] text-[#4A5565]">*Once your sample reaches our lab.</p>

      <SectionTitle className="mt-8">Every test includes</SectionTitle>
      <ul className="space-y-2.5">
        {[
          "PCR, the same method veterinary reference labs use",
          "Results and a plan in the Petwealth app",
          "A report to share with your vet",
        ].map((t) => (
          <li key={t} className="flex items-center gap-3 text-[15px]">
            <span className="flex size-6 items-center justify-center rounded-full bg-[#2FA866]/15 text-[#1E7A48]">
              <Check className="size-3.5" strokeWidth={3} />
            </span>
            {t}
          </li>
        ))}
      </ul>

      <MockNote>
        Mockup: Buy once and Join go to a checkout handoff that isn&apos;t wired. One-off prices are
        the regular prices on petwealth.com (Nov 2026); a member pet pays 20% less.
      </MockNote>
    </Shell>
  );
}

function Radio({ on }: { on: boolean }) {
  return (
    <span
      className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-[#0E4655]" : "border-[#19242B]/25"}`}
    >
      {on ? <span className="size-3 rounded-full bg-[#0E4655]" /> : null}
    </span>
  );
}
