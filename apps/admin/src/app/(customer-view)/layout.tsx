import type { ReactNode } from "react";
import { requireStaff } from "@/lib/auth";

/**
 * Full-screen pages that show exactly what a customer sees in the portal, for
 * support. No admin sidebar: the portal's layout depends on the screen width.
 */
export default async function CustomerViewLayout({ children }: { children: ReactNode }) {
  await requireStaff("kits.view");
  return children;
}
