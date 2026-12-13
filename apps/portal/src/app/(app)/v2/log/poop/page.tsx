import { petById, productById } from "@/components/v2/data";
import { PoopLog } from "@/components/v2/poop-log";
import { Back, Display, Eyebrow, MockNote, Shell } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Log an irregular poop (v2 mockup)" };

/** Log an irregular poop for a pet (?pet=, default Kaia). Opened from the Plan tab. */
export default async function V2LogPoop({ searchParams }: { searchParams: Promise<{ pet?: string }> }) {
  requireMockups();
  const sp = await searchParams;
  const pet = petById(sp.pet);

  return (
    <Shell tab="plan" pet={pet.id}>
      <Back to={pet.id === "kaia" ? "/plan" : `/plan?pet=${pet.id}`} />
      <Eyebrow className="mt-6">{pet.name}&apos;s health log</Eyebrow>
      <Display className="mt-1 text-balance text-[40px] lg:text-[52px]">Log an irregular poop</Display>
      <p className="mt-2 text-[15.5px] leading-6 text-[#4A5565]">
        A quick note now makes it easier to spot a pattern, and to tell {pet.pron} vet what happened.
      </p>
      <PoopLog pet={{ id: pet.id, name: pet.name, pron: pet.pron, fecalCount: productById("fecal")!.counts[pet.species] }} />
      <MockNote>Mockup: nothing is saved. Picking blood, worms or straining shows the vet prompt after you save.</MockNote>
    </Shell>
  );
}
