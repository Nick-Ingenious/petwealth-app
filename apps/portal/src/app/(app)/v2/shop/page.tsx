import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PETS, PRODUCTS, petById, planById } from "@/components/v2/data";
import { productImage, productStat, productTitle } from "@/components/v2/shop";
import { Avatar, Display, Shell, TestPrice, href, money } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Shop tests (v2 mockup)" };

export default async function V2Shop({
  searchParams,
}: {
  searchParams: Promise<{ pet?: string }>;
}) {
  requireMockups();
  const pet = petById((await searchParams).pet);
  const essentials = planById("essentials");

  return (
    <Shell tab="home">
      <Display className="text-[44px] lg:text-[56px]">Shop tests</Display>
      <p className="mt-2 text-[15.5px] leading-6 text-[#4A5565]">
        {pet.member
          ? `${pet.name}'s membership takes 20% off every one-off test.`
          : "Buy any test on its own, whenever you want answers. No membership needed."}
      </p>

      <div className="mt-5 flex items-center gap-2">
        <span className="text-[14px] text-[#4A5565]">For</span>
        {PETS.map((p) => (
          <Link
            key={p.id}
            href={href(`/shop?pet=${p.id}`)}
            className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-4 text-[14.5px] font-semibold ${p.id === pet.id ? "bg-[#19242B] text-white" : "bg-white ring-1 ring-[#19242B]/10"}`}
          >
            <Avatar pet={p} size={30} />
            {p.name}
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {PRODUCTS.map((p) => (
          <Link
            key={p.id}
            href={href(`/shop/${p.id}?pet=${pet.id}`)}
            className={`flex flex-col rounded-[28px] bg-white p-4 shadow-[0_8px_24px_rgba(25,36,43,0.06)] ${p.id === "complete" ? "sm:col-span-2 sm:flex-row sm:items-center sm:gap-6" : ""}`}
          >
            <div
              className={`relative aspect-[16/10] overflow-hidden rounded-[20px] bg-[#F3ECE3] ${p.id === "complete" ? "sm:w-1/2" : ""}`}
            >
              <Image
                src={productImage(p, pet.species)}
                alt=""
                fill
                sizes="(min-width: 640px) 400px, 100vw"
                className="object-contain p-3"
              />
              {p.tag ? (
                <span className="absolute left-3 top-3 rounded-full bg-[#CAB3FF] px-3 py-1 text-[12px] font-bold">
                  {p.tag}
                </span>
              ) : null}
            </div>
            <div className="flex min-w-0 flex-1 flex-col px-1 pb-1 pt-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className="text-[19px] font-bold">{productTitle(p)}</p>
                <p className="whitespace-nowrap text-[18px] font-bold">
                  <TestPrice product={p} pet={pet} save={false} />
                </p>
              </div>
              <p className="mt-1 text-[14.5px] leading-[21px] text-[#4A5565]">{p.blurb}</p>
              <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                <span className="whitespace-nowrap text-[13.5px] font-semibold text-[#0E4655]">
                  {productStat(p, pet.species)}
                </span>
                {pet.member ? (
                  <span className="whitespace-nowrap rounded-full bg-[#CAB3FF] px-2.5 py-1 text-[12.5px] font-bold">
                    Member price
                  </span>
                ) : p.save ? (
                  <span className="whitespace-nowrap rounded-full bg-[#2FA866]/12 px-2.5 py-1 text-[12.5px] font-bold text-[#1E7A48]">
                    Save {money(p.save)}
                  </span>
                ) : null}
              </div>
            </div>
          </Link>
        ))}
      </div>

      {pet.member ? null : (
        <Link
          href={href(`/membership?pet=${pet.id}&plan=essentials`)}
          className="mt-6 flex items-center gap-4 rounded-[28px] bg-gradient-to-br from-[#19242B] to-[#143E4A] p-5 text-white"
        >
          <span className="flex-1">
            <span className="block text-[12.5px] font-bold uppercase tracking-[0.12em] text-white/70">
              Testing twice a year?
            </span>
            <span className="mt-1 block text-[18px] font-bold">
              Essentials membership: {money(essentials.price)} a year
            </span>
            <span className="block text-[14.5px] text-white/80">
              Two single tests, an action plan and reminders. Save {money(essentials.save)}, and 20%
              off any extra test.
            </span>
          </span>
          <ArrowRight className="size-5" />
        </Link>
      )}
    </Shell>
  );
}
