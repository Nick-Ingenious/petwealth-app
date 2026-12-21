import { redirect } from "next/navigation";
import { Screen } from "@/components/brand";
import { DEV_BYPASS_CUSTOMER_EMAIL } from "@/lib/env";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Reset your password" };

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  if (DEV_BYPASS_CUSTOMER_EMAIL) redirect("/");
  const { email } = await searchParams;
  return (
    <Screen>
      <h1 className="mt-6 text-4xl font-light leading-tight tracking-tight">
        <strong className="font-bold">Forgot your password?</strong> We&apos;ll email you a code.
      </h1>
      <p className="mb-8 mt-3 text-xl text-zinc-500">Your pets, kits and results stay just as they are.</p>
      <ResetForm initialEmail={typeof email === "string" ? email : ""} />
    </Screen>
  );
}
