import { useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Image, type ImageStyle } from "expo-image";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { ChevronLeft, TriangleAlert } from "lucide-react-native";
import type { Panel, Species } from "@petwealth/domain";
import { absoluteUrl, DEV_BYPASS } from "@/lib/api";
import { colors, fonts, radius } from "@/lib/theme";

// ── Type ────────────────────────────────────────────────────────────────

type Weight = "light" | "regular" | "medium" | "semibold" | "bold";

/** Sofia Pro body text. */
export function T({ weight = "regular", size = 16, color = colors.ink, style, ...rest }: TextProps & { weight?: Weight; size?: number; color?: string }) {
  return <Text {...rest} style={[{ fontFamily: fonts[weight], fontSize: size, color, lineHeight: Math.round(size * 1.4) }, style]} />;
}

/** Creolia display: one headline moment per screen, tracked tight. */
export function Display({ size = 28, color = colors.ink, style, ...rest }: TextProps & { size?: number; color?: string }) {
  return (
    <Text
      accessibilityRole="header"
      {...rest}
      style={[{ fontFamily: fonts.display, fontSize: size, color, lineHeight: Math.round(size * 1.2), letterSpacing: -0.03 * size }, style]}
    />
  );
}

// ── Buttons ─────────────────────────────────────────────────────────────

type Variant = "ink" | "lilac" | "outline" | "danger" | "white" | "ghost";

const VARIANT: Record<Variant, { bg: string; fg: string; border?: string }> = {
  ink: { bg: colors.ink, fg: "#FFFFFF" },
  lilac: { bg: colors.lilac300, fg: colors.ink },
  outline: { bg: colors.paper, fg: colors.ink, border: colors.zinc200 },
  danger: { bg: colors.danger, fg: "#FFFFFF" },
  white: { bg: "#FFFFFF", fg: colors.ink },
  ghost: { bg: "transparent", fg: colors.ink },
};

export function Button({
  title,
  onPress,
  variant = "ink",
  loading,
  disabled,
  icon,
  size = "lg",
  style,
  accessibilityLabel,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  size?: "md" | "lg";
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const v = VARIANT[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: off, busy: loading }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        styles.button,
        { height: size === "lg" ? 56 : 44, backgroundColor: v.bg, borderColor: v.border ?? v.bg, borderWidth: v.border ? 1 : 0, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={v.fg} /> : null}
      {!loading ? (
        <T weight="semibold" size={size === "lg" ? 17 : 14} color={v.fg}>
          {title}
        </T>
      ) : null}
      {!loading && icon ? icon : null}
    </Pressable>
  );
}

// ── Layout ──────────────────────────────────────────────────────────────

/** Back chevron + optional title, on the warm canvas. */
export function Header({ title, onBack, right }: { title?: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={12}
        onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")))}
        style={styles.headerButton}
      >
        <ChevronLeft size={28} color={colors.ink} />
      </Pressable>
      {title ? (
        <T weight="semibold" size={17} style={{ flex: 1, textAlign: "center" }} numberOfLines={1}>
          {title}
        </T>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      <View style={styles.headerButton}>{right}</View>
    </View>
  );
}

/** A scrolling page with the safe-area insets handled and an optional pull-to-refresh. */
export function Screen({
  children,
  header,
  onRefresh,
  refreshing = false,
  contentStyle,
  background = colors.canvas,
}: {
  children: ReactNode;
  header?: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  background?: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: background, paddingTop: insets.top }}>
      {header}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[{ paddingHorizontal: 20, paddingBottom: insets.bottom + 48 }, contentStyle]}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.ink} /> : undefined}
      >
        {children}
      </ScrollView>
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.canvas }}>
      <ActivityIndicator color={colors.ink} />
    </View>
  );
}

/** Full-screen error with a retry, for screens whose data didn't load. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16, backgroundColor: colors.canvas }}>
      <T size={17} color={colors.body} style={{ textAlign: "center" }}>
        {message}
      </T>
      <Button title="Try again" variant="outline" size="md" onPress={onRetry} style={{ paddingHorizontal: 24 }} />
    </View>
  );
}

export function ErrorBanner({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <View accessibilityRole="alert" style={styles.errorBanner}>
      <TriangleAlert size={18} color={colors.danger} />
      <T size={15} color={colors.zinc800} style={{ flex: 1 }}>
        {message}
      </T>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

// ── Form fields ─────────────────────────────────────────────────────────

export function Field({ label, error, hint, style, ...input }: TextInputProps & { label: string; error?: string; hint?: string; style?: StyleProp<TextStyle> }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T weight="medium" size={15}>
        {label}
      </T>
      <TextInput
        placeholderTextColor={colors.faint}
        accessibilityLabel={label}
        {...input}
        onFocus={(e) => {
          setFocused(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          input.onBlur?.(e);
        }}
        style={[styles.input, { borderColor: error ? colors.danger : focused ? colors.ink : colors.field, borderWidth: focused ? 2 : 1 }, style]}
      />
      {error ? (
        <T size={14} color={colors.danger}>
          {error}
        </T>
      ) : hint ? (
        <T size={14} color={colors.muted}>
          {hint}
        </T>
      ) : null}
    </View>
  );
}

/** Two-or-more option pills (Dog / Cat, Male / Female, Yes / No). */
export function Segmented<V extends string>({ label, value, options, onChange, error }: { label: string; value: V | null; options: { value: V; label: string }[]; onChange: (v: V) => void; error?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <T weight="medium" size={15}>
        {label}
      </T>
      <View style={{ flexDirection: "row", gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => {
          const on = value === o.value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(o.value)}
              style={[styles.segment, on ? { backgroundColor: colors.ink, borderColor: colors.ink } : null]}
            >
              <T weight="semibold" size={15} color={on ? "#FFFFFF" : colors.ink}>
                {o.label}
              </T>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <T size={14} color={colors.danger}>
          {error}
        </T>
      ) : null}
    </View>
  );
}

