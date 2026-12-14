"use client";

import { useClerk } from "@clerk/nextjs";
import { LogOut } from "lucide-react";

type Props = { className: string; iconClassName: string };

function Body({ iconClassName }: { iconClassName: string }) {
  return (
    <>
      <span className={iconClassName}>
        <LogOut className="size-[18px]" />
      </span>
      <span className="flex-1 text-left text-[15.5px] font-semibold">Sign out</span>
    </>
  );
}

function ClerkSignOut({ className, iconClassName }: Props) {
  const { signOut } = useClerk();
  return (
    <button type="button" onClick={() => signOut({ redirectUrl: "/sign-in" })} className={className}>
      <Body iconClassName={iconClassName} />
    </button>
  );
}

/**
 * The Account screen's Sign out row. Clerk signs out in the browser; local dev sign-in (no Clerk)
 * has nothing to sign out of, so the row is inert there.
 */
export function SignOutRow({ clerk, ...props }: Props & { clerk: boolean }) {
  if (clerk) return <ClerkSignOut {...props} />;
  return (
    <button type="button" disabled title="Local dev sign-in" className={props.className}>
      <Body iconClassName={props.iconClassName} />
    </button>
  );
}
