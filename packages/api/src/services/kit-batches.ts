/**
 * Kit ID generation: staff create a batch of printed codes for one species and
 * test, then download the files the manufacturer prints from.
 *
 * Serials come from a Postgres sequence per species+test (starting at 500000,
 * see `KIT_SERIAL_SEQUENCES` in the schema). A code that already exists (a
 * customer typed a code in our range by mistake, or a test fixture) is skipped,
 * never reused, so a batch can have small gaps. Sequences never go back, so a
 * rolled-back batch leaves a gap too. Both are fine.
 */
import { formatKitSerial, generateKitBatchSchema, kitQrUrl, listQuerySchema, type Panel, type Species } from "@petwealth/domain";
import { and, asc, count, desc, eq, getDb, inArray, isNotNull, schema as s, sql, type DbOrTx } from "@petwealth/db";
import { recordEvent } from "../audit";
import { actorFields, requirePermission, type StaffContext } from "../context";
import { AppError, notFound } from "../errors";
import { offsetOf, toPage } from "../pagination";
import { portalUrl } from "../portal-url";

/** Draw `n` serials from the species+test sequence, skipping any code that's already taken. */
async function drawCodes(
  tx: DbOrTx,
  species: Species,
  panel: Panel,
  n: number,
): Promise<{ codes: string[]; skipped: string[] }> {
  const sequence = s.KIT_SERIAL_SEQUENCES[`${species}:${panel}`];
  const codes: string[] = [];
  const skipped: string[] = [];
  for (let round = 0; codes.length < n; round++) {
    if (round >= 10) throw new AppError(409, "kit_ids_exhausted", "Couldn't find enough unused kit IDs. Nothing was saved.");
    const need = n - codes.length;
    let rows: { serial: string | number }[];
    try {
      rows = (await tx.execute(
        sql`select nextval(${sequence}::regclass) as serial from generate_series(1, ${need})`,
      )) as unknown as { serial: string | number }[];
    } catch (err) {
      if (/maximum value of sequence/i.test(String((err as Error)?.message ?? err))) {
        throw new AppError(409, "kit_ids_exhausted", "This kit type has used every ID up to 999-999. Nothing was saved.");
      }
      throw err;
    }
    const candidates = rows.map((r) => formatKitSerial(species, panel, Number(r.serial)));
    const [kitsTaken, codesTaken] = await Promise.all([
      tx.select({ code: s.kits.code }).from(s.kits).where(inArray(s.kits.code, candidates)),
      tx.select({ code: s.kitCodes.code }).from(s.kitCodes).where(inArray(s.kitCodes.code, candidates)),
    ]);
    const taken = new Set([...kitsTaken, ...codesTaken].map((r) => r.code));
    for (const c of candidates) (taken.has(c) ? skipped : codes).push(c);
  }
  return { codes, skipped };
}

export async function generateKitBatch(ctx: StaffContext, input: unknown) {
  requirePermission(ctx, "kits.generate");
  const data = generateKitBatchSchema.parse(input);
  return getDb().transaction(async (tx) => {
    const { codes, skipped } = await drawCodes(tx, data.species, data.panel, data.quantity);
    const [batch] = await tx
      .insert(s.kitBatches)
      .values({
        species: data.species,
        panel: data.panel,
        quantity: codes.length,
        firstCode: codes[0]!,
        lastCode: codes[codes.length - 1]!,
        lotNumber: data.lotNumber ?? null,
        mfgDate: data.mfgDate ?? null,
        notes: data.notes ?? null,
        createdById: ctx.staffId,
        createdByLabel: ctx.name ?? ctx.email,
      })
      .returning();
    // Chunked so a 5,000-code batch stays well under Postgres' parameter limit.
    for (let i = 0; i < codes.length; i += 1000) {
      await tx.insert(s.kitCodes).values(codes.slice(i, i + 1000).map((code) => ({ code, batchId: batch!.id })));
    }
    await recordEvent(tx, {
      entityType: "kit_batch",
      entityId: batch!.id,
      type: "kit_batch.created",
      ...actorFields(ctx),
      payload: {
        number: batch!.number,
        species: data.species,
        panel: data.panel,
        quantity: codes.length,
        firstCode: batch!.firstCode,
        lastCode: batch!.lastCode,
        ...(skipped.length ? { skipped } : {}),
      },
    });
    return batch!;
  });
}

// Written out in full: in a single-table select Drizzle renders `kitBatches.id` as a bare
// "id", which inside this subquery would resolve to kits.id.
const registeredCount = sql<number>`(select count(*)::int from kit_codes kc join kits k on k.code = kc.code where kc.batch_id = "kit_batches"."id")`;

