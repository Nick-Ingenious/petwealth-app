import type { ReactNode } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Rect } from "react-native-svg";
import { router, useGlobalSearchParams, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  FileText,
  Home,
  ListChecks,
  MessageCircle,
  NotebookPen,
  User,
  type LucideIcon,
} from "lucide-react-native";
import { Display as BaseDisplay, T } from "@/components/ui";
import { fonts } from "@/lib/theme";
import {
  DROP_OFF_WITHIN_DAYS,
  KIT_PATH,
  PAWP_URL,
  STATUS,
  bandWidths,
  type CollectStep,
  barSegments,
  ctPosition,
  loadBand,
  type Panel,
  type Pet,
  type Result,
  type Species,
  testPrice,
  type Product,
  type LogEntry,
  PETS,
  logText,
} from "./data";

export { MockGate } from "@/components/revenue/ui";

/**
 * v2 customer app redesign: shared pieces for the mobile mockups, mirroring the web kit at
 * apps/portal/src/components/v2/ui.tsx. Design review only, behind the mockups flag. Tokens: stone
 * #F8F2EA canvas, slate #19242B type, teal #0E4655 primary, dark surface slate to deep teal, lilac
 * #CAB3FF accent, Creolia for one display moment per screen.
 */

export const v2 = {
  canvas: "#F8F2EA",
  ink: "#19242B",
  body: "#4A5565",
  teal: "#0E4655",
  lilac: "#CAB3FF",
  lilacSoft: "#E9DFFF",
  stone: "#F3ECE3",
  line: "rgba(25,36,43,0.07)",
  ringLine: "rgba(25,36,43,0.10)",
  white70: "rgba(255,255,255,0.7)",
  white80: "rgba(255,255,255,0.8)",
} as const;

export const darkGradient = ["#19242B", "#143E4A"] as const;

export const softShadow: ViewStyle = {
  shadowColor: "#19242B",
  shadowOpacity: 0.06,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 8 },
  elevation: 2,
};

/** Every v2 route lives under /v2. */
export const href = (path = "") => `/v2${path}` as Href;
export const go = (path = "") => router.push(href(path));
/** $139, or $111.20 when there are cents. */
export const money = (n: number) =>
  `$${Number.isInteger(n) ? n.toLocaleString("en-US") : n.toFixed(2)}`;

// ── Assets ──────────────────────────────────────────────────────────────

export const HERO_DOG = require("../../../assets/home/hero-dog.jpg");
export const WORDMARK_WHITE = require("../../../assets/home/wordmark-white.png");
const PAWP_ART = require("../../../assets/report/pawp-phone.png");
const COMPLETE_BOX = require("../../../assets/home/explore-box.png");

const KITS: Record<Species, Record<Panel, number>> = {
  dog: {
    fecal: require("../../../assets/kits/dog-fecal.webp"),
    oral: require("../../../assets/kits/dog-oral.webp"),
    respiratory: require("../../../assets/kits/dog-respiratory.webp"),
  },
  cat: {
    fecal: require("../../../assets/kits/cat-fecal.webp"),
    oral: require("../../../assets/kits/cat-oral.webp"),
    respiratory: require("../../../assets/kits/cat-respiratory.webp"),
  },
};

