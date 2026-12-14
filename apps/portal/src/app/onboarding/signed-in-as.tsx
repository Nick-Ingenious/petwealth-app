"use client";

import { useClerk } from "@clerk/nextjs";

/** Shows which login is setting up the account, with a way to switch to another. */
export function SignedInAs({ email }: { email: string }) {
  const { signOut } = useClerk();
  return (
    <p className="mt-6 text-center text-base text-zinc-500">
      Signed in as <span className="font-medium text-ink">{email}</span>. Not you?{" "}
      <button
        type="button"
        onClick={() => signOut({ redirectUrl: "/sign-in" })}
        className="font-semibold text-ink underline underline-offset-4"
      >
        Sign out
      </button>
    </p>
  );
}
