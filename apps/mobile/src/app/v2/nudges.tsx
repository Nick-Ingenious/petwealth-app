import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { Stack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Heart } from "lucide-react-native";
import { T } from "@/components/ui";
import { NUDGES } from "@/components/v2/data";
import { Back, HERO_DOG, MockFlag, MockGate, MockNote, go, v2 } from "@/components/v2/ui";
import { statusBar } from "@/lib/status-bar";

/** Where tapping each notification lands, in order with NUDGES. */
const TARGETS = ["/results/kaia-oral", "/plan", "/kits/FRES-001-937", "/log?pet=miso", "/refer"];

export default function V2Nudges() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const disc = width * 0.86;

  return (
    <MockGate>
      <View style={{ flex: 1 }}>
        <Stack.Screen options={statusBar("light")} />
        <LinearGradient colors={["#24525E", "#143E4A", "#19242B"]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        {/* Lock-screen photo disc behind the clock */}
        <View style={{ position: "absolute", top: insets.top + 110, alignSelf: "center", width: disc, height: disc, borderRadius: disc / 2, overflow: "hidden", opacity: 0.55 }}>
          <Image source={HERO_DOG} style={{ flex: 1 }} contentFit="cover" contentPosition={{ left: "62%", top: "40%" }} />
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(20,62,74,0.35)" }} />
        </View>

        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: insets.bottom + 40 }}>
          <Back to="/profile" light />
          <T weight="semibold" size={20} color="#FFFFFF" style={{ marginTop: 8, textAlign: "center" }}>
            Saturday, December 12
          </T>
          <T weight="semibold" size={92} color="#FFFFFF" style={{ textAlign: "center", lineHeight: 100, letterSpacing: -2 }}>
            12:35
          </T>

          <View style={{ marginTop: Math.max(120, disc * 0.45), gap: 10 }}>
            {NUDGES.map((n, i) => (
              <Pressable key={n.title} accessibilityRole="button" onPress={() => go(TARGETS[i] ?? "")} style={{ borderRadius: 24, overflow: "hidden" }}>
                <BlurView intensity={40} tint="light" style={{ flexDirection: "row", gap: 12, padding: 14, backgroundColor: "rgba(235,240,242,0.78)" }}>
                  <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
                    <Heart size={20} color="#FFFFFF" fill="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                      <T weight="bold" size={15.5} style={{ flex: 1, lineHeight: 20 }}>
                        {n.title}
                      </T>
                      <T size={13} color="#5B6470">
                        {n.when}
                      </T>
                    </View>
                    <T size={14.5} style={{ marginTop: 2, lineHeight: 20 }}>
                      {n.body}
                    </T>
                  </View>
                </BlurView>
              </Pressable>
            ))}
          </View>

          <MockNote light>Mockup: lock-screen preview of push copy. Tap a notification to open where it lands. Nothing is sent.</MockNote>
        </ScrollView>
        <MockFlag />
      </View>
    </MockGate>
  );
}
