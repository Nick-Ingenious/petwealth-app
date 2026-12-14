import { notFound } from "next/navigation";
import { LOG_KINDS, petById } from "@/components/v2/data";
import { QuickLog } from "@/components/v2/quick-log";
import { Back, Display, Eyebrow, MockNote, Shell } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Log (v2 mockup)" };

/** Log bleeding gums, vomiting, a lost tooth and the rest (?pet=, default Mochi). Poop has its own page; brushing logs from Home. */
export default async function V2LogKind({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ pet?: string }> }) {
  requireMockups();
  const { kind: id } = await params;
  const sp = await searchParams;
  const pet = petById(sp.pet);
  const kind = LOG_KINDS.find((k) => k.id === id);
  if (!kind || kind.id === "brush" || kind.id === "poop") notFound();

  return (
    <Shell tab="home" pet={pet.id}>
      <Back to={pet.id === "kaia" ? "/" : `/?pet=${pet.id}`} />
      <Eyebrow className="mt-6">{pet.name}&apos;s health log</Eyebrow>
      <Display className="mt-1 text-balance text-[40px] lg:text-[52px]">{kind.title}</Display>
      <p className="mt-2 text-[15.5px] leading-6 text-[#4A5565]">
        A quick note now makes it easier to spot a pattern, and to tell {pet.pron} vet what happened.
      </p>
      <QuickLog pet={pet} kind={kind} />
      <MockNote>Mockup: nothing is saved and the photo isn&apos;t uploaded.</MockNote>
    </Shell>
  );
}
