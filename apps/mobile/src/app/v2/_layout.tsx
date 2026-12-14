import { Stack } from "expo-router";
import { statusBar } from "@/lib/status-bar";

/**
 * v2 redesign mockups (design review only; each screen redirects home unless the mockups flag is
 * on). The five tabs swap in place with no animation; everything else pushes as usual.
 */
export default function V2Layout() {
  return (
    <Stack screenOptions={{ headerShown: false, ...statusBar("dark"), contentStyle: { backgroundColor: "#F8F2EA" } }}>
      <Stack.Screen name="index" options={{ animation: "none" }} />
      <Stack.Screen name="results/index" options={{ animation: "none" }} />
      <Stack.Screen name="plan" options={{ animation: "none" }} />
      <Stack.Screen name="ask" options={{ animation: "none" }} />
      <Stack.Screen name="profile" options={{ animation: "none" }} />
    </Stack>
  );
}
