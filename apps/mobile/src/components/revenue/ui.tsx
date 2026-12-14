import type { ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, router, type Href } from "expo-router";
import { ArrowRight, CalendarCheck, Check, ClipboardList, LineChart, Stethoscope, Tag, type LucideIcon } from "lucide-react-native";
import { Display, T } from "@/components/ui";
import { REVENUE_MOCKUPS } from "@/lib/mockups";
import { colors, shadow } from "@/lib/theme";
import { MEMBERSHIP, type BenefitIcon } from "./data";

/** Send the user home if the mockup flag is off (deep links, stale routes). */
export function MockGate({ children }: { children: ReactNode }) {
  if (!REVENUE_MOCKUPS) return <Redirect href="/" />;
  return <>{children}</>;
}

/** An amount that isn't decided yet, highlighted so reviewers can't mistake it for a real number. */
export function Ph({ size = 15 }: { size?: number }) {
  return (
    <T weight="semibold" size={size} color="#6B4E12" style={{ backgroundColor: "#FDF3D0" }}>
      {" $XX "}
    </T>
  );
}

/** Thin bar on every mockup screen so nobody mistakes it for a live screen. */
export function MockBanner() {
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push("/mockups" as Href)} style={{ backgroundColor: colors.ink, paddingVertical: 8, paddingHorizontal: 16 }}>
      <T weight="medium" size={12} color={colors.lilac} style={{ textAlign: "center" }}>
        Design mockup, not live. Nothing is saved or charged. All screens ›
      </T>
    </Pressable>
  );
}

/** Small uppercase label with a short drawn rule before it. */
export function Eyebrow({ children, light }: { children: string; light?: boolean }) {
  const c = light ? "rgba(255,255,255,0.7)" : colors.muted;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={{ width: 24, height: 1, backgroundColor: c }} />
      <T weight="bold" size={11} color={c} style={{ letterSpacing: 1.3, textTransform: "uppercase" }}>
        {children}
      </T>
    </View>
  );
}

/** Lilac check circle with a dark tick, one benefit per line. */
export function CheckList({ items }: { items: string[] }) {
  return (
    <View style={{ gap: 10 }}>
      {items.map((item) => (
        <View key={item} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
          <View style={{ marginTop: 1, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.lilac, alignItems: "center", justifyContent: "center" }}>
            <Check size={12} color={colors.ink} strokeWidth={3} />
          </View>
          <T size={14.5} style={{ flex: 1 }}>
            {item}
          </T>
        </View>
      ))}
    </View>
  );
}

const TONE = {
  neutral: { bg: "#F1F5F9", fg: "#334155" },
  lilac: { bg: colors.lilac100, fg: colors.violet },
  amber: { bg: "#FFF7ED", fg: "#C2410C" },
  green: { bg: colors.successBg, fg: colors.success },
  muted: { bg: "#F1F5F9", fg: "#64748B" },
} as const;

export function Chip({ tone, label }: { tone: keyof typeof TONE; label: string }) {
  return (
    <View style={{ borderRadius: 7, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: TONE[tone].bg }}>
      <T weight="bold" size={11} color={TONE[tone].fg}>
        {label}
      </T>
    </View>
  );
}

/** White rounded card with the app's soft shadow. */
export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ backgroundColor: colors.paper, borderRadius: 24, padding: 20, ...shadow.card }, style]}>{children}</View>;
}

/** Full-width pill button that hugs nothing: icon after the label. */
export function Pill({ label, onPress, bg = colors.ink, fg = "#FFFFFF", disabled }: { label: string; onPress?: () => void; bg?: string; fg?: string; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => ({ height: 48, borderRadius: 999, backgroundColor: bg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 })}
    >
      <T weight="semibold" size={15} color={fg}>
        {label}
      </T>
      <ArrowRight size={16} color={fg} />
    </Pressable>
  );
}

export const darkGradient = ["#19242B", "#143E4A"] as const;

/** Refer-a-friend card: home recommendations and the results screen. */
export function ReferCard({ variant = "home" }: { variant?: "home" | "results" }) {
  return (
    <LinearGradient colors={darkGradient} style={{ borderRadius: 25, padding: 20 }}>
      <Eyebrow light>Refer a friend</Eyebrow>
      <Display size={25} color="#FFFFFF" style={{ marginTop: 8 }}>
        {variant === "results" ? "Know a pet parent who'd want answers too? " : "Give 20%. "}
        <Display size={25} color={colors.lilac} style={{ fontStyle: "italic" }}>
          {variant === "results" ? "Give 20%, get 20%." : "Get 20%."}
        </Display>
      </Display>
      <T size={14} color="rgba(255,255,255,0.8)" style={{ marginTop: 8 }}>
        Your friend gets 20% off their first order. You get 20% off your next one.
      </T>
      <View style={{ marginTop: 16 }}>
        <Pill label="Invite friends" bg="#FFFFFF" fg={colors.ink} onPress={() => router.push("/refer" as Href)} />
      </View>
    </LinearGradient>
  );
}

