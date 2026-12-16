import { notFound } from "next/navigation";
import { AppError, getPetLogHistory } from "@petwealth/api";
import { LogHistory } from "@/components/v2/plan";
import { Back, Display, Eyebrow, Shell } from "@/components/v2/ui";
import { requireAppV2 } from "@/lib/app-v2";

export const metadata = { title: "Log" };

/** The pet's whole log, behind "See all" on the log card, so the card on Plan and Home stays short. */
export default async function V2PlanLog({ searchParams }: { searchParams: Promise<{ pet?: string }> }) {
  const ctx = await requireAppV2("/v2/plan");
  const { pet } = await searchParams;
  const log = await getPetLogHistory(ctx, pet).catch((e: unknown) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });

  return (
    <Shell tab="plan" dark pet={log.petId}>
      <Back to={`/plan?pet=${log.petId}`} light label="Back to plan" />
      <Eyebrow light className="mt-6">
        {log.count === 1 ? "1 entry" : `${log.count} entries`}
      </Eyebrow>
      <Display className="mt-2 break-words text-[clamp(34px,10.5vw,44px)] lg:text-[56px]">{log.petName}&apos;s log</Display>
      <LogHistory log={log} />
    </Shell>
  );
}
