import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useSignIn } from "@clerk/expo";
import { AuthScreen, AuthTitle, clerkMessage } from "@/components/auth";
import { Button, ErrorBanner, Field, Header, T } from "@/components/ui";
import { colors } from "@/lib/theme";

type Step = "email" | "code" | "password";

/** Reset a forgotten password with a code sent by email, then sign straight in. */
export default function ForgotPasswordScreen() {
  const { signIn, errors, fetchStatus } = useSignIn();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const busy = fetchStatus === "fetching";

  async function sendCode() {
    setError(null);
    const { error: e } = await signIn.create({ identifier: email.trim() });
    if (e) return setError(clerkMessage(e));
    const { error: sendErr } = await signIn.resetPasswordEmailCode.sendCode();
    if (sendErr) return setError(clerkMessage(sendErr));
    setStep("code");
  }

  async function verifyCode() {
    setError(null);
    const { error: e } = await signIn.resetPasswordEmailCode.verifyCode({ code: code.trim() });
    if (e) return setError(clerkMessage(e));
    if (signIn.status === "needs_new_password") setStep("password");
  }

  async function savePassword() {
    setError(null);
    const { error: e } = await signIn.resetPasswordEmailCode.submitPassword({ password, signOutOfOtherSessions: true });
    if (e) return setError(clerkMessage(e));
    if (signIn.status === "complete") await signIn.finalize();
    else setError("Your password is saved. Please sign in.");
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AuthScreen hero={false}>
        <Header onBack={() => (router.canGoBack() ? router.back() : router.replace("/sign-in"))} />
        <AuthTitle bold="Forgot your password?" light={step === "password" ? "Choose a new one." : "We'll email you a code."} />
        <View style={{ gap: 16, marginTop: 24 }}>
          <ErrorBanner message={error} />
          {step === "email" ? (
            <>
              <Field
                label="Email address"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
                error={errors.fields.identifier?.message}
              />
              <Button title="Send code" onPress={sendCode} loading={busy} disabled={!email.trim()} />
            </>
          ) : step === "code" ? (
            <>
              <T size={17} color={colors.zinc600}>
                Enter the 6-digit code we sent to {email.trim()}.
              </T>
              <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={6} error={errors.fields.code?.message} />
              <Button title="Continue" onPress={verifyCode} loading={busy} disabled={code.trim().length < 6} />
              <Button title="Send a new code" variant="ghost" size="md" onPress={() => signIn.resetPasswordEmailCode.sendCode()} />
            </>
          ) : (
            <>
              <Field
                label="New password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                textContentType="newPassword"
                autoComplete="new-password"
                hint="At least 8 characters."
                error={errors.fields.password?.message}
              />
              <Button title="Save and sign in" onPress={savePassword} loading={busy} disabled={password.length < 8} />
            </>
          )}
        </View>
      </AuthScreen>
    </View>
  );
}
