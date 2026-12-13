import { logsFor, petById } from "@/components/v2/data";
import { LogChips } from "@/components/v2/log-card";
import { Back, Display, Eyebrow, HealthLogList, MockNote, Shell } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Health log (v2 mockup)" };

/** Everything logged for a pet (?pet=, default Mochi), newest first. Opened from Log on Home. */
export default async function V2HealthLog({ searchParams }: { searchParams: Promise<{ pet?: string }> }) {
  requireMockups();
  const sp = await searchParams;
  const pet = petById(sp.pet);
  const entries = logsFor(pet.id);

  return (
    <Shell tab="home" pet={pet.id}>
      <Back to={pet.id === "kaia" ? "/" : `/?pet=${pet.id}`} />
      <Eyebrow className="mt-6">{pet.name}</Eyebrow>
      <Display className="mt-1 text-[40px] lg:text-[52px]">Health log</Display>
      <p className="mt-2 text-[15.5px] leading-6 text-[#4A5565]">
        Everything you&apos;ve logged for {pet.name}, newest first. Entries also show on the test results they relate to, and go to {pet.pron} vet with
        those results.
      </p>

      <section className="mt-6 rounded-[28px] bg-white p-5 shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
        <h2 className="text-[17px] font-bold">Log something new</h2>
        <div className="mt-3">
          <LogChips pet={pet} brush={false} />
        </div>
      </section>

      {entries.length ? (
        <HealthLogList entries={entries} className="mt-6" />
      ) : (
        <p className="mt-6 rounded-[24px] border border-dashed border-[#19242B]/20 p-5 text-[14.5px] text-[#4A5565]">
          Nothing logged yet. When something seems off, log it here so you and {pet.pron} vet can spot patterns.
        </p>
      )}
      <MockNote>Mockup: these are sample entries. Logs saved from the forms aren&apos;t stored. Brushing counts toward the streak on Plan.</MockNote>
    </Shell>
  );
}