/** Booklet illustrations for the collection steps, keyed by file name (see COLLECT in data). */
export const IFU: Record<string, number> = {
  "prep-gloves": require("../../../assets/ifu/prep-gloves.webp"),
  "seal-specimen-bag": require("../../../assets/ifu/seal-specimen-bag.webp"),
  "fec-write-date": require("../../../assets/ifu/fec-write-date.webp"),
  "fec-open-tube": require("../../../assets/ifu/fec-open-tube.webp"),
  "fec-scoop-sample": require("../../../assets/ifu/fec-scoop-sample.webp"),
  "fec-avoid-overfill": require("../../../assets/ifu/fec-avoid-overfill.webp"),
  "fec-secure-scoop-cap": require("../../../assets/ifu/fec-secure-scoop-cap.webp"),
  "ora-write-date": require("../../../assets/ifu/ora-write-date.webp"),
  "ora-open-swab-pouch": require("../../../assets/ifu/ora-open-swab-pouch.webp"),
  "ora-lift-lip": require("../../../assets/ifu/ora-lift-lip.webp"),
  "ora-swab-gumline": require("../../../assets/ifu/ora-swab-gumline.webp"),
  "ora-insert-break-swab": require("../../../assets/ifu/ora-insert-break-swab.webp"),
  "pack-1-tube-clear-bag": require("../../../assets/ifu/pack-1-tube-clear-bag.webp"),
  "pack-2-clear-bag-white-mailer": require("../../../assets/ifu/pack-2-clear-bag-white-mailer.webp"),
};

/** Packshot for a product: the Complete Health Kit box, or the single-test kit for the species. */
export const packshot = (id: "complete" | Panel, species: Species) =>
  id === "complete" ? COMPLETE_BOX : KITS[species][id];

// ── Frame ───────────────────────────────────────────────────────────────

export type Tab = "home" | "results" | "plan" | "ask" | "profile";

const TABS: { id: Tab; label: string; path: string; Icon: LucideIcon }[] = [
  { id: "home", label: "Home", path: "", Icon: Home },
  { id: "results", label: "Results", path: "/results", Icon: FileText },
  { id: "plan", label: "Plan", path: "/plan", Icon: ListChecks },
  { id: "ask", label: "Ask", path: "/ask", Icon: MessageCircle },
  { id: "profile", label: "Profile", path: "/profile", Icon: User },
];

/** Space a scrolling tab screen leaves at the bottom so the floating tab bar never covers content. */
export const TAB_CLEARANCE = 112;

