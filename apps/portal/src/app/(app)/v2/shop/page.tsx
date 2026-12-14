import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getAppV2Home, myMemberships, shopOffer, storeOptionsFromEnv, type ShopItem } from "@petwealth/api";
import { COMPLETE_KIT_SAVE_CENTS, MEMBERSHIP_PLAN_INFO, dollars, type Species } from "@petwealth/domain";
import { productBlurb, productImage, productName, productStat } from "@/components/v2/shop-copy";
import { Avatar, Back, CartButton, Display, Eyebrow, Shell, href } from "@/components/v2/ui";
import { requireAppV2 } from "@/lib/app-v2";

export const metadata = { title: "Shop tests" };

export default async function V2Shop({ searchParams }: { searchParams: Promise<{ pet?: string; species?: string }> }) {
  const ctx = await requireAppV2("/v2/shop");
  const [home, mine, sp] = await Promise.all([getAppV2Home(ctx), myMemberships(ctx), searchParams]);
  const pet = home.pets.find((p) => p.id === sp.pet) ?? (sp.species ? undefined : home.pets[0]);
  const species: Species = pet?.species ?? (sp.species === "cat" ? "cat" : "dog");

  const items: ShopItem[] = await shopOffer(species, storeOptionsFromEnv()).catch((e: unknown) => {
    console.error("shop offer failed", e instanceof Error ? e.message : e);
    return [];
  });
  const member = pet ? mine.some((m) => m.petId === pet.id && m.state === "active") : false;
  const chip = (on: boolean) =>
    `inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-4 text-[15px] font-semibold ${on ? "bg-[#0E4655] text-white" : "bg-white text-[#19242B] shadow-[0_8px_24px_rgba(25,36,43,0.06)]"}`;

  return (
    <Shell tab="home" pet={pet?.id}>
      <div className="flex items-center gap-3">
        <Back to={pet ? `?pet=${pet.id}` : ""} />
        <Eyebrow className="flex-1">Shop tests</Eyebrow>
      </div>
      <Display className="mt-6 text-[40px] lg:text-[56px]">Test something new</Display>
      <p className="mt-3 text-[15.5px] leading-[23px] text-[#4A5565]">One kit at a time, no membership needed. Free shipping, with a prepaid return label.</p>

      {/* Who it's for: picks the dog or cat kit. */}
      <div className="-mx-5 mt-6 flex gap-2 overflow-x-auto px-5 pb-1 lg:mx-0 lg:px-0">
        {home.pets.length > 0
          ? home.pets.map((p) => (
              <Link key={p.id} href={href(`/shop?pet=${p.id}`)} aria-current={p.id === pet?.id ? "page" : undefined} className={chip(p.id === pet?.id)}>
                <Avatar pet={p} size={36} />
                {p.name}
              </Link>
            ))
          : (["dog", "cat"] as const).map((s) => (
              <Link key={s} href={href(`/shop?species=${s}`)} aria-current={s === species ? "page" : undefined} className={`${chip(s === species)} px-5`}>
                {s === "dog" ? "Dog" : "Cat"}
              </Link>
            ))}
      </div>

      {items.length === 0 ? (
        <p className="mt-6 rounded-[24px] bg-white p-5 text-[15px] text-[#4A5565]">The shop isn&apos;t available right now. Please try again soon.</p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {items.map((it) => (
            <article key={it.testType} className="flex flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
              <div className="relative aspect-[4/3] bg-[#EFE7DC]">
                <Image src={productImage(species, it.testType)} alt="" fill sizes="(min-width: 640px) 420px, 100vw" className="object-contain p-4" />
                {it.testType === "complete" ? (
                  <span className="absolute left-4 top-4 rounded-full bg-[#CAB3FF] px-3 py-1 text-[13px] font-bold text-[#19242B]">Save {dollars(COMPLETE_KIT_SAVE_CENTS)}</span>
                ) : null}
              </div>
              <div className="flex flex-1 flex-col p-5">
                <Eyebrow>{productStat(species, it.testType)}</Eyebrow>
                <h2 className="mt-1 text-[19px] font-bold tracking-[-0.01em]">{productName(species, it.testType)}</h2>
                <p className="mt-1 flex-1 text-[14px] leading-[20px] text-[#4A5565]">{productBlurb(species, it.testType)}</p>
                <CartButton form={it.form} className="mt-4">
                  Buy for {dollars(it.priceCents)}
                </CartButton>
              </div>
            </article>
          ))}
        </div>
      )}
      <p className="mt-3 text-center text-[12.5px] text-[#4A5565]">You&apos;ll check out securely on petwealth.com.</p>

      {pet && !member ? (
        <Link
          href={href(`/membership?pet=${pet.id}`)}
          className="mt-8 flex items-center gap-4 rounded-[28px] bg-[radial-gradient(120%_90%_at_85%_10%,#2C6A78_0%,#0E4655_45%,#19242B_100%)] p-6 text-white"
        >
          <span className="flex-1">
            <Eyebrow light>Membership</Eyebrow>
            <span className="mt-1 block text-[20px] font-bold leading-tight">Test {pet.name} twice a year and save</span>
            <span className="mt-1 block text-[14px] leading-[20px] text-white/80">
              Complete saves {dollars(MEMBERSHIP_PLAN_INFO.complete.saveCents)}. Essentials saves {dollars(MEMBERSHIP_PLAN_INFO.essentials.saveCents)}.
            </span>
          </span>
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-[#0E4655]">
            <ArrowRight className="size-5" />
          </span>
        </Link>
      ) : null}
    </Shell>
  );
}
