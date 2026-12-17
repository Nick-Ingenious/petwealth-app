import Link from "next/link";
import { SignOutButton } from "@clerk/nextjs";
import { currentUser } from "@clerk/nextjs/server";
import { ShieldAlert } from "lucide-react";
import { PERMISSIONS, isPermission } from "@petwealth/domain";
import { buttonClasses } from "@petwealth/ui";
import { CLERK_ENABLED } from "@/lib/env";

export const metadata = { title: "Access denied" };

export default async function AccessDenied({ searchParams }: PageProps<"/access-denied">) {
  const { need } = await searchParams;
  const perm = typeof need === "string" && isPermission(need) ? PERMISSIONS[need] : null;
  // Show which account was refused, so a wrong Google account is obvious.
  const email = CLERK_ENABLED ? ((await currentUser())?.primaryEmailAddress?.emailAddress ?? null) : null;
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas p-6">
      <div className="max-w-md rounded-card border border-line bg-surface p-8 text-center shadow-xs">
        <ShieldAlert className="mx-auto size-10 text-amber-500" aria-hidden />
        <h1 className="mt-4 font-display text-[28px] leading-tight font-normal tracking-[-0.03em] text-ink">You don&apos;t have access</h1>
        <p className="mt-2 text-sm text-ink-muted">
          {perm
            ? `Your role doesn't include “${perm.label}”. Ask a Super Admin to grant it on the Permissions page.`
            : "Your account isn't an active Petwealth staff account. Ask a Super Admin to invite your @petwealth.com email."}
        </p>
        {email ? (
          <p className="mt-3 text-sm text-ink-muted">
            Signed in as <span className="font-medium text-ink">{email}</span>
          </p>
        ) : null}
        <div className="mt-6 flex justify-center gap-2">
          {perm ? (
            <Link href="/" className={buttonClasses("secondary")}>
              Back to dashboard
            </Link>
          ) : CLERK_ENABLED ? (
            // Sign out first: /sign-in sends a signed-in visitor back to the
            // dashboard, which sends a non-staff account back here.
            <SignOutButton redirectUrl="/sign-in">
              <button type="button" className={buttonClasses("secondary")}>
                Sign in with another account
              </button>
            </SignOutButton>
          ) : null}
        </div>
      </div>
    </main>
  );
}
