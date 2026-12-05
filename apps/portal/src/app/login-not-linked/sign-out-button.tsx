"use client";

import { useClerk } from "@clerk/nextjs";

export function SignOutButton() {
  const { signOut } = useClerk();
  return (
    <button
      type="button"
      onClick={() => signOut({ redirectUrl: "/sign-in" })}
      className="flex h-14 w-full items-center justify-center rounded-full bg-lilac-300 text-lg font-semibold text-ink"
    >
      Sign out
    </button>
  );
}
