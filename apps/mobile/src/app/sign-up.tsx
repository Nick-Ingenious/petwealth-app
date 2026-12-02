import { useState } from "react";
import { Pressable, View } from "react-native";
import { Link } from "expo-router";
import { useSignUp } from "@clerk/expo";
import { AuthScreen, AuthTitle, PendingKitNote, clerkMessage } from "@/components/auth";
import { SocialSignIn } from "@/components/social-sign-in";
import { Button, ErrorBanner, Field, T } from "@/components/ui";
import { colors } from "@/lib/theme";

/**
 * Create a login: email + password, then the code we email to prove the address is theirs.
 * Only verified emails can claim an existing customer (e.g. one from Shopify or the old app).
 */
export default function SignUpScreen() {
  const { signUp, errors, fetchStatus } = useSignUp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = fetchStatus === "fetching";

  async function onSignUp() {
    setError(null);
    const { error: e } = await signUp.password({ emailAddress: email.trim(), password });
    if (e) return setError(clerkMessage(e));
    const { error: sendErr } = await signUp.verifications.sendEmailCode();
    if (sendErr) return setError(clerkMessage(sendErr));
    setVerifying(true);
  }

  async function onVerify() {
    setError(null);
    const { error: e } = await signUp.verifications.verifyEmailCode({ code: code.trim() });
    if (e) return setError(clerkMessage(e));
    // Activating the session is enough: the root layout moves on to account setup.
    if (signUp.status === "complete") await signUp.finalize();
    else setError("We couldn't finish creating your account. Please try again.");
  }

  if (verifying) {
    return (
      <AuthScreen>
        <AuthTitle bold="Check your email." light="We sent you a code." />
        <T size={18} color={colors.zinc500} style={{ marginTop: 12 }}>
          Enter the 6-digit code we sent to {email.trim()}.
        </T>
        <View style={{ gap: 16, marginTop: 24 }}>
          <ErrorBanner message={error} />
          <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={6} error={errors.fields.code?.message} />
          <Button title="Continue" onPress={onVerify} loading={busy} disabled={code.trim().length < 6} />
          <Button title="Send a new code" variant="ghost" size="md" onPress={() => signUp.verifications.sendEmailCode()} />
        </View>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen>
      <AuthTitle bold="Welcome!" light="Register your kit." />
      <T size={20} color={colors.zinc500} style={{ marginTop: 12 }}>
        Activate your Petwealth kit in under 2 minutes.
      </T>
      <PendingKitNote action="Create an account" />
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
          error={errors.fields.emailAddress?.message}
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          textContentType="newPassword"
          autoComplete="new-password"
          hint="At least 8 characters."
          error={errors.fields.password?.message}
        />
        <Button title="Continue" onPress={onSignUp} loading={busy} disabled={!email.trim() || password.length < 8} />
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 4 }}>
          <T size={16} color={colors.zinc500}>
            Already have an account?
          </T>
          <Link href="/sign-in" asChild>
            <Pressable accessibilityRole="link" hitSlop={8}>
              <T weight="semibold" size={16} color={colors.violet}>
                Sign in
              </T>
            </Pressable>
          </Link>
        </View>
      </View>
    </AuthScreen>
  );
}
