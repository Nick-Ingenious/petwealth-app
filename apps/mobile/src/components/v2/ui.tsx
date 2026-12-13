import type { ReactNode } from "react";
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowRight, ChevronLeft, FileText, Home, ScanLine, User, type LucideIcon } from "lucide-react-native";
import { V2_CT, V2_STATUS, v2BarSegments, v2CtPosition, type V2ResultSummary } from "@petwealth/domain";
import { AuthedImage, Display as BaseDisplay, T } from "@/components/ui";
import { keys, useApi, type Home as HomeData, type V2Pet } from "@/lib/api";

/**
 * v2 customer app: shared mobile pieces, mirroring the web kit at apps/portal/src/components/v2/ui.tsx.
 * Behind the APP_V2 flag on the portal. Tokens: stone #F8F2EA canvas, slate #19242B type, teal
 * #0E4655 primary, dark surface slate to deep teal, lilac #CAB3FF accent, Creolia for one display
 * moment per screen.
 */

export const v2 = {
  canvas: "#F8F2EA",
  ink: "#19242B",
  body: "#4A5565",
  teal: "#0E4655",
  lilac: "#CAB3FF",
  lilacSoft: "#E9DFFF",
  line: "rgba(25,36,43,0.07)",
  ringLine: "rgba(25,36,43,0.10)",
} as const;

export const darkGradient = ["#19242B", "#143E4A"] as const;

export const softShadow: ViewStyle = {
  shadowColor: "#19242B",
  shadowOpacity: 0.06,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 8 },
  elevation: 2,
};

export const PAWP_URL = "https://app.pawp.com/partner/petwealth/otp/";
export const SHOP_URL = "https://petwealth.com/collections/all";

/** Every v2 route lives under /v2. */
export const href = (path = "") => `/v2${path}` as Href;
export const go = (path = "") => router.push(href(path));

// ── Flag ────────────────────────────────────────────────────────────────

/**
 * The v2 screens are for staff and invited testers only (the portal's APP_V2 flag, sent with GET
 * home). Anyone else who lands here by a link goes back to today's app.
 */
export function useAppV2(): boolean | undefined {
  const api = useApi();
  const home = useQuery({ queryKey: keys.home, queryFn: () => api.get<HomeData>("home") });
  return home.data ? Boolean(home.data.features?.appV2) : undefined;
}

export function V2Gate({ children }: { children: ReactNode }) {
  const allowed = useAppV2();
  if (allowed === false) return <Redirect href="/" />;
  return <>{children}</>;
}

// ── Frame ───────────────────────────────────────────────────────────────

export type Tab = "home" | "results" | "account";

/** Plan and Ask come in later slices; Account opens the live account menu for now. */
const TABS: { id: Tab; label: string; to: Href; Icon: LucideIcon }[] = [
  { id: "home", label: "Home", to: href(), Icon: Home },
  { id: "results", label: "Results", to: href("/results"), Icon: FileText },
  { id: "account", label: "Account", to: "/account", Icon: User },
];

/** Space a scrolling tab screen leaves at the bottom so the floating tab bar never covers content. */
export const TAB_CLEARANCE = 112;

