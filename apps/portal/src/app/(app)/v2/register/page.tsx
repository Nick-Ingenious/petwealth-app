import Image from "next/image";
import Link from "next/link";
import { Check, CircleAlert, Lightbulb, Plus, ScanLine } from "lucide-react";
import { MAX_KITS_PER_MAILER, PANEL_NAME, PETS, SAMPLE_KITS, kitByCode, kitStat } from "@/components/v2/data";
import { Avatar, Back, Button, Card, Display, Eyebrow, MockNote, Shell, href } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Register a kit (v2 mockup)" };

const SPECIES_NOUN = { dog: "Dog", cat: "Cat" } as const;

/**
 * Kit registration, v2 style. Same steps as the live /register: scan or type the kit ID, we
 * recognize the kit, pick which pet it's for, register. ?kit= is the scanned or typed ID (the
 * tube's QR deep-links the same way), ?pet= the chosen pet.
 */
export default async function V2Register({ searchParams }: { searchParams: Promise<{ kit?: string; pet?: string }> }) {
  requireMockups();
  const sp = await searchParams;
  const typed = sp.kit?.trim().toUpperCase() ?? "";
  const kit = kitByCode(typed);
  const choices = kit ? PETS.filter((p) => p.species === kit.species) : [];
  // Like the live form: a single matching pet is picked for you.
  const pet = choices.find((p) => p.id === sp.pet) ?? (choices.length === 1 ? choices[0] : undefined);
  const sample = SAMPLE_KITS[0]!;

  return (
    <Shell>
      <Back />
      <Eyebrow className="mt-6">Register a kit</Eyebrow>
      <Display className="mt-1 text-balance text-[44px] lg:text-[56px]">Link your kit to your pet</Display>
      <p className="mt-2 text-[15.5px] leading-6 text-[#4A5565]">So the results land in the right profile. It takes a minute, and there&apos;s no tracking number to find.</p>

      {!kit ? (
        <>
          <Card dark className="mt-6 bg-gradient-to-br from-[#19242B] to-[#143E4A] text-white">
            <span className="flex size-12 items-center justify-center rounded-full bg-[#CAB3FF] text-[#19242B]">
              <ScanLine className="size-6" />
            </span>
            <p className="mt-4 text-[22px] font-bold leading-tight">Scan the QR code on the tube</p>
            <p className="mt-1.5 text-[14.5px] leading-[22px] text-white/80">Point your camera at the label. We&apos;ll fill in the kit ID for you.</p>
            <Link
              href={href(`/register?kit=${sample.code}`)}
              className="mt-5 flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-white text-[16px] font-semibold text-[#0E4655]"
            >
              <ScanLine className="size-5" /> Open camera
            </Link>
          </Card>

          <p className="mt-6 text-center text-[14px] font-semibold text-[#4A5565]">or type the kit ID</p>
          <form action="/v2/register" className="mt-3">
            <label className="block">
              <span className="sr-only">Kit ID</span>
              <input
                name="kit"
                defaultValue={typed}
                placeholder={sample.code}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={Boolean(typed)}
                className={`h-16 w-full rounded-[20px] border bg-white px-5 font-mono text-[20px] tracking-wide outline-none focus:ring-4 focus:ring-[#CAB3FF]/50 ${typed ? "border-[#D64545]" : "border-[#19242B]/10"}`}
              />
            </label>
            {typed ? (
              <p role="alert" className="mt-2 flex items-start gap-2 text-[14px] leading-5 text-[#B42318]">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                We can&apos;t find kit {typed}. Check the ID printed under the QR code on the tube.
              </p>
            ) : (
              <p className="mt-2 text-[13.5px] text-[#4A5565]">It&apos;s printed under the QR code on the tube label.</p>
            )}
            <button type="submit" className="mt-4 flex min-h-[56px] w-full items-center justify-center rounded-full bg-[#0E4655] text-[16px] font-semibold text-white">
              Find my kit
            </button>
          </form>
        </>
      ) : (
        <>
          <Card className="mt-6">
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[17px] tracking-wide">{kit.code}</p>
              <span className="flex items-center gap-1.5 rounded-full bg-[#2FA866]/12 px-2.5 py-1 text-[12.5px] font-bold text-[#1C7A47]">
                <Check className="size-3.5" /> Kit found
              </span>
            </div>
            <div className="mt-4 flex items-center gap-4">
              <div className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-[#F3ECE3]">
                <Image src={`/kits/${kit.species}-${kit.panel}.webp`} alt="" fill sizes="96px" className="object-contain p-2" />
              </div>
              <div>
                <p className="text-[18px] font-bold leading-tight">
                  {SPECIES_NOUN[kit.species]} {PANEL_NAME[kit.panel]} Health Kit
                </p>
                <p className="mt-1 text-[14px] text-[#4A5565]">{kitStat(kit)}</p>
              </div>
            </div>
            <Link href={href("/register")} className="mt-4 inline-block text-[14px] font-semibold text-[#0E4655]">
              Not this kit? Enter a different ID
            </Link>
          </Card>

          <h2 className="mt-8 text-[19px] font-bold tracking-[-0.01em]">Who is this kit for?</h2>
          <div className="mt-3 space-y-2.5">
            {choices.map((p) => {
              const on = pet?.id === p.id;
              return (
                <Link
                  key={p.id}
                  href={href(`/register?kit=${kit.code}&pet=${p.id}`)}
                  scroll={false}
                  className={`flex items-center gap-4 rounded-[24px] bg-white p-4 ${on ? "ring-2 ring-[#0E4655]" : "ring-1 ring-[#19242B]/[0.08]"}`}
                >
                  <Avatar pet={p} size={52} />
                  <span className="flex-1">
                    <span className="block text-[17px] font-bold">{p.name}</span>
                    <span className="block text-[13.5px] text-[#4A5565]">
                      {p.breed} · {p.age} · {p.weight}
                    </span>
                  </span>
                  <span className={`flex size-6 items-center justify-center rounded-full ${on ? "bg-[#0E4655] text-white" : "ring-1 ring-[#19242B]/20"}`}>
                    {on ? <Check className="size-4" /> : null}
                  </span>
                </Link>
              );
            })}
            <Link
              href={href(`/pets/new?kit=${kit.code}`)}
              className="flex min-h-[56px] items-center justify-center gap-2 rounded-[24px] border border-dashed border-[#19242B]/20 text-[15px] font-semibold text-[#0E4655]"
            >
              <Plus className="size-4" /> Add a {kit.species}
            </Link>
          </div>

          <div className="mt-6 flex min-h-[56px] items-center justify-center gap-2 rounded-full bg-white text-[15.5px] font-semibold ring-1 ring-[#19242B]/10">
            <Plus className="size-4" /> Register another kit
          </div>
          <div className="mt-3 flex gap-3 rounded-[20px] bg-[#FDF6E3] p-4 text-[14px] leading-[21px] text-[#5C4A1F]">
            <Lightbulb className="mt-0.5 size-5 shrink-0 text-[#B7791F]" />
            <p>Kits you register together ship back in one mailer with one FedEx code. Up to {MAX_KITS_PER_MAILER} tubes.</p>
          </div>

          <div className="sticky bottom-4 mt-8">
            {pet ? (
              <Button to={`/register/done?kit=${kit.code}&pet=${pet.id}`} arrow className="shadow-[0_10px_30px_rgba(25,36,43,0.18)]">
                Register kit for {pet.name}
              </Button>
            ) : (
              <span className="flex min-h-[56px] items-center justify-center rounded-full bg-[#0E4655]/30 text-[16px] font-semibold text-white">Choose a pet to continue</span>
            )}
          </div>
          <p className="mt-3 text-center text-[13.5px] text-[#4A5565]">Your FedEx code comes when it&apos;s time to ship, here and by email.</p>
        </>
      )}

      <MockNote>
        Mockup: Open camera fills in sample kit {sample.code} (dog fecal). {SAMPLE_KITS[1]!.code} is a cat oral kit for Miso; any other ID shows the can&apos;t-find
        state. A second kit and the shipping address step (when none is on file) work as in the live app and aren&apos;t mocked here.
      </MockNote>
    </Shell>
  );
}
