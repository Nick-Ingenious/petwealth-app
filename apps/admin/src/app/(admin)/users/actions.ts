"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { inviteStaff, sendStaffInvite, updateStaff, type StaffContext } from "@petwealth/api";
import { getEmailSender } from "@petwealth/integrations/email";
import { runAction, type ActionResult } from "@/lib/action";
import { adminUrl } from "@/lib/admin-url";
import { STAFF_ALLOWED_DOMAINS } from "@/lib/env";

async function emailInvite(staff: StaffContext, id: string) {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3001";
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${host}`;
  return sendStaffInvite(staff, id, { sender: getEmailSender(), adminUrl: adminUrl(origin), allowedDomains: STAFF_ALLOWED_DOMAINS });
}

export async function inviteStaffAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const result = await runAction((staff) =>
    inviteStaff(staff, { email: form.get("email"), name: form.get("name") || undefined, role: form.get("role") }, { allowedDomains: STAFF_ALLOWED_DOMAINS }),
  );
  if (!result.ok) return result;
  revalidatePath("/users");
  // They're on the list either way, so a failed email is reported without undoing the invite.
  const { id, email } = result.data;
  const sent = await runAction((staff) => emailInvite(staff, id));
  if (!sent.ok) return { ok: false, error: `${email} was added and can sign in, but the invite email didn't go out. Use Resend invite in the list below.` };
  revalidatePath("/users");
  return { ok: true, data: undefined, message: `Invited. We emailed ${email} a link to sign in.` };
}

export async function resendInviteAction(id: string): Promise<ActionResult> {
  const result = await runAction((staff) => emailInvite(staff, id));
  if (!result.ok) return result;
  return { ok: true, data: undefined, message: "Invite sent" };
}

export async function updateStaffAction(id: string, patch: { role?: string; status?: "active" | "disabled" }): Promise<ActionResult> {
  const result = await runAction((staff) => updateStaff(staff, id, patch));
  if (!result.ok) return result;
  revalidatePath("/users");
  return { ok: true, data: undefined };
}