/** Floating white pill with the destinations. */
export function TabBar({ tab }: { tab: Tab }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, bottom: Math.max(insets.bottom, 12) }}>
      <View
        accessibilityRole="tablist"
        style={{ flexDirection: "row", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.96)", padding: 6, ...softShadow, shadowOpacity: 0.16, shadowRadius: 30, shadowOffset: { width: 0, height: 10 }, elevation: 8 }}
      >
        {TABS.map(({ id, label, to, Icon }) => {
          const on = id === tab;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={label}
              onPress={() => (on ? undefined : id === "account" ? router.push(to) : router.replace(to))}
              style={{ flex: 1, alignItems: "center", gap: 2, borderRadius: 999, paddingVertical: 8, backgroundColor: on ? "rgba(14,70,85,0.10)" : "transparent" }}
            >
              <Icon size={22} strokeWidth={1.7} color={on ? v2.teal : v2.body} />
              <T weight={on ? "bold" : "regular"} size={11.5} color={on ? v2.teal : v2.body} style={{ lineHeight: 15 }}>
                {label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Small top flag so testers know this is the preview, and can get back to today's app. */
export function PreviewFlag() {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, top: insets.top + 2, alignItems: "center" }}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="New app preview. Switch back to the current app"
        onPress={() => router.replace("/")}
        style={{ borderRadius: 999, backgroundColor: v2.lilac, paddingHorizontal: 12, paddingVertical: 4, ...softShadow }}
      >
        <T weight="bold" size={10.5} style={{ letterSpacing: 0.9, textTransform: "uppercase", lineHeight: 14 }}>
          New app preview · Switch back
        </T>
      </Pressable>
    </View>
  );
}

/**
 * A v2 page: scrolling content on the stone canvas, the preview flag, and the tab bar when `tab` is
 * set. `bleed` drops the side padding and the top inset for dark or photo headers.
 */
export function Page({
  children,
  tab,
  bleed,
  refreshing,
  onRefresh,
}: {
  children: ReactNode;
  tab?: Tab;
  bleed?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const bottom = tab ? TAB_CLEARANCE + insets.bottom : insets.bottom + 40;
  return (
    <View style={{ flex: 1, backgroundColor: v2.canvas }}>
      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={bleed ? { paddingBottom: bottom } : { paddingTop: insets.top + 36, paddingHorizontal: 20, paddingBottom: bottom }}
        refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={bleed ? "#FFFFFF" : v2.ink} /> : undefined}
      >
        {children}
      </ScrollView>
      {tab ? <TabBar tab={tab} /> : null}
      <PreviewFlag />
    </View>
  );
}

export function PageLoading() {
  return (
    <View style={{ flex: 1, backgroundColor: v2.canvas, alignItems: "center", justifyContent: "center" }}>
      <ActivityIndicator color={v2.ink} />
    </View>
  );
}

/** Round back button: white on the canvas, outlined on dark backgrounds. */
export function Back({ to, light, label = "Back" }: { to?: string; light?: boolean; label?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(href(to ?? "")))}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: light ? "rgba(255,255,255,0.4)" : v2.ringLine,
        backgroundColor: light ? "transparent" : "#FFFFFF",
      }}
    >
      <ChevronLeft size={22} color={light ? "#FFFFFF" : v2.ink} />
    </Pressable>
  );
}

// ── Type ────────────────────────────────────────────────────────────────

export function Eyebrow({ children, light, style }: { children: ReactNode; light?: boolean; style?: StyleProp<TextStyle> }) {
  return (
    <T weight="bold" size={12.5} color={light ? "rgba(255,255,255,0.75)" : v2.body} style={[{ letterSpacing: 1.5, textTransform: "uppercase", lineHeight: 17 }, style]}>
      {children}
    </T>
  );
}

/** The one Creolia moment on a screen. */
export function Display({ children, size = 44, color, style, ...rest }: Omit<TextProps, "style"> & { children: ReactNode; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  return (
    <BaseDisplay {...rest} size={size} color={color ?? v2.ink} style={[{ lineHeight: Math.round(size * 1.04) }, style]}>
      {children}
    </BaseDisplay>
  );
}

export function SectionTitle({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      <T weight="bold" size={19} accessibilityRole="header" style={{ letterSpacing: -0.2 }}>
        {children}
      </T>
    </View>
  );
}

// ── Surfaces ────────────────────────────────────────────────────────────

export function Card({ children, style, onPress, label }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string }) {
  const base: ViewStyle = { borderRadius: 28, padding: 20, backgroundColor: "#FFFFFF", ...softShadow };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [base, style, { opacity: pressed ? 0.9 : 1 }]}>
      {children}
    </Pressable>
  );
}

