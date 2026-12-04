"use server";

import { checkKitCode, registerMyKits } from "@petwealth/api";
import { runAction, type ActionResult } from "@/lib/action";

export interface AddressInput {
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
}

export async function checkKitAction(code: string) {
  return runAction((ctx) => checkKitCode(ctx, code));
}

/** `address` is saved as the default when the customer has none yet (FedEx needs it for the label). */
export async function registerKitsAction(kits: { kitCode: string; petId: string }[], address?: AddressInput): Promise<ActionResult<{ firstCode: string }>> {
  return runAction(async (ctx) => {
    const res = await registerMyKits(ctx, address ? { kits, address } : { kits });
    return { firstCode: res.kits[0]!.code };
  });
}
