"use server";

import { revalidatePath } from "next/cache";
import { cancelMyPickup, changeMyKitPet, getMyPickupDays, markSampleCollected, scheduleMyPickup, switchMyMailerToPrintedLabel } from "@petwealth/api";
import { runAction, type ActionResult } from "@/lib/action";

/** The kit page, live and v2 (behind the APP_V2 flag), shows the change on its next render. */
function refreshKit(code: string) {
  revalidatePath(`/kits/${code}`);
  revalidatePath(`/v2/kits/${code}`);
}

export async function sampleCollectedAction(code: string): Promise<ActionResult> {
  const r = await runAction(async (ctx) => {
    await markSampleCollected(ctx, code);
    return undefined;
  });
  if (r.ok) refreshKit(code);
  return r;
}

/** "Wrong pet?": moves the kit to another of the customer's pets, until the lab has the sample. */
export async function changePetAction(code: string, petId: string): Promise<ActionResult> {
  const r = await runAction(async (ctx) => {
    await changeMyKitPet(ctx, code, petId);
    return undefined;
  });
  if (r.ok) refreshKit(code);
  return r;
}

/** "Get a printable label instead": for drop-off points that can't scan the QR code. */
export async function printableLabelAction(code: string, mailerId: string): Promise<ActionResult> {
  const r = await runAction(async (ctx) => {
    await switchMyMailerToPrintedLabel(ctx, mailerId);
    return undefined;
  });
  if (r.ok) refreshKit(code);
  return r;
}

/** "Schedule a free FedEx pickup": the days and times FedEx can come to the customer's address. */
export async function pickupDaysAction(mailerId: string) {
  return runAction((ctx) => getMyPickupDays(ctx, mailerId));
}

/** Books the pickup (switching a QR code to a printed label first). */
export async function schedulePickupAction(code: string, mailerId: string, input: unknown): Promise<ActionResult> {
  const r = await runAction(async (ctx) => {
    await scheduleMyPickup(ctx, mailerId, input);
    return undefined;
  });
  if (r.ok) refreshKit(code);
  return r;
}

export async function cancelPickupAction(code: string, mailerId: string): Promise<ActionResult> {
  const r = await runAction(async (ctx) => {
    await cancelMyPickup(ctx, mailerId);
    return undefined;
  });
  if (r.ok) refreshKit(code);
  return r;
}
