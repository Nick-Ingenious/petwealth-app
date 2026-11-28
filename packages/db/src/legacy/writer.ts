/**
 * Batches the legacy import's writes. New rows get their id up front
 * (randomUUID), so the import never waits on the database while it maps
 * rows; everything is sent at the end in a few large statements, in
 * foreign-key order. Over a network link this turns ~12,000 round trips
 * into under a hundred.
 */
import { randomUUID } from "node:crypto";
import { getTableColumns, sql, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Tx } from "../client";

type Values = Record<string, unknown>;

/** Rows per statement: well under Postgres's 65,535-parameter limit for our widest table. */
const CHUNK = 500;

const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

function chunks<T>(rows: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK) out.push(rows.slice(i, i + CHUNK));
  return out;
}

export class BatchWriter {
  private readonly inserts = new Map<PgTable, Values[]>();
  private readonly updates = new Map<PgTable, Map<string, Values>>();
  private readonly links = new Map<PgTable, Values[]>();

  /** Queue a new row; returns its id straight away. */
  insert(table: PgTable, values: Values): string {
    const id = (values.id as string | undefined) ?? randomUUID();
    const list = this.inserts.get(table) ?? [];
    list.push({ ...values, id });
    this.inserts.set(table, list);
    return id;
  }

  /** Queue an update of an existing row (the last update of a row wins). */
  update(table: PgTable, id: string, values: Values): void {
    const m = this.updates.get(table) ?? new Map<string, Values>();
    m.set(id, { ...(m.get(id) ?? {}), ...values });
    this.updates.set(table, m);
  }

  /** Queue a row that's skipped if it already exists (join tables). */
  link(table: PgTable, values: Values): void {
    const list = this.links.get(table) ?? [];
    list.push(values);
    this.links.set(table, list);
  }

  /** Write everything, table by table in the given (foreign-key) order. */
  async flush(tx: Tx, order: PgTable[]): Promise<void> {
    const queued = new Set([...this.inserts.keys(), ...this.updates.keys(), ...this.links.keys()]);
    if ([...queued].some((t) => !order.includes(t))) throw new Error("BatchWriter.flush: a queued table is missing from the flush order");
    for (const table of order) {
      for (const rows of chunks(this.inserts.get(table) ?? [])) await tx.insert(table).values(rows);
      await this.flushUpdates(tx, table);
      for (const rows of chunks(this.links.get(table) ?? [])) await tx.insert(table).values(rows).onConflictDoNothing();
    }
    this.inserts.clear();
    this.updates.clear();
    this.links.clear();
  }

  /**
   * Updates as "insert … on conflict (id) do update", which Postgres runs as a
   * batch. Rows are grouped by the set of columns they change, so a column a
   * row doesn't mention is never touched.
   */
  private async flushUpdates(tx: Tx, table: PgTable) {
    const rows = this.updates.get(table);
    if (!rows?.size) return;
    const idColumn = getTableColumns(table).id;
    if (!idColumn) throw new Error("BatchWriter: updates need an id column");
    const groups = new Map<string, Values[]>();
    for (const [id, values] of rows) {
      const key = Object.keys(values).sort().join(",");
      groups.set(key, [...(groups.get(key) ?? []), { ...values, id }]);
    }
    for (const [key, group] of groups) {
      const set: Record<string, SQL> = {};
      for (const col of key.split(",")) set[col] = sql.raw(`excluded."${snake(col)}"`);
      for (const part of chunks(group)) {
        // These rows exist, so the insert half never applies, but Postgres still
        // checks NOT NULL on it: the importer always sends the full required values.
        await tx.insert(table).values(part).onConflictDoUpdate({ target: idColumn, set });
      }
    }
  }
}
