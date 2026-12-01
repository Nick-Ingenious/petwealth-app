/**
 * How often each pathogen is detected, across every released lab result
 * (results imported from the old app included). Names are put together with
 * the pathogen catalog, so the old app's "Clostridium perfringens alpha toxin
 * (CPA) gene" and the lab file's "CPA_FGI" count as one pathogen.
 */
import { PANELS, SPECIES, pathogenInfoFor, readableTargetName, type Panel, type Species, type TargetResult } from "@petwealth/domain";
import { and, eq, getDb, gte, lt, schema as s } from "@petwealth/db";
import { z } from "zod";
import { requirePermission, type StaffContext } from "../context";

export const detectionStatsSchema = z.object({
  species: z.enum(SPECIES).optional(),
  panel: z.enum(PANELS).optional(),
  /** Inclusive, YYYY-MM-DD, by the date the lab reported the result. */
  from: z.iso.date().optional(),
  /** Exclusive, YYYY-MM-DD. */
  to: z.iso.date().optional(),
});

export interface DetectionRow {
  species: Species;
  panel: Panel;
  targets: Pick<TargetResult, "labCode" | "name" | "call">[];
}

export interface DetectionGroup {
  species: Species;
  panel: Panel;
  tests: number;
  nothingDetected: number;
  /** Most often detected first. `pct` is the share of this group's tests, rounded to one decimal. */
  pathogens: { name: string; detected: number; pct: number }[];
}

/** Pure counting, so it can be tested without a database. A pathogen counts once per test. */
export function summarizeDetections(rows: DetectionRow[]): DetectionGroup[] {
  const groups = new Map<string, { species: Species; panel: Panel; tests: number; nothingDetected: number; counts: Map<string, number> }>();
  for (const r of rows) {
    const key = `${r.species}:${r.panel}`;
    const g = groups.get(key) ?? { species: r.species, panel: r.panel, tests: 0, nothingDetected: 0, counts: new Map() };
    groups.set(key, g);
    g.tests++;
    const names = new Set(
      r.targets.filter((t) => t.call === "detected").map((t) => pathogenInfoFor(t.labCode, r.species, r.panel)?.name ?? readableTargetName(t.name)),
    );
    if (!names.size) g.nothingDetected++;
    for (const n of names) g.counts.set(n, (g.counts.get(n) ?? 0) + 1);
  }
  return [...groups.values()]
    .sort((a, b) => b.tests - a.tests)
    .map(({ counts, ...g }) => ({
      ...g,
      pathogens: [...counts]
        .map(([name, detected]) => ({ name, detected, pct: Math.round((detected / g.tests) * 1000) / 10 }))
        .sort((a, b) => b.detected - a.detected || a.name.localeCompare(b.name)),
    }));
}

export async function getDetectionStats(ctx: StaffContext, input: unknown = {}) {
  requirePermission(ctx, "lab_results.view");
  const f = detectionStatsSchema.parse(input);
  const where = [eq(s.labResults.status, "released")];
  if (f.species) where.push(eq(s.kits.species, f.species));
  if (f.panel) where.push(eq(s.kits.panel, f.panel));
  if (f.from) where.push(gte(s.labResults.reportedAt, new Date(`${f.from}T00:00:00Z`)));
  if (f.to) where.push(lt(s.labResults.reportedAt, new Date(`${f.to}T00:00:00Z`)));

  const rows = await getDb()
    .select({ species: s.kits.species, panel: s.kits.panel, targets: s.labResults.targets })
    .from(s.labResults)
    .innerJoin(s.kits, eq(s.kits.id, s.labResults.kitId))
    .where(and(...where));
  const groups = summarizeDetections(rows);
  return { filters: f, releasedTests: rows.length, groups };
}
