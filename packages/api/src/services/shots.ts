/**
 * Shot reminders: one push and one email a month before a logged shot's next one is due.
 *
 *   shot logged (services/plan.ts, addPetLog) ──► pet_shots.next_due_on
 *   cron, daily ──► queueShotReminders ──► notifications rows (one per shot and channel)
 *   notifications cron ──► rows for one customer go out together (dueShotsFor)
 *
 * Whether a reminder is still wanted is checked again when it goes out, so a shot that has been
 * deleted, replaced by a newer one or passed its due date since queueing is never sent. Customers
 * turn both channels off with "Shot reminders" on the Notifications screen.
 */
import { addDays, currentShots, planDay, shotKey, shotLabel, shotReminderCopy, shotReminderDue, type ShotDue } from "@petwealth/domain";
import { and, eq, getDb, gte, inArray, isNull, lte, schema as s } from "@petwealth/db";
import { canSeeAppV2 } from "./app-v2";
import { notificationSettingsFor } from "./notification-settings";
import { hasV2Device, queuePush } from "./push";

export const SHOT_REMINDER_TEMPLATE = "shot_reminder";

/** The longest a month can be: only shots due this soon can need a reminder today. */
const LONGEST_MONTH_DAYS = 31;

/** Every logged shot for these pets that counts: not replaced by a newer one of the same shot. */
async function currentShotsOf(petIds: string[]) {
  if (!petIds.length) return [];
  const rows = await getDb()
    .select({
      logId: s.petShots.logId,
      type: s.petShots.type,
      customName: s.petShots.customName,
      nextDueOn: s.petShots.nextDueOn,
      day: s.petLogs.day,
      createdAt: s.petLogs.createdAt,
      petId: s.petLogs.petId,
      petName: s.pets.name,
    })
    .from(s.petShots)
    .innerJoin(s.petLogs, eq(s.petLogs.id, s.petShots.logId))
    .innerJoin(s.pets, eq(s.pets.id, s.petLogs.petId))
    .where(inArray(s.petLogs.petId, petIds));
  return currentShots(rows);
}

export type DueShot = ShotDue & { petId: string };

/** Of these log entries, the shots that still need a reminder now, soonest first. */
export async function dueShotsFor(logIds: (string | null)[], now = new Date()): Promise<DueShot[]> {
  // Null once the entry (or its pet) is deleted.
  const ids = logIds.filter((id): id is string => !!id);
  if (!ids.length) return [];
  const logs = await getDb().select({ petId: s.petLogs.petId }).from(s.petLogs).where(inArray(s.petLogs.id, ids));
  const today = planDay(now);
  return (await currentShotsOf([...new Set(logs.map((l) => l.petId))]))
    .filter((x) => ids.includes(x.logId) && x.nextDueOn && shotReminderDue(x.nextDueOn, today))
    .map((x) => ({ petId: x.petId, petName: x.petName, label: shotLabel(x.type, x.customName), dueOn: x.nextDueOn! }))
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}

/** The push for one customer's shots, or null when none of them need it any more. */
export async function shotReminderPush(logIds: (string | null)[], now = new Date()): Promise<{ title: string; body: string; path: string } | null> {
  const shots = await dueShotsFor(logIds, now);
  return shots.length ? { ...shotReminderCopy(shots), path: `/v2/plan/log?pet=${shots[0]!.petId}` } : null;
}

/**
 * Queue the reminders that are due (daily cron). Each pet, shot and due date gets one, however often
 * this runs and even if the entry is deleted and logged again (pet_shot_reminders). Returns how many
 * shots were queued.
 */
export async function queueShotReminders(opts: { now?: Date; env?: Record<string, string | undefined> } = {}): Promise<{ queued: number }> {
  const now = opts.now ?? new Date();
  const today = planDay(now);
  const db = getDb();
  const soon = await db
    .select({ logId: s.petShots.logId, petId: s.petLogs.petId, customerId: s.pets.customerId, email: s.customers.email })
    .from(s.petShots)
    .innerJoin(s.petLogs, eq(s.petLogs.id, s.petShots.logId))
    .innerJoin(s.pets, eq(s.pets.id, s.petLogs.petId))
    .innerJoin(s.customers, eq(s.customers.id, s.pets.customerId))
    .where(and(gte(s.petShots.nextDueOn, today), lte(s.petShots.nextDueOn, addDays(today, LONGEST_MONTH_DAYS)), isNull(s.customers.deletedAt)));

  const byCustomer = new Map<string, { email: string; petIds: Set<string> }>();
  for (const row of soon) {
    const c = byCustomer.get(row.customerId) ?? { email: row.email, petIds: new Set<string>() };
    c.petIds.add(row.petId);
    byCustomer.set(row.customerId, c);
  }

  let queued = 0;
  for (const [customerId, { email, petIds }] of byCustomer) {
    const due = (await currentShotsOf([...petIds])).filter((x) => x.nextDueOn && shotReminderDue(x.nextDueOn, today));
    if (!due.length) continue;
    if (!(await canSeeAppV2({ kind: "customer", customerId, email, needsOnboarding: false }, opts.env))) continue;
    // Not marked as reminded, so turning reminders back on before the due date still sends one.
    if (!(await notificationSettingsFor(customerId, db)).shotReminders) continue;
    const push = await hasV2Device(customerId, db);
    // One transaction per customer, so a delivery run never sees half of the shots due together.
    queued += await db.transaction(async (tx) => {
      let n = 0;
      for (const shot of due) {
        const first = await tx
          .insert(s.petShotReminders)
          .values({ petId: shot.petId, shotKey: shotKey(shot.type, shot.customName), dueOn: shot.nextDueOn! })
          .onConflictDoNothing()
          .returning({ petId: s.petShotReminders.petId });
        if (!first.length) continue;
        const row = { customerId, kitId: null, petLogId: shot.logId, template: SHOT_REMINDER_TEMPLATE, createdAt: now } as const;
        await tx.insert(s.notifications).values({ ...row, channel: "email" });
        if (push) await queuePush(tx, row);
        n++;
      }
      return n;
    });
  }
  return { queued };
}