/** Floating white pill with the five destinations. Place it last inside a tab screen's root View. */
export function TabBar({ tab }: { tab: Tab }) {
  const insets = useSafeAreaInsets();
  // Home and Plan are per pet: their tabs keep the pet you're looking at (Mochi is the default).
  const { pet } = useGlobalSearchParams<{ pet?: string }>();
  const tabPath = (id: Tab, path: string) =>
    pet && pet !== "kaia" && (id === "home" || id === "plan") ? `${path}?pet=${pet}` : path;
  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", left: 16, right: 16, bottom: Math.max(insets.bottom, 12) }}
    >
      <View
        style={{
          flexDirection: "row",
          borderRadius: 999,
          backgroundColor: "rgba(255,255,255,0.96)",
          padding: 6,
          ...softShadow,
          shadowOpacity: 0.16,
          shadowRadius: 30,
          shadowOffset: { width: 0, height: 10 },
          elevation: 8,
        }}
      >
        {TABS.map(({ id, label, path, Icon }) => {
          const on = id === tab;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={label}
              onPress={() => (on ? undefined : router.replace(href(tabPath(id, path))))}
              style={{
                flex: 1,
                alignItems: "center",
                gap: 2,
                borderRadius: 999,
                paddingVertical: 8,
                backgroundColor: on ? "rgba(14,70,85,0.10)" : "transparent",
              }}
            >
              <Icon size={22} strokeWidth={1.7} color={on ? v2.teal : v2.body} />
              <T
                weight={on ? "bold" : "regular"}
                size={11.5}
                color={on ? v2.teal : v2.body}
                style={{ lineHeight: 15 }}
              >
                {label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Small corner flag so nobody mistakes the mockups for the live app. Opens the mockups index. */
export function MockFlag() {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="Mockup. Open the mockups index"
      onPress={() => router.push("/mockups" as Href)}
      style={{
        position: "absolute",
        right: 12,
        top: insets.top + 4,
        borderRadius: 999,
        backgroundColor: v2.lilac,
        paddingHorizontal: 10,
        paddingVertical: 3,
        ...softShadow,
      }}
    >
      <T
        weight="bold"
        size={10.5}
        style={{ letterSpacing: 0.9, textTransform: "uppercase", lineHeight: 14 }}
      >
        Mockup
      </T>
    </Pressable>
  );
}

/**
 * A v2 page: scrolling content on the stone canvas (or the dark gradient), the mockup flag, and
 * the tab bar when `tab` is set. `bleed` drops the side padding and the top inset for photo heroes.
 */
export function Page({
  children,
  tab,
  dark,
  bleed,
  footer,
  contentStyle,
}: {
  children: ReactNode;
  tab?: Tab;
  dark?: boolean;
  bleed?: boolean;
  /** Pinned under the scroll view (a sticky call to action). */
  footer?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  const bottom = tab ? TAB_CLEARANCE + insets.bottom : footer ? 24 : insets.bottom + 40;
  const body = (
    <>
      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          bleed
            ? { paddingBottom: bottom }
            : { paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: bottom },
          contentStyle,
        ]}
      >
        {children}
      </ScrollView>
      {footer}
      {tab ? <TabBar tab={tab} /> : null}
      <MockFlag />
    </>
  );
  return dark ? (
    <LinearGradient colors={darkGradient} style={{ flex: 1 }}>
      {body}
    </LinearGradient>
  ) : (
    <View style={{ flex: 1, backgroundColor: v2.canvas }}>{body}</View>
  );
}

/** Round back button: white on the canvas, outlined on dark or photo backgrounds. */
export function Back({ to, light }: { to?: string; light?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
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

export function Eyebrow({
  children,
  light,
  color,
  style,
}: {
  children: ReactNode;
  light?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <T
      weight="bold"
      size={12.5}
      color={color ?? (light ? v2.white70 : v2.body)}
      style={[{ letterSpacing: 1.5, textTransform: "uppercase", lineHeight: 17 }, style]}
    >
      {children}
    </T>
  );
}

/** The one Creolia moment on a screen. */
export function Display({
  children,
  size = 44,
  color,
  style,
}: {
  children: ReactNode;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <BaseDisplay
      size={size}
      color={color ?? v2.ink}
      style={[{ lineHeight: Math.round(size * 1.04) }, style]}
    >
      {children}
    </BaseDisplay>
  );
}

export function SectionTitle({
  children,
  right,
  style,
  light,
}: {
  children: ReactNode;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
  light?: boolean;
}) {
  return (
    <View
      style={[
        {
          marginBottom: 12,
          flexDirection: "row",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 12,
        },
        style,
      ]}
    >
      <T
        weight="bold"
        size={19}
        color={light ? "#FFFFFF" : v2.ink}
        style={{ letterSpacing: -0.2, flexShrink: 1 }}
      >
        {children}
      </T>
      {right}
    </View>
  );
}

/** Teal text link, for the right side of a section title. */
export function TextLink({
  children,
  to,
  light,
}: {
  children: string;
  to: string;
  light?: boolean;
}) {
  return (
    <Pressable accessibilityRole="link" hitSlop={8} onPress={() => go(to)}>
      <T weight="semibold" size={14.5} color={light ? v2.lilac : v2.teal}>
        {children}
      </T>
    </Pressable>
  );
}

// ── Surfaces ────────────────────────────────────────────────────────────

export function Card({
  children,
  style,
  dark,
  onPress,
  label,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  dark?: boolean;
  onPress?: () => void;
  label?: string;
}) {
  const base: ViewStyle = dark
    ? {
        borderRadius: 28,
        padding: 20,
        backgroundColor: "rgba(255,255,255,0.07)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.10)",
      }
    : { borderRadius: 28, padding: 20, backgroundColor: "#FFFFFF", ...softShadow };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [base, style, { opacity: pressed ? 0.9 : 1 }]}
    >
      {children}
    </Pressable>
  );
}

/** Dark gradient card (membership upsells). */
export function DarkCard({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <LinearGradient
      colors={darkGradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[{ borderRadius: 28, padding: 20 }, style]}
    >
      {children}
    </LinearGradient>
  );
}

// ── Buttons ─────────────────────────────────────────────────────────────

const BUTTON = {
  primary: { bg: v2.teal, fg: "#FFFFFF", border: undefined },
  secondary: { bg: "#FFFFFF", fg: v2.ink, border: v2.ringLine },
  light: { bg: "#FFFFFF", fg: v2.teal, border: undefined },
  /** Lilac, as the live "Ask a vet about" pill. */
  lilac: { bg: v2.lilac, fg: v2.ink, border: undefined },
} as const;

/** Full-radius pill. Pass `to` (a /v2 path) or `onPress`. */
export function Button({
  children,
  to,
  onPress,
  variant = "primary",
  arrow,
  icon,
  compact,
  style,
}: {
  children: string;
  to?: string;
  onPress?: () => void;
  variant?: keyof typeof BUTTON;
  arrow?: boolean;
  icon?: (color: string) => ReactNode;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const v = BUTTON[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={children}
      onPress={onPress ?? (to !== undefined ? () => go(to) : undefined)}
      style={({ pressed }) => [
        {
          minHeight: compact ? 48 : 56,
          borderRadius: 999,
          paddingHorizontal: compact ? 20 : 24,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          backgroundColor: v.bg,
          borderWidth: v.border ? 1 : 0,
          borderColor: v.border,
          opacity: pressed ? 0.88 : 1,
        },
        style,
      ]}
    >
      {icon ? icon(v.fg) : null}
      <T weight="semibold" size={compact ? 15 : 16} color={v.fg}>
        {children}
      </T>
      {arrow ? <ArrowRight size={18} color={v.fg} /> : null}
    </Pressable>
  );
}

/** Full-width dark pill with a round white arrow, as on the home "Next:" row. */
export function NextPill({
  children,
  to,
  onPress,
}: {
  children: string;
  to?: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={children}
      onPress={onPress ?? (() => go(to))}
      style={({ pressed }) => ({
        minHeight: 64,
        borderRadius: 999,
        backgroundColor: v2.teal,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingLeft: 24,
        paddingRight: 8,
        paddingVertical: 8,
        opacity: pressed ? 0.9 : 1,
      })}
    >
      <T weight="semibold" size={16} color="#FFFFFF" style={{ flex: 1 }}>
        {children}
      </T>
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: "#FFFFFF",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ArrowRight size={20} color={v2.teal} />
      </View>
    </Pressable>
  );
}

/** Small round teal arrow, top right of a tappable card. */
export function ArrowDot({ size = 40 }: { size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: v2.teal,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <ArrowRight size={size * 0.42} color="#FFFFFF" />
    </View>
  );
}

/** Rounded chip for filters and toggles. */
export function Chip({
  label,
  on,
  onPress,
  light,
}: {
  label: string;
  on?: boolean;
  onPress?: () => void;
  light?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{
        borderRadius: 999,
        paddingHorizontal: 16,
        paddingVertical: 9,
        backgroundColor: on
          ? light
            ? "#FFFFFF"
            : v2.ink
          : light
            ? "rgba(255,255,255,0.1)"
            : "#FFFFFF",
        borderWidth: on ? 0 : 1,
        borderColor: light ? "rgba(255,255,255,0.2)" : v2.ringLine,
      }}
    >
      <T
        weight="semibold"
        size={14.5}
        color={on ? (light ? v2.ink : "#FFFFFF") : light ? "#FFFFFF" : v2.ink}
        style={{ lineHeight: 19 }}
      >
        {label}
      </T>
    </Pressable>
  );
}

// ── Results ─────────────────────────────────────────────────────────────

/** One bar segment per pathogen listed: orange detected, green not detected, grey waiting. */
/** Proportional findings bar: green for clear, one orange pill per finding, grey while waiting. */
export function FindingsBar({ result, style }: { result: Result; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: "row", gap: 6 }, style]}>
      {barSegments(result).map((s, i) => (
        <View
          key={i}
          style={{
            flexGrow: s.flex,
            flexBasis: 0,
            height: 8,
            borderRadius: 4,
            backgroundColor: s.color,
          }}
        />
      ))}
    </View>
  );
}