/** Full-width teal pill with a round white arrow. */
export function NextPill({ children, onPress, busy }: { children: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 999, backgroundColor: v2.teal, paddingVertical: 8, paddingLeft: 24, paddingRight: 8, opacity: pressed || busy ? 0.85 : 1 })}
    >
      <T weight="semibold" size={16} color="#FFFFFF" style={{ flex: 1 }}>
        {children}
      </T>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" }}>
        {busy ? <ActivityIndicator color={v2.teal} /> : <ArrowRight size={20} color={v2.teal} />}
      </View>
    </Pressable>
  );
}

/** White outlined pill for a secondary action. */
export function GhostButton({ children, onPress, icon }: { children: string; onPress: () => void; icon?: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 999, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: v2.ringLine, paddingHorizontal: 24, opacity: pressed ? 0.85 : 1 })}
    >
      {icon}
      <T weight="semibold" size={16}>
        {children}
      </T>
    </Pressable>
  );
}

/** A row card with a teal icon dot, title, line and arrow (kit waiting, register a kit). */
export function RowCard({ Icon, title, body, onPress }: { Icon: LucideIcon; title: string; body: string; onPress: () => void }) {
  return (
    <Card onPress={onPress} label={title} style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
        <Icon size={22} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1 }}>
        <T weight="bold" size={16}>
          {title}
        </T>
        <T size={14} color={v2.body}>
          {body}
        </T>
      </View>
      <ArrowRight size={20} color={v2.body} />
    </Card>
  );
}

export function RegisterCard() {
  return <RowCard Icon={ScanLine} title="Got a kit? Register it" body="Scan the QR code on the tube to link it to your pet." onPress={() => router.push("/register")} />;
}

