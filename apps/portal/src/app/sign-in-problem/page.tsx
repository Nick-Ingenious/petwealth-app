import { redirect } from "next/navigation";
import { currentUser } from "@clerk/nextjs/server";
import { Screen } from "@/components/brand";
import { getCustomer } from "@/lib/auth";
import { DEV_BYPASS_CUSTOMER_EMAIL } from "@/lib/env";
import { SignOutAndRetry } from "./sign-out";

export const metadata = { title: "Sign-in problem" };

/**
 * Where a signed-in login that doesn't open a customer account lands, instead
 * of being sent back to sign-in (which Clerk bounces straight back while the
 * session lasts, so the browser loops). Happens when the email is already
 * linked to a different login, or isn't verified.
 */
export default async function SignInProblemPage() {
  if (DEV_BYPASS_CUSTOMER_EMAIL) redirect("/" as never);
  const user = await currentUser();
  if (!user) redirect("/sign-in" as never);
  if (await getCustomer()) redirect("/" as never);
  const email = user.primaryEmailAddress?.emailAddress;
  return (
    <Screen>
      <div className="flex min-h-dvh flex-col justify-center py-10 text-center">
        <h1 className="text-3xl font-semibold">We couldn&apos;t open your account</h1>
        <p className="mt-4 text-lg text-zinc-600">
          {email ? (
            <>
              You&apos;re signed in as <strong className="text-ink">{email}</strong>, but we
              can&apos;t match this login to your Petwealth account.
            </>
          ) : (
            <>We can&apos;t match this login to a Petwealth account.</>
          )}{" "}
          Sign out and sign in again with the email you used before.
        </p>
        <SignOutAndRetry />
        <p className="mt-6 text-base text-zinc-500">
          Still stuck? Email{" "}
          <a href="mailto:support@petwealth.com" className="font-semibold text-ink underline">
            support@petwealth.com
          </a>{" "}
          and we&apos;ll sort it out.
        </p>
      </div>
    </Screen>
  );
}