/** How much was found, on the lab's Ct scale: a banded bar from High to None with a marker. */
export function AmountFound({ ct, style }: { ct: number; style?: StyleProp<ViewStyle> }) {
  const band = loadBand(ct);
  const widths = bandWidths();
  const fg = band.id === "high" ? "#FFFFFF" : v2.ink;
  const left = `${ctPosition(ct) * 100}%` as const;
  return (
    <View
      style={[
        { marginTop: 16, borderRadius: 20, borderWidth: 1, borderColor: v2.ringLine, padding: 16 },
        style,
      ]}
    >
      <View
        style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}
      >
        <T weight="bold" size={12} color={v2.body} style={{ letterSpacing: 1.4 }}>
          AMOUNT FOUND
        </T>
        <T size={13} color={v2.body}>
          {"Lab Ct value: "}
          <T weight="bold" size={13}>
            {ct.toFixed(1)}
          </T>
        </T>
      </View>
      <View style={{ marginTop: 48 }}>
        <View style={{ flexDirection: "row", gap: 4 }}>
          {widths.map(({ band: b, width }) => (
            <LinearGradient
              key={b.id}
              colors={[b.from, b.to]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ flexGrow: width, flexBasis: 0, height: 10, borderRadius: 5 }}
            />
          ))}
        </View>
        <View pointerEvents="none" style={{ position: "absolute", left, top: 5 }}>
          <View
            style={{
              position: "absolute",
              left: -12,
              top: -12,
              width: 24,
              height: 24,
              borderRadius: 12,
              borderWidth: 3,
              borderColor: "#FFFFFF",
              backgroundColor: band.color,
            }}
          />
          <View
            style={{
              position: "absolute",
              left: -60,
              bottom: 18,
              width: 120,
              alignItems: "center",
            }}
          >
            <View
              style={{
                borderRadius: 12,
                backgroundColor: band.color,
                paddingHorizontal: 12,
                paddingVertical: 6,
              }}
            >
              <T weight="semibold" size={13} color={fg}>{`${band.label} load`}</T>
            </View>
            <View
              style={{
                width: 10,
                height: 10,
                marginTop: -5,
                backgroundColor: band.color,
                transform: [{ rotate: "45deg" }],
              }}
            />
          </View>
        </View>
      </View>
      <View style={{ marginTop: 12, flexDirection: "row", gap: 4 }}>
        {widths.map(({ band: b, width }) => (
          <T
            key={b.id}
            size={12.5}
            weight={b.id === band.id ? "semibold" : undefined}
            color={b.id === band.id ? v2.ink : v2.body}
            style={{ flexGrow: width, flexBasis: 0, textAlign: "center" }}
          >
            {b.label}
          </T>
        ))}
      </View>
    </View>
  );
}