/** Membership card: home recommendations and the results screen. */
export function PlanCard({ variant = "home", panel }: { variant?: "home" | "results"; panel?: string }) {
  return (
    <View style={{ borderRadius: 25, padding: 20, backgroundColor: colors.stone }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}>
          <Eyebrow>{MEMBERSHIP.name}</Eyebrow>
          <Display size={23} style={{ marginTop: 8 }}>
            {variant === "results" ? "Make prevention a routine." : MEMBERSHIP.headline}
          </Display>
        </View>
        <Image source={require("../../../assets/home/explore-box.png")} style={{ width: 84, height: 56 }} contentFit="contain" />
      </View>
      <T size={14} color={colors.body} style={{ marginTop: 8 }}>
        {variant === "results"
          ? "See how this result changes over time. Members get regular health checks, a timeline of every result and clear next steps."
          : "Regular at-home health checks, a timeline of every result and clear next steps, in one membership."}
      </T>
      <View style={{ marginTop: 16, alignSelf: "stretch", paddingHorizontal: 40 }}>
        <Pill label="Explore membership" onPress={() => router.push((panel ? `/plans?test=${panel}` : "/plans") as Href)} />
      </View>
    </View>
  );
}

const BENEFIT_ICON: Record<BenefitIcon, LucideIcon> = { schedule: CalendarCheck, timeline: LineChart, plan: ClipboardList, vet: Stethoscope, price: Tag };

/** What every membership includes, as icon rows. `compact` drops the body lines. */
export function MemberBenefits({ compact, light }: { compact?: boolean; light?: boolean }) {
  return (
    <View style={{ gap: 16 }}>
      {MEMBERSHIP.benefits.map((b) => {
        const Icon = BENEFIT_ICON[b.icon];
        return (
          <View key={b.title} style={{ flexDirection: "row", gap: 12, alignItems: compact ? "center" : "flex-start" }}>
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: light ? "rgba(255,255,255,0.1)" : "#F2ECFF" }}
            >
              <Icon size={20} color={light ? colors.lilac : "#5B3FA8"} />
            </View>
            <View style={{ flex: 1, paddingTop: compact ? 0 : 2 }}>
              <T weight="semibold" size={15} color={light ? "#FFFFFF" : colors.ink}>
                {b.title}
              </T>
              {compact ? null : (
                <T size={13.5} color={light ? "rgba(255,255,255,0.7)" : colors.body}>
                  {b.body}
                </T>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** "Tuffy's health." for one pet, "your pet's health." otherwise. */
function healthOf(petName?: string | null) {
  return petName ? `${petName}’s health.` : "your pet’s health.";
}

/** Home carousel slide, right after the tests slide. Light background, like the Explore slide. */
export function MembershipSlide({ width, petName }: { width: number; petName?: string | null }) {
  return (
    <View style={{ width, height: "100%", alignItems: "center", justifyContent: "center", backgroundColor: colors.stone, paddingHorizontal: 24, paddingTop: 56, paddingBottom: 80 }}>
      <Image source={require("../../../assets/home/explore-box.png")} style={{ height: 144, width: "100%" }} contentFit="contain" />
      <View style={{ marginTop: 12 }}>
        <Eyebrow>{MEMBERSHIP.name}</Eyebrow>
      </View>
      <Display size={28} style={{ marginTop: 8, textAlign: "center" }}>
        {"Stay ahead of "}
        <Display size={28} color={colors.teal} style={{ fontStyle: "italic" }}>
          {healthOf(petName)}
        </Display>
      </Display>
      <T size={14} color="#4B5563" style={{ marginTop: 8, maxWidth: 330, textAlign: "center", lineHeight: 21 }}>
        Regular at-home health checks, a timeline of every result and clear next steps, in one membership.
      </T>
      <View style={{ marginTop: 16, alignSelf: "stretch", paddingHorizontal: 40 }}>
        <Pill label="Explore membership" onPress={() => router.push("/plans" as Href)} />
      </View>
    </View>
  );
}

/** Home carousel slide: the referral offer on the dark brand gradient. */
export function ReferSlide({ width }: { width: number }) {
  return (
    <LinearGradient colors={darkGradient} style={{ width, height: "100%", alignItems: "center", justifyContent: "center", paddingHorizontal: 24, paddingTop: 56, paddingBottom: 80 }}>
      <Eyebrow light>Refer a friend</Eyebrow>
      <Display size={40} color="#FFFFFF" style={{ marginTop: 12, textAlign: "center", lineHeight: 44 }}>
        {"Give 20%.\n"}
        <Display size={40} color={colors.lilac} style={{ fontStyle: "italic", lineHeight: 44 }}>
          Get 20%.
        </Display>
      </Display>
      <T size={14} color="rgba(255,255,255,0.8)" style={{ marginTop: 12, maxWidth: 320, textAlign: "center", lineHeight: 21 }}>
        {"Know a pet parent who'd want answers too? Your friend gets 20% off their first order. You get 20% off your next one."}
      </T>
      <View style={{ marginTop: 20, alignSelf: "stretch", paddingHorizontal: 40 }}>
        <Pill label="Invite friends" bg="#FFFFFF" fg={colors.ink} onPress={() => router.push("/refer" as Href)} />
      </View>
    </LinearGradient>
  );
}

/** Slim membership prompt at the top of the tests list, so the offer is visible without swiping. */
export function MembershipStrip() {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${MEMBERSHIP.name}: make prevention a routine`}
      onPress={() => router.push("/plans" as Href)}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, backgroundColor: colors.stone, paddingVertical: 12, paddingLeft: 16, paddingRight: 12 }}
    >
      <Image source={require("../../../assets/home/explore-box.png")} style={{ height: 40, width: 60 }} contentFit="contain" />
      <View style={{ flex: 1 }}>
        <T weight="bold" size={11} color="#6F6A64" style={{ letterSpacing: 1.1, textTransform: "uppercase" }}>
          {MEMBERSHIP.name}
        </T>
        <T weight="semibold" size={14.5} numberOfLines={1}>
          Make prevention a routine
        </T>
      </View>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" }}>
        <ArrowRight size={16} color="#FFFFFF" />
      </View>
    </Pressable>
  );
}
