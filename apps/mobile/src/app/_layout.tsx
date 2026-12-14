import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import { ClerkProvider } from "@clerk/expo";
import { useAuth } from "@/lib/auth";
import { tokenCache } from "@clerk/expo/token-cache";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ApiError, DEV_BYPASS, keys, useApi, type Home } from "@/lib/api";
import { usePushRegistration } from "@/lib/push";
import { colors, fontFiles } from "@/lib/theme";
import { LoadError, Loading } from "@/components/ui";
import { statusBar } from "@/lib/status-bar";

SplashScreen.preventAutoHideAsync();

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
if (!publishableKey && !DEV_BYPASS) throw new Error("Set EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY (the portal's Clerk publishable key) in apps/mobile/.env.local");

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Don't retry what won't change (signed out, not found, needs onboarding).
      retry: (count, e) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && count < 2,
    },
  },
});

export default function RootLayout() {
  const [fontsLoaded] = useFonts(fontFiles);
  if (!fontsLoaded) return null;
  const app = (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="dark" />
      <RootNavigator />
    </QueryClientProvider>
  );
  return (
    <SafeAreaProvider>
      {DEV_BYPASS && !publishableKey ? (
        app
      ) : (
        <ClerkProvider publishableKey={publishableKey!} tokenCache={tokenCache}>
          {app}
        </ClerkProvider>
      )}
    </SafeAreaProvider>
  );
}

/**
 * Who sees what: signed-out visitors get sign-in and sign-up; new customers finish account setup
 * first (like the portal's onboarding gate); everyone else gets the app.
 */
function RootNavigator() {
  const auth = useAuth();
  const { signOut } = auth;
  const isLoaded = DEV_BYPASS || auth.isLoaded;
  const isSignedIn = DEV_BYPASS || auth.isSignedIn;
  const api = useApi();
  const home = useQuery({ queryKey: keys.home, queryFn: () => api.get<Home>("home"), enabled: Boolean(isSignedIn) });
  usePushRegistration(Boolean(isSignedIn && home.data && !home.data.profile.needsOnboarding));

  const ready = isLoaded && (!isSignedIn || home.data || home.isError);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  // A signed-in login the portal won't accept (unverified email, disabled account): start over.
  useEffect(() => {
    if (home.error instanceof ApiError && home.error.status === 401) signOut();
  }, [home.error, signOut]);

  if (!isLoaded || (isSignedIn && home.isPending)) return <Loading />;
  if (isSignedIn && home.isError && !(home.error instanceof ApiError && home.error.status === 401)) {
    return <LoadError message="We couldn't load your account. Check your connection and try again." onRetry={() => home.refetch()} />;
  }

  const signedIn = Boolean(isSignedIn && home.data);
  const needsOnboarding = Boolean(home.data?.profile.needsOnboarding);

  return (
    <Stack screenOptions={{ headerShown: false, ...statusBar("dark"), contentStyle: { backgroundColor: colors.canvas } }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="sign-up" />
        <Stack.Screen name="forgot-password" />
      </Stack.Protected>
      {/*
        The app always opens at "/" (index), so index stays open to every signed-in customer and
        sends anyone still setting up their account on to onboarding. Guarding index off left no
        screen to land on: Expo Router redirected in a loop and the app crashed on launch.
      */}
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && needsOnboarding}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !needsOnboarding}>
        <Stack.Screen name="account" options={{ presentation: "modal" }} />
        <Stack.Screen name="register" />
        <Stack.Screen name="kits/confirm" options={{ animation: "fade" }} />
        <Stack.Screen name="kits/[code]/index" />
        <Stack.Screen name="kits/[code]/results" />
        <Stack.Screen name="pets/index" />
        <Stack.Screen name="pets/new" />
        <Stack.Screen name="pets/[id]" />
        <Stack.Screen name="my-information" />
        <Stack.Screen name="delete-account" />
        {/* Revenue mockups (design review only; each screen redirects home unless the flag is on). */}
        <Stack.Screen name="refer/index" />
        <Stack.Screen name="refer/invites" />
        <Stack.Screen name="plans/index" />
        <Stack.Screen name="plans/[id]" />
        <Stack.Screen name="plans/checkout" />
        <Stack.Screen name="subscription" />
        <Stack.Screen name="mockups" />
        {/* v2 redesign mockups: its own stack, flag-gated per screen. */}
        <Stack.Screen name="v2" />
      </Stack.Protected>
    </Stack>
  );
}