export function statusColor(result: Result) {
  if (result.status === "processing") return STATUS.pending;
  return result.findings.some((f) => f.detected) ? STATUS.detected : STATUS.clear;
}

export function StatusDot({ result, size = 10 }: { result: Result; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: statusColor(result),
      }}
    />
  );
}

/** "2 detected · 2 not detected · 4 tested" and friends, for cards. */
export function countsLine(r: Result) {
  const n = r.findings.filter((f) => f.detected).length;
  if (r.status === "processing") return "Usually 24 to 48 hours once your sample reaches our lab";
  return r.findings.length
    ? `${n} detected · ${r.tested - n} not detected · ${r.tested} tested`
    : `Nothing detected · ${r.tested} tested`;
}

// ── Pets ────────────────────────────────────────────────────────────────

/** Pet photo filling its parent, or the lilac gradient when there is none. */
/** focusX moves the crop sideways, e.g. "0%" to keep the face clear of text on the left. */
export function PetPhoto({ pet, focusX = "62%" }: { pet: Pet; focusX?: `${number}%` }) {
  if (pet.photo) {
    return (
      <Image
        source={HERO_DOG}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        contentFit="cover"
        contentPosition={{ left: focusX, top: "40%" }}
        accessibilityLabel={pet.name}
      />
    );
  }
  return (
    <LinearGradient
      colors={[v2.lilacSoft, v2.lilac]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
    />
  );
}

export function Avatar({ pet, size = 56, ring }: { pet: Pet; size?: number; ring?: boolean }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: "hidden",
        borderWidth: ring ? 2 : 0,
        borderColor: "#FFFFFF",
      }}
    >
      <PetPhoto pet={pet} />
      {!pet.photo ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <T
            size={size * 0.42}
            color={v2.ink}
            style={{ fontFamily: fonts.display, lineHeight: Math.round(size * 0.5) }}
          >
            {pet.name[0]}
          </T>
        </View>
      ) : null}
    </View>
  );
}

