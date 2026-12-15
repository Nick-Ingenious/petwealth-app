/**
 * Puts back pathogens that lab uploads dropped because the lab marked the
 * well "Omit". The lab confirmed (2026-12-15) that only the Cq column decides
 * a result, so each saved upload file is read again with the current parser
 * and any target missing from a saved result is added from its Cq.
 *
 *   pnpm --filter @petwealth/db lab:omit-repair            # dry run: lists what would change
 *   pnpm --filter @petwealth/db lab:omit-repair --apply    # writes it
 *
 * Per result it only ever adds missing targets; a target already saved is
 * never changed (a different call is reported, not written). It also drops
 * the old "Omitted by the lab" review note, updates the health status if an
 * added target is detected, and records a `lab_result.corrected` event on
 * the kit. Released and pending results are both fixed; discarded ones are
 * left alone. Safe to run again: a second run finds nothing to add.
 *
 * Prints kit codes only, no customer data.
 */
import { and, eq, isNotNull, ne } from "drizzle-orm";
import { normalizeKitCode, parseLabRun, type SampleGroup, type TargetResult } from "@petwealth/domain";
import { getDb } from "./client";
import * as s from "./schema";

const apply = process.argv.includes("--apply");
const db = getDb();
const OMIT_NOTE = /^Omitted by the lab:/;

interface Change {
  kit: string;
  status: string;
  batch: number;
  added: TargetResult[];
  newlyDetected: string[];
  callDiffers: string[];
  hasApprovedAiSummary: boolean;
}

async function main() {
  const batches = await db
    .select({ id: s.labBatches.id, number: s.labBatches.number, csv: s.labBatches.sourceCsv })
    .from(s.labBatches)
    .where(isNotNull(s.labBatches.sourceCsv))
    .orderBy(s.labBatches.number);

  const changes: Change[] = [];
  const unreadable: string[] = [];
  const noSample: string[] = [];

  for (const b of batches) {
    let groups: Map<string, SampleGroup>;
    try {
      const run = parseLabRun(b.csv!);
      groups = new Map(run.samples.map((g) => [normalizeKitCode(g.sample), g]));
    } catch (e) {
      unreadable.push(`batch ${b.number} (${(e as Error).message})`);
      continue;
    }

    const results = await db
      .select({ result: s.labResults, kit: s.kits.code })
      .from(s.labResults)
      .innerJoin(s.kits, eq(s.labResults.kitId, s.kits.id))
      .where(and(eq(s.labResults.batchId, b.id), ne(s.labResults.status, "discarded")));

    for (const { result: r, kit: code } of results) {
      const kit = code ?? `(kit without a code, result ${r.id})`;
      // The sample as written in the file; staff may have assigned a mistyped one to this kit.
      const group = (r.sample ? groups.get(normalizeKitCode(r.sample)) : undefined) ?? groups.get(normalizeKitCode(kit));
      if (!group) {
        noSample.push(`${kit} (batch ${b.number})`);
        continue;
      }
      const saved = new Map(r.targets.map((t) => [t.labCode, t]));
      const added = group.targets.filter((t) => !saved.has(t.labCode));
      const callDiffers = group.targets.filter((t) => saved.has(t.labCode) && saved.get(t.labCode)!.call !== t.call).map((t) => t.name);
      const hasOmitNote = r.flags.some((f) => OMIT_NOTE.test(f));
      if (!added.length && !callDiffers.length && !hasOmitNote) continue;

      const ai = await db
        .select({ id: s.aiReports.id })
        .from(s.aiReports)
        .where(and(eq(s.aiReports.labResultId, r.id), isNotNull(s.aiReports.reviewedAt)))
        .limit(1);

      changes.push({
        kit,
        status: r.status,
        batch: b.number!,
        added,
        newlyDetected: added.filter((t) => t.call === "detected").map((t) => t.name),
        callDiffers,
        hasApprovedAiSummary: ai.length > 0,
      });

      if (apply && (added.length || hasOmitNote)) {
        const targets = [...r.targets, ...added].sort((a, z) => a.name.localeCompare(z.name));
        await db.transaction(async (tx) => {
          await tx
            .update(s.labResults)
            .set({
              targets,
              flags: r.flags.filter((f) => !OMIT_NOTE.test(f)),
              healthStatus: targets.some((t) => t.call === "detected") ? "needs_attention" : "clean",
              updatedAt: new Date(),
            })
            .where(eq(s.labResults.id, r.id));
          if (added.length) {
            await tx.insert(s.events).values({
              entityType: "kit",
              entityId: r.kitId,
              type: "lab_result.corrected",
              actorType: "system",
              actorLabel: "Lab Omit repair",
              payload: {
                labResultId: r.id,
                labBatch: b.number,
                added: added.map((t) => ({ name: t.name, cq: t.cq, call: t.call })),
                reason: "The lab confirmed only the Cq column decides a result; targets marked Omit had been left out.",
              },
            });
          }
        });
      }
    }
  }

  const withAdds = changes.filter((c) => c.added.length);
  console.log(`${apply ? "APPLIED" : "DRY RUN"}: ${batches.length} uploads read`);
  console.log(
    `Results missing pathogens: ${withAdds.length} (${withAdds.filter((c) => c.status === "released").length} released, ${withAdds.filter((c) => c.status !== "released").length} not yet released)`,
  );
  console.log(`Results with only the old note to clear: ${changes.length - withAdds.length}`);
  console.log(`Results where an added pathogen is DETECTED: ${changes.filter((c) => c.newlyDetected.length).length}`);
  console.log(`Released results with an approved AI summary to redo: ${withAdds.filter((c) => c.status === "released" && c.hasApprovedAiSummary).length}`);
  if (unreadable.length) console.log(`Uploads the parser can't read: ${unreadable.join("; ")}`);
  if (noSample.length) console.log(`Results with no matching sample in their file: ${noSample.join(", ")}`);
  console.log("");
  changes.sort((a, z) => z.newlyDetected.length - a.newlyDetected.length || a.kit.localeCompare(z.kit));
  for (const c of changes) {
    const adds = c.added.map((t) => `${t.name} ${t.cq === null ? "Undetermined" : t.cq.toFixed(2)} ${t.call === "detected" ? "DETECTED" : "not detected"}`);
    console.log(
      [
        c.kit,
        c.status,
        `batch ${c.batch}`,
        adds.length ? `adds: ${adds.join("; ")}` : "note only",
        c.callDiffers.length ? `CALL DIFFERS (not changed): ${c.callDiffers.join(", ")}` : "",
        c.hasApprovedAiSummary && c.added.length ? "approved AI summary" : "",
      ]
        .filter(Boolean)
        .join(" | "),
    );
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
