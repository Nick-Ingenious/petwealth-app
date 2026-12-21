"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSignIn } from "@clerk/nextjs";
import { PrimaryButton, TextField } from "@/components/fields";

type Step = "email" | "code" | "password";

function clerkMessage(error: unknown): string | null {
  if (!error) return null;
  const e = error as { longMessage?: string; message?: string; errors?: { longMessage?: string; message?: string }[] };
  return e.errors?.[0]?.longMessage ?? e.errors?.[0]?.message ?? e.longMessage ?? e.message ?? "Something went wrong. Please try again.";
}

/** Reset a forgotten password with a code sent by email, then sign straight in. Same flow as the mobile app. */
export function ResetForm({ initialEmail }: { initialEmail: string }) {
  const router = useRouter();
  const { signIn, errors, fetchStatus } = useSignIn();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const busy = fetchStatus === "fetching";

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const { error: createErr } = await signIn.create({ identifier: email.trim() });
    if (createErr) return setError(clerkMessage(createErr));
    const { error: sendErr } = await signIn.resetPasswordEmailCode.sendCode();
    if (sendErr) return setError(clerkMessage(sendErr));
    setStep("code");
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const { error: verifyErr } = await signIn.resetPasswordEmailCode.verifyCode({ code: code.trim() });
    if (verifyErr) return setError(clerkMessage(verifyErr));
    if (signIn.status === "needs_new_password") setStep("password");
  }

  async function resend() {
    setError(null);
    const { error: sendErr } = await signIn.resetPasswordEmailCode.sendCode();
    if (sendErr) return setError(clerkMessage(sendErr));
    setResent(true);
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const { error: saveErr } = await signIn.resetPasswordEmailCode.submitPassword({ password, signOutOfOtherSessions: true });
    if (saveErr) return setError(clerkMessage(saveErr));
    if (signIn.status === "complete") {
      await signIn.finalize();
      router.replace("/");
    } else {
      setError("Your new password is saved. Please sign in.");
    }
  }

  return (
    <div className="space-y-6">
      {error ? <p className="rounded-2xl bg-red-50 px-4 py-3 text-base text-red-700">{error}</p> : null}

      {step === "email" ? (
        <form onSubmit={sendCode} className="space-y-6">
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            required
            showLabel
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.fields.identifier?.message}
          />
          <PrimaryButton type="submit" disabled={busy || !email.trim()}>
            {busy ? "Sending…" : "Send code"}
          </PrimaryButton>
        </form>
      ) : step === "code" ? (
        <form onSubmit={verifyCode} className="space-y-6">
          <p className="text-lg text-zinc-600">Enter the 6-digit code we sent to {email.trim()}.</p>
          <TextField
            label="Code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            showLabel
            value={code}
            onChange={(e) => setCode(e.target.value)}
            error={errors.fields.code?.message}
          />
          <PrimaryButton type="submit" disabled={busy || code.trim().length < 6}>
            Continue
          </PrimaryButton>
          <button type="button" onClick={resend} disabled={busy} className="block w-full text-center text-lg font-semibold text-ink underline underline-offset-4">
            {resent ? "Code sent again" : "Send a new code"}
          </button>
        </form>
      ) : (
        <form onSubmit={savePassword} className="space-y-6">
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            showLabel
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.fields.password?.message}
          />
          <p className="-mt-4 text-sm text-zinc-500">At least 8 characters.</p>
          <PrimaryButton type="submit" disabled={busy || password.length < 8}>
            {busy ? "Saving…" : "Save and sign in"}
          </PrimaryButton>
        </form>
      )}

      <p className="text-center text-lg text-zinc-500">
        Remembered it?{" "}
        <Link href={"/sign-in" as never} className="font-semibold text-ink underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  );
}