// ── Lists ───────────────────────────────────────────────────────────────

/** Rows with a hairline between, inside a white card. */
export function List({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      style={[
        { borderRadius: 24, backgroundColor: "#FFFFFF", overflow: "hidden", ...softShadow },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Row({
  to,
  onPress,
  children,
  right,
  first,
  icon,
}: {
  to?: string;
  onPress?: () => void;
  children: ReactNode;
  right?: ReactNode;
  first?: boolean;
  icon?: ReactNode;
}) {
  const press = onPress ?? (to !== undefined ? () => go(to) : undefined);
  const inner = (
    <>
      {icon}
      <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
      {right ?? (press ? <ArrowRight size={16} color={v2.body} /> : null)}
    </>
  );
  const style: ViewStyle = {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: first ? 0 : 1,
    borderTopColor: v2.line,
  };
  return press ? (
    <Pressable
      accessibilityRole="button"
      onPress={press}
      style={({ pressed }) => [style, { backgroundColor: pressed ? "#FAF7F3" : "transparent" }]}
    >
      {inner}
    </Pressable>
  ) : (
    <View style={style}>{inner}</View>
  );
}

/** Teal check in a circle, or an empty ring. */
export function CheckCircle({
  done,
  size = 24,
  light,
}: {
  done: boolean;
  size?: number;
  light?: boolean;
}) {
  return done ? (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: light ? STATUS.clear : v2.teal,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Check size={size * 0.58} color="#FFFFFF" strokeWidth={3} />
    </View>
  ) : (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: light ? "rgba(255,255,255,0.35)" : "rgba(25,36,43,0.25)",
      }}
    />
  );
}

// ── Kits ────────────────────────────────────────────────────────────────

export type KitStep = "collect" | "pack" | "ship" | "shipped";

const PATH_TODO: Record<string, string> = {
  collect: "Follow the steps below when you're ready.",
  pack: "Seal the specimen bag inside the white mailer.",
  ship: `Your FedEx code shows up here, and by email. Drop off within ${DROP_OFF_WITHIN_DAYS} days of collecting.`,
  results: "Usually 24 to 48 hours*",
};

/** A kit's path from registered to results, with where it is now. */
export function KitPath({
  current,
  petName,
  style,
}: {
  current: KitStep;
  petName: string;
  style?: StyleProp<ViewStyle>;
}) {
  const at =
    current === "shipped" ? KIT_PATH.length - 1 : KIT_PATH.findIndex((s) => s.id === current);
  const doneText: Record<string, string> = {
    activate: `Linked to ${petName}`,
    collect: "Sample collected",
    pack: "Packed",
    ship: "Dropped off Dec 13",
  };
  return (
    <Card style={style}>
      {KIT_PATH.map((s, i) => {
        const done = i < at;
        const now = i === at;
        const last = i === KIT_PATH.length - 1;
        return (
          <View key={s.id} style={{ flexDirection: "row", gap: 16 }}>
            <View style={{ alignItems: "center" }}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: done ? STATUS.clear : now ? v2.teal : "rgba(25,36,43,0.06)",
                }}
              >
                {done ? (
                  <Check size={16} color="#FFFFFF" strokeWidth={3} />
                ) : (
                  <T weight="bold" size={14} color={now ? "#FFFFFF" : v2.body}>
                    {String(i + 1)}
                  </T>
                )}
              </View>
              {!last ? (
                <View
                  style={{
                    width: 2,
                    flex: 1,
                    marginVertical: 4,
                    backgroundColor: done ? STATUS.clear : "rgba(25,36,43,0.1)",
                  }}
                />
              ) : null}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : 20 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 4 }}>
                <T weight="bold" size={16} color={done || now ? v2.ink : v2.body}>
                  {s.title}
                </T>
                {now ? (
                  <View
                    style={{
                      borderRadius: 999,
                      backgroundColor: v2.lilac,
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                    }}
                  >
                    <T weight="bold" size={11.5} style={{ letterSpacing: 0.7 }}>
                      NOW
                    </T>
                  </View>
                ) : null}
              </View>
              <T size={14} color={v2.body} style={{ marginTop: 2, lineHeight: 21 }}>
                {done ? doneText[s.id] : PATH_TODO[s.id]}
              </T>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

/** Numbered steps with the booklet illustration on the left. */
export function IllustratedSteps({
  steps,
  style,
}: {
  steps: CollectStep[];
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ gap: 12 }, style]}>
      {steps.map((s, i) => (
        <View
          key={s.image}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 16,
            borderRadius: 24,
            backgroundColor: "#FFFFFF",
            padding: 12,
            ...softShadow,
          }}
        >
          <View
            style={{
              width: 80,
              height: 80,
              borderRadius: 16,
              overflow: "hidden",
              backgroundColor: v2.stone,
            }}
          >
            <Image source={IFU[s.image]} style={{ flex: 1 }} contentFit="contain" />
          </View>
          <T size={15} style={{ flex: 1, paddingRight: 8, lineHeight: 22 }}>
            <T weight="bold" size={15} color={v2.teal}>{`${i + 1}. `}</T>
            {s.text}
          </T>
        </View>
      ))}
    </View>
  );
}