/** "Test something new": the way to buy another test, on the store, until purchasing moves in-app. */
export function ShopCard({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="Test something new"
      onPress={() => void Linking.openURL(SHOP_URL)}
      style={[{ flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 28, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(25,36,43,0.2)", padding: 20 }, style]}
    >
      <View style={{ flex: 1 }}>
        <T weight="bold" size={16}>
          Test something new
        </T>
        <T size={14} color={v2.body}>
          Fecal, oral or respiratory, on its own. No membership needed.
        </T>
      </View>
      <ArrowRight size={20} color={v2.body} />
    </Pressable>
  );
}

const PAWP_ART = require("../../../assets/report/pawp-phone.png");

/** Pawp tele-vet card, as in the live app: the Ask a Vet artwork on the lilac gradient. */
export function PawpCard({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <LinearGradient colors={["#EAC8F4", "#EAC8F4", "#DEDCFC"]} locations={[0, 0.6, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={[{ borderRadius: 28, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24, alignItems: "center" }, style]}>
      <Image source={PAWP_ART} style={{ width: "100%", maxWidth: 320, aspectRatio: 599 / 399 }} contentFit="contain" accessibilityLabel="Pawp: ask a vet" />
      <T weight="bold" size={24} color="#2B2570" style={{ marginTop: 12, textAlign: "center", lineHeight: 29 }}>
        Join Pawp. Ask an online vet anything, 24/7.
      </T>
      <Pressable
        accessibilityRole="link"
        onPress={() => void Linking.openURL(PAWP_URL)}
        style={({ pressed }) => ({ marginTop: 20, minHeight: 52, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, backgroundColor: pressed ? "#4A3CC4" : "#5546D6", paddingHorizontal: 28 })}
      >
        <T weight="semibold" size={16} color="#FFFFFF">
          Ask a Vet Anything
        </T>
        <ArrowRight size={20} color="#FFFFFF" />
      </Pressable>
    </LinearGradient>
  );
}

// ── Results ─────────────────────────────────────────────────────────────

/** Proportional findings bar: green for clear, one orange pill per finding, grey while waiting. */
export function FindingsBar({ result, style }: { result: V2ResultSummary; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: "row", gap: 6 }, style]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {v2BarSegments(result).map((s, i) => (
        <View key={i} style={{ height: 8, borderRadius: 999, backgroundColor: s.color, flexGrow: s.flex, flexBasis: 0 }} />
      ))}
    </View>
  );
}

export function StatusDot({ color, size = 10 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}

export const resultColor = (r: V2ResultSummary) => (r.status === "processing" ? V2_STATUS.pending : r.detected ? V2_STATUS.detected : V2_STATUS.clear);

/**
 * How much was found, on the lab's Ct scale (15, a high load, to 40, nothing found), with our
 * detection cutoff marked. No named load bands: those need the lab's sign-off first.
 */
export function AmountFound({ ct }: { ct: number | null }) {
  const at = v2CtPosition(ct);
  const cutoff = v2CtPosition(V2_CT.cutoff);
  return (
    <View style={{ marginTop: 16, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: "rgba(25,36,43,0.08)" }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <T weight="bold" size={12} color={v2.body} style={{ letterSpacing: 1.4, textTransform: "uppercase" }}>
          Amount found
        </T>
        <T size={13} color={v2.body}>
          Lab Ct value:{" "}
          <T weight="bold" size={13}>
            {(ct ?? V2_CT.max).toFixed(1)}
          </T>
        </T>
      </View>
      <View style={{ marginTop: 20, height: 24, justifyContent: "center" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <LinearGradient colors={["#4F9F66", "#E9C25B", "#DF5F4E"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 10, borderRadius: 999 }} />
        <View style={{ position: "absolute", left: `${cutoff * 100}%`, top: 3, width: 2, height: 18, backgroundColor: "rgba(25,36,43,0.4)" }} />
        <View
          style={{
            position: "absolute",
            left: `${at * 100}%`,
            marginLeft: -12,
            width: 24,
            height: 24,
            borderRadius: 12,
            borderWidth: 3,
            borderColor: "#FFFFFF",
            backgroundColor: v2.ink,
            shadowColor: v2.ink,
            shadowOpacity: 0.25,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 2 },
            elevation: 3,
          }}
        />
      </View>
      <View style={{ marginTop: 12, flexDirection: "row", justifyContent: "space-between" }}>
        <T size={12.5} color={v2.body}>
          None found
        </T>
        <T size={12.5} color={v2.body}>
          More found
        </T>
      </View>
      <T size={12.5} color={v2.body} style={{ marginTop: 8, lineHeight: 18 }}>
        Lower Ct means more was found. The line marks our detection cutoff ({V2_CT.cutoff}).
      </T>
    </View>
  );
}

// ── Pets ────────────────────────────────────────────────────────────────

/** A pet's own photo filling its (relative) parent; otherwise the deep teal to ink wash. */
export function HeroBackdrop({ pet }: { pet: V2Pet }) {
  if (pet.ownPhoto && pet.photoUrl) {
    return (
      <>
        <AuthedImage path={pet.photoUrl} style={StyleSheet.absoluteFill} accessibilityLabel={pet.name} />
        <LinearGradient colors={["rgba(25,36,43,0.35)", "rgba(25,36,43,0)", "rgba(25,36,43,0.55)"]} locations={[0, 0.4, 1]} style={StyleSheet.absoluteFill} />
      </>
    );
  }
  return <LinearGradient colors={["#2C6A78", "#0E4655", "#19242B"]} locations={[0, 0.45, 1]} start={{ x: 1, y: 0 }} end={{ x: 0.2, y: 1 }} style={StyleSheet.absoluteFill} />;
}

/** Round pet photo (own photo or breed picture), or a lilac initial when there is none. */
export function Avatar({ pet, size = 56 }: { pet: Pick<V2Pet, "name" | "photoUrl">; size?: number }) {
  return (
    <LinearGradient colors={[v2.lilacSoft, v2.lilac]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
      {pet.photoUrl ? (
        <AuthedImage path={pet.photoUrl} style={StyleSheet.absoluteFill} />
      ) : (
        <BaseDisplay size={size * 0.42} accessibilityRole="none">
          {pet.name.slice(0, 1).toUpperCase()}
        </BaseDisplay>
      )}
    </LinearGradient>
  );
}
