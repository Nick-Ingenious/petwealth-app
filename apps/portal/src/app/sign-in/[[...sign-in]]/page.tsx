import Link from "next/link";
import { redirect } from "next/navigation";
import { SignIn } from "@clerk/nextjs";
import { authAppearance } from "@/components/auth-appearance";
import { HeroDog, Screen } from "@/components/brand";
import { DEV_BYPASS_CUSTOMER_EMAIL } from "@/lib/env";

export const metadata = { title: "Sign in" };

export default function SignInPage() {
  if (DEV_BYPASS_CUSTOMER_EMAIL) redirect("/");
  return (
    <Screen>
      <div className="flex justify-center pt-4">
        <HeroDog />
      </div>
      <h1 className="mt-6 text-4xl font-light leading-tight tracking-tight">
        <strong className="font-bold">Welcome back!</strong> Sign in.
      </h1>
      <p className="mt-3 text-xl text-zinc-500">Check on your kits and your pet&apos;s results.</p>
      <p className="mb-8 mt-4 rounded-2xl bg-zinc-100 px-4 py-3 text-base text-zinc-700">
        <strong>Used Petwealth before December 1?</strong> We moved to a new app. Enter the email you used before and create a new password.
        Your pets, kits and results will be right here.
      </p>
      {/* withSignUp: an email with no login yet goes straight on to creating one, instead of "account not found". */}
      <SignIn withSignUp signUpUrl="/sign-up" appearance={authAppearance} />
      {/* Clerk only offers "Forgot password?" after the email step; show it up front too. */}
      <p className="mt-6 text-center text-lg text-zinc-500">
        <Link href="/forgot-password" className="font-semibold text-ink underline underline-offset-4">
          Forgot password?
        </Link>
      </p>
    </Screen>
  );
}
