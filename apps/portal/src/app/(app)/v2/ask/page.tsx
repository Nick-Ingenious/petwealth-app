import { ArrowUp, Sparkles } from "lucide-react";
import { ASK_SUGGESTIONS, petById } from "@/components/v2/data";
import { Avatar, Display, MockNote, Shell } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Ask (v2 mockup)" };

export default async function V2Ask() {
  requireMockups();
  const pet = petById("kaia");

  return (
    <Shell tab="ask">
      <div className="flex items-center gap-3">
        <Avatar pet={pet} size={48} />
        <p className="text-[14.5px] text-[#4A5565]">Based on {pet.name}&apos;s oral results from Dec 9</p>
      </div>
      <Display className="mt-4 text-[44px] lg:text-[56px]">Ask about {pet.name}</Display>
      <p className="mt-2 text-[15px] leading-6 text-[#4A5565]">
        Questions about results, care or what to test next. Answered by the Petwealth care team. For anything urgent, call your vet.
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        {ASK_SUGGESTIONS.map((q) => (
          <span key={q} className="rounded-full bg-white px-4 py-2.5 text-[14px] font-medium ring-1 ring-[#19242B]/10">
            {q.replace("Mochi", pet.name)}
          </span>
        ))}
      </div>

      {/* Sample thread */}
      <div className="mt-8 space-y-4">
        <div className="ml-auto max-w-[85%] rounded-[22px] rounded-br-md bg-[#0E4655] px-4 py-3 text-[15px] leading-[22px] text-white">
          What should I ask her vet about these results?
        </div>
        <div className="max-w-[92%]">
          <p className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-bold uppercase tracking-[0.1em] text-[#4A5565]">
            <Sparkles className="size-3.5" /> Petwealth care team
          </p>
          <div className="space-y-2 rounded-[22px] rounded-tl-md bg-white px-4 py-3 text-[15px] leading-[22px] shadow-[0_8px_24px_rgba(25,36,43,0.06)]">
            <p>Good question to bring along. A few to start with:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Can you check the gumline for inflammation or pockets?</li>
              <li>Would a dental cleaning help now, or should we recheck first?</li>
              <li>What brushing routine and products do you recommend for {pet.name}?</li>
            </ul>
            <p>Bring the PDF of her results so your vet can see exactly what we found.</p>
          </div>
        </div>
      </div>

      <div className="mt-8">
        <div className="flex items-center gap-2 rounded-full bg-white p-2 pl-5 shadow-[0_10px_30px_rgba(25,36,43,0.12)] ring-1 ring-[#19242B]/10">
          <span className="flex-1 text-[15px] text-[#4A5565]">Ask anything about {pet.name}</span>
          <span className="flex size-11 items-center justify-center rounded-full bg-[#0E4655] text-white">
            <ArrowUp className="size-5" />
          </span>
        </div>
      </div>

      <MockNote>Mockup: Ask isn&apos;t wired. Who answers (care team, vet partner or an assistant) and the reply time are open decisions.</MockNote>
    </Shell>
  );
}
