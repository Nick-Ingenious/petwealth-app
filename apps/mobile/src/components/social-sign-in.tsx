import { useEffect, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import Svg, { Path } from "react-native-svg";
import { useSSO } from "@clerk/expo";
import { useSignInWithApple } from "@clerk/expo/apple";
import { colors } from "@/lib/theme";
import { clerkMessage } from "./auth";
import { T } from "./ui";

// Closes the sign-in browser when Google sends the customer back to the app (Android).
WebBrowser.maybeCompleteAuthSession();

/** Where Google returns after sign-in. Allowlisted in Clerk (Native applications). */
const SSO_REDIRECT = AuthSession.makeRedirectUri({ scheme: "petwealth", path: "sso-callback" });

/** Google's "G" mark, drawn to Google's brand guidelines for sign-in buttons. */
function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48" accessibilityElementsHidden importantForAccessibility="no">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

/**
 * Continue with Apple (iOS, Apple's own button) and Continue with Google, above the email form.
 * Same Clerk logins as the website: someone who signed up there with Google signs in here with Google.
 * New people go on to account setup like an email sign-up.
 */
export function SocialSignIn({ onError }: { onError: (message: string | null) => void }) {
  const { startAppleAuthenticationFlow } = useSignInWithApple();
  const { startSSOFlow } = useSSO();
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [busy, setBusy] = useState<"apple" | "google" | null>(null);

  useEffect(() => {
    if (Platform.OS === "ios") AppleAuthentication.isAvailableAsync().then(setAppleAvailable).catch(() => setAppleAvailable(false));
  }, []);

  async function run(provider: "apple" | "google") {
    onError(null);
    setBusy(provider);
    try {
      let createdSessionId: string | null;
      let setActive: ((params: { session: string }) => Promise<void>) | undefined;
      if (provider === "apple") {
        ({ createdSessionId, setActive } = await startAppleAuthenticationFlow());
      } else {
        const google = await startSSOFlow({ strategy: "oauth_google", redirectUrl: SSO_REDIRECT });
        // Closed the Google window: nothing to say.
        if (google.authSessionResult && google.authSessionResult.type !== "success") return;
        ({ createdSessionId, setActive } = google);
      }
      // Activating the session is enough: the root layout moves on to the app (or account setup).
      if (createdSessionId && setActive) await setActive({ session: createdSessionId });
      else onError("We couldn't finish signing you in. Please try again, or use your email and password.");
    } catch (e) {
      const code = (e as { code?: string })?.code;
      // The customer cancelled Apple's sheet.
      if (code !== "ERR_REQUEST_CANCELED" && code !== "ERR_CANCELED") onError(clerkMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: 12, marginTop: 28 }}>
      {appleAvailable ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={28}
          style={{ height: 56, width: "100%", opacity: busy ? 0.5 : 1 }}
          onPress={() => (busy ? undefined : run("apple"))}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Continue with Google"
        accessibilityState={{ busy: busy === "google", disabled: Boolean(busy) }}
        onPress={busy ? undefined : () => run("google")}
        style={({ pressed }) => ({
          height: 56,
          borderRadius: 28,
          borderWidth: 1,
          borderColor: colors.zinc200,
          backgroundColor: colors.paper,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          opacity: busy ? 0.5 : pressed ? 0.85 : 1,
        })}
      >
        <GoogleMark />
        <T weight="semibold" size={17}>
          Continue with Google
        </T>
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ flex: 1, height: 1, backgroundColor: colors.zinc200 }} />
        <T size={14} color={colors.zinc500}>
          or with email
        </T>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.zinc200 }} />
      </View>
    </View>
  );
}
