import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { canSeeAppV2, type CustomerContext } from "@petwealth/api";
import { requireCustomer } from "./auth";

/** Whether the signed-in customer gets the v2 app (APP_V2 flag), memoised per request. */
export const appV2For = cache((ctx: CustomerContext) => canSeeAppV2(ctx));

/**
 * Gate for every /v2 page: the signed-in customer, or a 404 for anyone the APP_V2 flag doesn't
 * let in. The flag is the v2 app's off switch: / shows the older Home when it's off.
 */
export async function requireAppV2(next: string): Promise<CustomerContext> {
  const ctx = await requireCustomer({ next });
  if (!(await appV2For(ctx))) notFound();
  return ctx;
}