export async function listKitBatches(ctx: StaffContext, input: unknown) {
  requirePermission(ctx, "kits.view");
  const q = listQuerySchema.parse(input ?? {});
  const db = getDb();
  const [items, [{ total } = { total: 0 }]] = await Promise.all([
    db
      .select({
        id: s.kitBatches.id,
        number: s.kitBatches.number,
        species: s.kitBatches.species,
        panel: s.kitBatches.panel,
        quantity: s.kitBatches.quantity,
        firstCode: s.kitBatches.firstCode,
        lastCode: s.kitBatches.lastCode,
        lotNumber: s.kitBatches.lotNumber,
        mfgDate: s.kitBatches.mfgDate,
        createdByLabel: s.kitBatches.createdByLabel,
        createdAt: s.kitBatches.createdAt,
        registered: registeredCount,
      })
      .from(s.kitBatches)
      .orderBy(desc(s.kitBatches.createdAt))
      .limit(q.pageSize)
      .offset(offsetOf(q)),
    db.select({ total: count() }).from(s.kitBatches),
  ]);
  return toPage(items, total, q);
}

export async function getKitBatch(ctx: StaffContext, id: string) {
  requirePermission(ctx, "kits.view");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound("Kit batch");
  const db = getDb();
  const [batch] = await db
    .select({
      id: s.kitBatches.id,
      number: s.kitBatches.number,
      species: s.kitBatches.species,
      panel: s.kitBatches.panel,
      quantity: s.kitBatches.quantity,
      firstCode: s.kitBatches.firstCode,
      lastCode: s.kitBatches.lastCode,
      lotNumber: s.kitBatches.lotNumber,
      mfgDate: s.kitBatches.mfgDate,
      notes: s.kitBatches.notes,
      createdByLabel: s.kitBatches.createdByLabel,
      createdAt: s.kitBatches.createdAt,
      registered: registeredCount,
    })
    .from(s.kitBatches)
    .where(eq(s.kitBatches.id, id));
  if (!batch) throw notFound("Kit batch");
  const [{ voided } = { voided: 0 }] = await db
    .select({ voided: count() })
    .from(s.kitCodes)
    .where(and(eq(s.kitCodes.batchId, id), isNotNull(s.kitCodes.voidedAt)));
  return { ...batch, voided };
}

/** One page of a batch's codes, with the kit each one became once registered. */
export async function listKitBatchCodes(ctx: StaffContext, batchId: string, input: unknown) {
  requirePermission(ctx, "kits.view");
  const q = listQuerySchema.parse(input ?? {});
  const db = getDb();
  const [items, [{ total } = { total: 0 }]] = await Promise.all([
    db
      .select({
        code: s.kitCodes.code,
        voidedAt: s.kitCodes.voidedAt,
        kit: { id: s.kits.id, status: s.kits.status, activatedAt: s.kits.activatedAt },
      })
      .from(s.kitCodes)
      .leftJoin(s.kits, eq(s.kits.code, s.kitCodes.code))
      .where(eq(s.kitCodes.batchId, batchId))
      .orderBy(asc(s.kitCodes.code))
      .limit(q.pageSize)
      .offset(offsetOf(q)),
    db.select({ total: count() }).from(s.kitCodes).where(eq(s.kitCodes.batchId, batchId)),
  ]);
  return toPage(
    items.map((r) => ({ ...r, kit: r.kit?.id ? r.kit : null })),
    total,
    q,
  );
}

/**
 * The next code each species+test will start at, for the generate form's preview.
 * Reads the sequences without using them up. A code that turns out to be taken
 * is skipped at generation, so the real batch can start a little later.
 */
export async function nextKitCodes(ctx: StaffContext): Promise<Record<keyof typeof s.KIT_SERIAL_SEQUENCES, string>> {
  requirePermission(ctx, "kits.view");
  const db = getDb();
  const entries = await Promise.all(
    Object.entries(s.KIT_SERIAL_SEQUENCES).map(async ([key, seq]) => {
      const rows = (await db.execute(sql`select last_value, is_called from ${sql.identifier(seq)}`)) as unknown as {
        last_value: string;
        is_called: boolean;
      }[];
      const { last_value, is_called } = rows[0]!;
      const [species, panel] = key.split(":") as [Species, Panel];
      return [key, formatKitSerial(species, panel, Number(last_value) + (is_called ? 1 : 0))] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<keyof typeof s.KIT_SERIAL_SEQUENCES, string>;
}

export interface KitExportRow {
  code: string;
  qrUrl: string;
}

/** Everything the CSV, label PDF and QR ZIP need for one batch (all codes, in order). */
export async function getKitBatchExport(ctx: StaffContext, batchId: string) {
  const batch = await getKitBatch(ctx, batchId);
  const rows = await getDb()
    .select({ code: s.kitCodes.code })
    .from(s.kitCodes)
    .where(eq(s.kitCodes.batchId, batchId))
    .orderBy(asc(s.kitCodes.code));
  const base = portalUrl();
  return { batch, codes: rows.map((r): KitExportRow => ({ code: r.code, qrUrl: kitQrUrl(r.code, base) })) };
}
