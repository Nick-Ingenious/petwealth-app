import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, View, type LayoutChangeEvent } from "react-native";
import { Image } from "expo-image";
import { usePendingKit } from "@/lib/pending-kit";
import { colors, fonts } from "@/lib/theme";
import { Screen, T } from "./ui";

/** On sign-in and sign-up after scanning a kit with the camera: the kit is waiting for them. */
export function PendingKitNote({ action }: { action: string }) {
  const code = usePendingKit();
  if (!code) return null;
  return (
    <View style={{ marginTop: 16, borderRadius: 16, backgroundColor: colors.lilac100, paddingHorizontal: 16, paddingVertical: 12 }}>
      <T size={16} color={colors.zinc700}>
        {action} to activate kit{" "}
        <T weight="semibold" size={16} color={colors.ink}>
          {code}
        </T>
        . We&apos;ll take you straight to it.
      </T>
    </View>
  );
}

/** Clerk's error for one field (or the form), already in plain words. */
export function clerkMessage(error: unknown): string | null {
  if (!error) return null;
  const e = error as { longMessage?: string; message?: string; errors?: { longMessage?: string; message?: string }[] };
  return e.errors?.[0]?.longMessage ?? e.errors?.[0]?.message ?? e.longMessage ?? e.message ?? "Something went wrong. Please try again.";
}

/**
 * Sign-in hero from the portal: the dog render with sample result cards placed over the
 * placeholders baked into the image (positions in % of the 915x664 image). Counts follow the
 * brand facts: Dog Fecal tests 28 pathogens.
 */
export function HeroDog() {
  const [w, setW] = useState(0);
  const u = w / 100; // 1% of the width, like the portal's cqw units
  const card = { position: "absolute" as const, borderRadius: 2.4 * u, backgroundColor: "#EEEBE7" };
  const text = (size: number, weight: "regular" | "medium" = "medium") => ({ fontFamily: fonts[weight], fontSize: size * u, lineHeight: size * u * 1.1, color: "#24163F" });
  const Pill = () => (
    <View style={{ borderRadius: 999, backgroundColor: colors.lilac, paddingHorizontal: 1.3 * u, paddingVertical: 0.3 * u }}>
      <T style={text(1.9, "regular")}>Clear</T>
    </View>
  );
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ width: "100%", maxWidth: 384, aspectRatio: 915 / 664, alignSelf: "center" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image source={require("../../assets/brand/hero-dog.webp")} style={{ width: "100%", height: "100%" }} contentFit="contain" />
      {w ? (
        <>
          <View style={[card, { left: "13.3%", top: "11.8%", width: "22.3%", height: "19.2%", padding: 2.4 * u, justifyContent: "space-between" }]}>
            <T style={text(3.2)}>Stewart</T>
            <T style={text(1.8, "regular")}>Weimaraner</T>
          </View>
          <View style={[card, { left: "0%", top: "65.4%", width: "36.6%", height: "19.2%", padding: 2.2 * u, justifyContent: "space-between" }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
              <T style={text(3)}>0 of 28</T>
              <Pill />
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
              <T style={text(3.2)}>Fecal</T>
              <T style={text(1.7, "regular")}>Pathogens found</T>
            </View>
          </View>
          <View style={[card, { left: "69.2%", top: "51%", width: "30.8%", height: "19.2%", padding: 2.2 * u, justifyContent: "space-between" }]}>
            <View style={{ alignSelf: "flex-end" }}>
              <Pill />
            </View>
            <T style={text(3.2)}>Respiratory</T>
          </View>
        </>
      ) : null}
    </View>
  );
}

/** "Welcome back! Sign in." style headline: bold lead, light rest. */
export function AuthTitle({ bold, light }: { bold: string; light: string }) {
  return (
    <T accessibilityRole="header" weight="light" size={34} style={{ marginTop: 24, lineHeight: 40, letterSpacing: -0.5 }}>
      <T weight="bold" size={34} style={{ lineHeight: 40 }}>
        {bold}
      </T>{" "}
      {light}
    </T>
  );
}

export function AuthScreen({ children, hero = true }: { children: ReactNode; hero?: boolean }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen contentStyle={{ paddingTop: 16 }}>
        {hero ? <HeroDog /> : null}
        {children}
      </Screen>
    </KeyboardAvoidingView>
  );
}
