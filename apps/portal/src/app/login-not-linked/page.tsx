import { redirect } from "next/navigation";
import { auth, currentUser } from "@clerk/nextjs/server";
import { Header, Screen } from "@/components/brand";
import { getCustomer } from "@/lib/auth";
import { DEV_BYPASS_CUSTOMER_EMAIL } from "@/lib/env";
import { SUPPORT_EMAIL } from "@/lib/support";
import { SignOutButton } from "./sign-out-button";

export const metadata = { title: "Login not linked" };

/**
 * A Clerk session that has no customer account. `requireCustomer` sends it
 * here instead of to sign-in, which would bounce the active session straight
 * back and loop. Signed-out visitors and linked customers never stay here.
 */
export default async function LoginNotLinkedPage() {
  if (DEV_BYPASS_CUSTOMER_EMAIL) redirect("/");
  const { userId } = await auth();
  if (!userId) redirect("/sign-in" as never);
  if (await getCustomer()) redirect("/");

  const primary = (await currentUser())?.primaryEmailAddress;
  const verified = primary?.verification?.status === "verified";
  const email = primary?.emailAddress ?? null;

  return (
    <Screen>
      <Header />
      <h1 className="mt-6 text-4xl font-light leading-tight tracking-tight">
        This login isn&apos;t <strong className="font-bold">linked</strong> to your account
      </h1>
      {verified ? (
        <p className="mt-4 text-xl text-zinc-500">
          {email ? (
            <>
              You&apos;re signed in as <strong className="font-semibold text-ink">{email}</strong>, but your Petwealth account is set up with a different login.
            </>
          ) : (
            "Your Petwealth account is set up with a different login."
          )}{" "}
          Sign out, then sign in the way you did before.
        </p>
      ) : (
        <p className="mt-4 text-xl text-zinc-500">
          We couldn&apos;t confirm the email on this login yet. Sign out, then sign in again and enter the code we email you.
        </p>
      )}
      <div className="mt-8">
        <SignOutButton />
      </div>
      <p className="mt-6 rounded-2xl bg-zinc-100 px-4 py-3 text-base text-zinc-700">
        Still stuck? Email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("My login isn't linked to my account")}`} className="font-semibold underline underline-offset-2">
          {SUPPORT_EMAIL}
        </a>{" "}
        and we&apos;ll link your login for you.
      </p>
    </Screen>
  );
}