/** Stand-in QR code (see mockQr): dark modules on white. */
export function MockQr({ cells, size = 220 }: { cells: boolean[][]; size?: number }) {
  const n = cells.length;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`-2 -2 ${n + 4} ${n + 4}`}
      accessibilityLabel="FedEx return QR code (sample)"
    >
      <Rect x={-2} y={-2} width={n + 4} height={n + 4} fill="#FFFFFF" />
      {cells.flatMap((row, r) =>
        row.map((on, c) =>
          on ? (
            <Rect key={`${r}-${c}`} x={c} y={r} width={1.02} height={1.02} fill={v2.ink} />
          ) : null,
        ),
      )}
    </Svg>
  );
}

/** Pawp tele-vet card, as in the live app: the Ask a Vet artwork on the lilac gradient. */
export function PawpCard({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <LinearGradient
      colors={["#EAC8F4", "#EAC8F4", "#DEDCFC"]}
      locations={[0, 0.6, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0.4, y: 1 }}
      style={[
        {
          borderRadius: 28,
          paddingHorizontal: 20,
          paddingTop: 20,
          paddingBottom: 24,
          alignItems: "center",
        },
        style,
      ]}
    >
      <Image
        source={PAWP_ART}
        style={{ width: "100%", maxWidth: 320, aspectRatio: 599 / 399 }}
        contentFit="contain"
        accessibilityLabel="Pawp: ask a vet"
      />
      <T
        weight="bold"
        size={24}
        color="#2B2570"
        style={{ marginTop: 12, textAlign: "center", lineHeight: 29 }}
      >
        Join Pawp. Ask an online vet anything, 24/7.
      </T>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Ask a Vet Anything"
        onPress={() => Linking.openURL(PAWP_URL)}
        style={({ pressed }) => ({
          marginTop: 20,
          minHeight: 52,
          borderRadius: 999,
          backgroundColor: pressed ? "#4A3CC4" : "#5546D6",
          paddingHorizontal: 28,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        })}
      >
        <T weight="semibold" size={16} color="#FFFFFF">
          Ask a Vet Anything
        </T>
        <ArrowRight size={18} color="#FFFFFF" />
      </Pressable>
    </LinearGradient>
  );
}

