import { useState } from "react";
import { Pressable, View } from "react-native";
import { Link } from "expo-router";
import { useSignIn } from "@clerk/expo";
import { AuthScreen, AuthTitle, PendingKitNote, clerkMessage } from "@/components/auth";
import { SocialSignIn } from "@/components/social-sign-in";
import { Button, ErrorBanner, Field, T } from "@/components/ui";
import { colors } from "@/lib/theme";

/**
 * Email + password sign-in (same login as app.petwealth.com). A new device may be asked for a
 * code sent by email (Clerk's device check); the screen handles that step too.
 */
export default function SignInScreen() {
  const { signIn, errors, fetchStatus } = useSignIn();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = fetchStatus === "fetching";

  async function finish() {
    // Activating the session is enough: the root layout moves to the app.
    await signIn.finalize();
  }

  async function onSignIn() {
    setError(null);
    const { error: e } = await signIn.password({ emailAddress: email.trim(), password });
    if (e) return setError(clerkMessage(e));
    if (signIn.status === "complete") return finish();
    if ((signIn.status === "needs_second_factor" || signIn.status === "needs_client_trust") && signIn.supportedSecondFactors?.some((f) => f.strategy === "email_code")) {
      const { error: sendErr } = await signIn.mfa.sendEmailCode();
      if (sendErr) return setError(clerkMessage(sendErr));
      return setNeedsCode(true);
    }
    setError("We couldn't sign you in on this device. Please contact support@petwealth.com.");
  }

  async function onVerify() {
    setError(null);
    const { error: e } = await signIn.mfa.verifyEmailCode({ code: code.trim() });
    if (e) return setError(clerkMessage(e));
    if (signIn.status === "complete") return finish();
  }

  if (needsCode) {
    return (
      <AuthScreen>
        <AuthTitle bold="Check your email." light="We sent you a code." />
        <T size={18} color={colors.zinc500} style={{ marginTop: 12 }}>
          Enter the 6-digit code we sent to {email.trim()} to confirm it&apos;s you.
        </T>
        <View style={{ gap: 16, marginTop: 24 }}>
          <ErrorBanner message={error} />
          <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={6} error={errors.fields.code?.message} />
          <Button title="Continue" onPress={onVerify} loading={busy} disabled={code.trim().length < 6} />
          <Button title="Send a new code" variant="ghost" size="md" onPress={() => signIn.mfa.sendEmailCode()} />
        </View>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen>
      <AuthTitle bold="Welcome back!" light="Sign in." />
      <T size={20} color={colors.zinc500} style={{ marginTop: 12 }}>
        Check on your kits and your pet&apos;s results.
      </T>
      <PendingKitNote action="Sign in" />
      <View style={{ marginTop: 16, borderRadius: 16, backgroundColor: colors.zinc100, paddingHorizontal: 16, paddingVertical: 12 }}>
        <T size={16} color={colors.zinc700}>
          <T weight="semibold" size={16} color={colors.zinc700}>
            Used Petwealth before December 1?
          </T>{" "}
          We moved to a new app. Tap &quot;Create an account&quot; below, enter the email you used before and create a new password. Your pets, kits and results will be right here.
        </T>
      </View>
      <SocialSignIn onError={setError} />
      <View style={{ gap: 16, marginTop: 16 }}>
        <ErrorBanner message={error} />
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
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType="password" autoComplete="current-password" error={errors.fields.password?.message} />
        <Link href="/forgot-password" asChild>
          <Pressable accessibilityRole="link" hitSlop={8} style={{ alignSelf: "flex-end" }}>
            <T weight="semibold" size={15} color={colors.violet}>
              Forgot password?
            </T>
          </Pressable>
        </Link>
        <Button title="Sign in" onPress={onSignIn} loading={busy} disabled={!email.trim() || !password} />
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 4 }}>
          <T size={16} color={colors.zinc500}>
            New to Petwealth?
          </T>
          <Link href="/sign-up" asChild>
            <Pressable accessibilityRole="link" hitSlop={8}>
              <T weight="semibold" size={16} color={colors.violet}>
                Create an account
              </T>
            </Pressable>
          </Link>
        </View>
      </View>
    </AuthScreen>
  );
}
