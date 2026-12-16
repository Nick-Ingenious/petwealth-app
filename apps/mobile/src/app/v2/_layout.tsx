import { Stack } from "expo-router";
import { V2Gate } from "@/components/v2/ui";

/**
 * v2 customer app preview (Home, Results, Plan, Account, Kits, Membership, Shop), for staff and invited testers only: the portal's
 * APP_V2 flag decides, and anyone else is sent back to today's app. Home and Results swap in place.
 */
export default function V2Layout() {
  return (
    <V2Gate>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#F8F2EA" } }}>
        <Stack.Screen name="index" options={{ animation: "none", statusBarStyle: "light" }} />
        <Stack.Screen name="results/index" options={{ animation: "none", statusBarStyle: "dark" }} />
        <Stack.Screen name="plan/index" options={{ animation: "none", statusBarStyle: "light" }} />
        <Stack.Screen name="plan/log" options={{ statusBarStyle: "light" }} />
        <Stack.Screen name="account" options={{ animation: "none", statusBarStyle: "dark" }} />
        <Stack.Screen name="results/[code]" options={{ statusBarStyle: "light" }} />
        <Stack.Screen name="kits/[code]" options={{ statusBarStyle: "dark" }} />
        <Stack.Screen name="membership/index" options={{ statusBarStyle: "dark" }} />
        <Stack.Screen name="membership/manage" options={{ statusBarStyle: "dark" }} />
        <Stack.Screen name="shop" options={{ animation: "none", statusBarStyle: "dark" }} />
        <Stack.Screen name="notifications" options={{ statusBarStyle: "dark" }} />
      </Stack>
    </V2Gate>
  );
}