/** Note at the foot of a mock screen: what is sample data or not wired. */
export function MockNote({ children, light }: { children: string; light?: boolean }) {
  return (
    <View
      style={{
        marginTop: 32,
        borderRadius: 16,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: light ? "rgba(202,179,255,0.5)" : "rgba(125,97,199,0.4)",
        backgroundColor: light ? "rgba(202,179,255,0.10)" : "rgba(202,179,255,0.15)",
        paddingHorizontal: 16,
        paddingVertical: 12,
      }}
    >
      <T size={13} color={light ? v2.lilac : "#4A3A7A"} style={{ lineHeight: 20 }}>
        {children}
      </T>
    </View>
  );
}

/** A one-off test's price for this pet: the member price with the regular one struck through, or the regular price (and the bundle saving, if asked). */
export function TestPrice({
  product,
  pet,
  size = 13.5,
  save = true,
  color = v2.body,
}: {
  product: Product;
  pet: Pet;
  size?: number;
  save?: boolean;
  color?: string;
}) {
  const t = testPrice(product, pet);
  if (t.was) {
    return (
      <T size={size} color={color}>
        <T weight="bold" size={size} color={v2.teal}>
          {money(t.price)}
        </T>{" "}
        <T size={size} color={v2.body} style={{ textDecorationLine: "line-through" }}>
          {money(t.was)}
        </T>
      </T>
    );
  }
  return (
    <T
      size={size}
      color={color}
    >{`${money(t.price)}${save && product.save ? ` · save ${money(product.save)}` : ""}`}</T>
  );
}

// ── Health log ──────────────────────────────────────────────────────────

/** A list of health log entries: when, what it looked like, what they ate, and the note. */
export function HealthLogList({ entries, showPet, style }: { entries: LogEntry[]; showPet?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <List style={style}>
      {entries.map((e, i) => {
        const t = logText(e);
        const pet = PETS.find((p) => p.id === e.petId)!;
        return (
          <View key={e.id} style={{ flexDirection: "row", gap: 12, paddingHorizontal: 18, paddingVertical: 16, borderTopWidth: i ? 1 : 0, borderTopColor: v2.line }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "#F1EBFF", alignItems: "center", justifyContent: "center" }}>
              <NotebookPen size={16} color={v2.teal} />
            </View>
            <View style={{ flex: 1 }}>
              <T weight="bold" size={15}>
                {t.title + (showPet ? " · " + pet.name : "")}
              </T>
              <T weight="semibold" size={12.5} color={v2.body} style={{ letterSpacing: 0.8, textTransform: "uppercase" }}>
                {t.when}
              </T>
              {t.detail.map((d, j) => (
                <T key={d} size={j ? 14 : 14.5} color={j ? v2.body : v2.ink} style={{ marginTop: j ? 0 : 4, lineHeight: j ? 20 : 21 }}>
                  {d}
                </T>
              ))}
              {e.note ? (
                <T size={14} color={v2.body} style={{ marginTop: 4, lineHeight: 20, fontStyle: "italic" }}>
                  {"\u201C" + e.note + "\u201D"}
                </T>
              ) : null}
              {e.photo ? (
                <View style={{ marginTop: 6, alignSelf: "flex-start", borderRadius: 999, backgroundColor: "#F3ECE3", paddingHorizontal: 10, paddingVertical: 4 }}>
                  <T weight="semibold" size={12.5} color={v2.body}>
                    1 photo
                  </T>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </List>
  );
}