/** First error for a field from an API 422. */
export function fieldError(fieldErrors: Record<string, string[] | undefined> | undefined, name: string): string | undefined {
  return fieldErrors?.[name]?.[0];
}

// ── Images ──────────────────────────────────────────────────────────────

/** Session token for images served by the portal (photos, labels); refreshed every few minutes. */
export function useImageToken(): string | null {
  const { getToken, isSignedIn } = useAuth();
  const [token, setToken] = useState<string | null>(DEV_BYPASS ? "dev" : null);
  useEffect(() => {
    if (!isSignedIn || DEV_BYPASS) return;
    let live = true;
    const load = () => getToken().then((t) => live && setToken(t));
    load();
    const id = setInterval(load, 45_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [getToken, isSignedIn]);
  return token;
}

/** An image from the portal that needs the customer's session (pet photos, FedEx codes). */
export function AuthedImage({
  path,
  style,
  contentFit = "cover",
  accessibilityLabel,
  onError,
}: {
  path: string;
  style: StyleProp<ImageStyle>;
  contentFit?: "cover" | "contain";
  accessibilityLabel?: string;
  onError?: () => void;
}) {
  const token = useImageToken();
  if (!token) return <View style={[style as StyleProp<ViewStyle>, { backgroundColor: colors.zinc100 }]} />;
  return (
    <Image
      source={{ uri: absoluteUrl(path), headers: { Authorization: `Bearer ${token}` }, cacheKey: path }}
      style={style}
      contentFit={contentFit}
      transition={150}
      onError={onError}
      accessibilityLabel={accessibilityLabel}
      accessibilityIgnoresInvertColors
    />
  );
}

/** Round pet photo, or the first letter on a species tint (as on the portal dashboard). */
export function PetAvatar({ name, photoUrl, species, size = 72 }: { name: string | null; photoUrl: string | null; species: Species; size?: number }) {
  // A photo that won't load (deleted, offline) falls back to the initial.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const tint = species === "cat" ? { bg: "#FBF1DF", fg: "#8A6321" } : { bg: "#E2D5FF", fg: colors.violet };
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: tint.bg, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "rgba(255,255,255,0.55)" }}>
      {photoUrl && failedUrl !== photoUrl ? (
        <AuthedImage path={photoUrl} style={StyleSheet.absoluteFill} onError={() => setFailedUrl(photoUrl)} />
      ) : (
        <T weight="bold" size={size / 4} color={tint.fg}>
          {(name ?? "Y").slice(0, 1).toUpperCase()}
        </T>
      )}
    </View>
  );
}

const KIT_IMAGES: Record<`${Species}-${Panel}`, number> = {
  "cat-fecal": require("../../assets/kits/cat-fecal.webp"),
  "cat-oral": require("../../assets/kits/cat-oral.webp"),
  "cat-respiratory": require("../../assets/kits/cat-respiratory.webp"),
  "dog-fecal": require("../../assets/kits/dog-fecal.webp"),
  "dog-oral": require("../../assets/kits/dog-oral.webp"),
  "dog-respiratory": require("../../assets/kits/dog-respiratory.webp"),
};

/** Kit packshot (box + tray). The source PNGs are cropped so the gap stays at the horizontal center. */
export function KitImage({ species, panel, style }: { species: Species; panel: Panel; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={KIT_IMAGES[`${species}-${panel}`]}
      style={[{ width: "100%", aspectRatio: 1200 / 656 }, style]}
      contentFit="contain"
      accessibilityLabel={`${panel} sample collection kit for ${species === "dog" ? "dogs" : "cats"}`}
    />
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: radius.pill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 20 },
  header: { height: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: 8 },
  headerButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  errorBanner: { flexDirection: "row", gap: 10, alignItems: "flex-start", padding: 14, borderRadius: 18, backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: colors.dangerLine },
  card: { backgroundColor: colors.paper, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.zinc200, padding: 18 },
  input: { height: 52, borderRadius: radius.md, backgroundColor: colors.paper, paddingHorizontal: 14, fontFamily: fonts.regular, fontSize: 16, color: colors.ink },
  segment: { flex: 1, height: 48, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, alignItems: "center", justifyContent: "center" },
});
