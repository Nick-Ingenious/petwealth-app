import { useMemo, useRef, useState, type ComponentRef } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { Redirect, Stack, router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowRight, ArrowUpRight, ChevronRight, Menu, PencilLine, Search, X } from "lucide-react-native";
import { kitDisplayName, type KitStatus } from "@petwealth/domain";
import { Display, PetAvatar, T } from "@/components/ui";
import { keys, useApi, type Home, type HomeKit } from "@/lib/api";
import { setChoseClassic, useChoseClassic } from "@/lib/app-choice";
import { useOpenPendingKit } from "@/lib/pending-kit";
import { usePullRefresh } from "@/lib/pull-refresh";
import { colors, fonts, shadow } from "@/lib/theme";

type Tab = "all" | "registered" | "processing" | "completed";

const PAWP_URL = "https://app.pawp.com/partner/petwealth/otp/";
const STORE_URL = "https://petwealth.com";
const EXPLORE_URL = "https://petwealth.com/collections/all";

const CHIP: Record<Exclude<Tab, "all">, { label: string; bg: string; fg: string }> = {
  registered: { label: "Registered", bg: "#F1F5F9", fg: "#334155" },
  processing: { label: "Processing", bg: "#FFF7ED", fg: "#C2410C" },
  completed: { label: "Results Ready", bg: colors.successBg, fg: colors.success },
};
/** Closed out by our team (damaged or lost in transit, or no result): listed with the completed tests. */
const CLOSED_CHIP = { label: "Closed", bg: "#F1F5F9", fg: "#64748B" };
const chipFor = (r: Row) => (r.closed ? CLOSED_CHIP : CHIP[r.group]);

const TABS: { key: Tab; label: string }[] = [
  { key: "all", label: "All Tests" },
  { key: "registered", label: "Registered" },
  { key: "processing", label: "Processing" },
  { key: "completed", label: "Completed" },
];

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

/** Same buckets as the portal: registered until the lab has it, processing at the lab, completed when results are out. */
function groupFor(status: KitStatus | string): Exclude<Tab, "all"> {
  if (status === "completed" || status === "closed") return "completed";
  if (status === "received_at_lab" || status === "processing" || status === "rerun") return "processing";
  return "registered";
}

function greetingFor(firstName: string | null, now = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/New_York" }).format(now));
  const period = hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 18 ? "afternoon" : "evening";
  const name = firstName?.trim().split(/\s+/)[0];
  return name && !name.includes("@") ? `Good ${period}, ${name}` : `Good ${period}`;
}

interface Row {
  code: string;
  href: Href;
  petName: string | null;
  petPhoto: string | null;
  species: "dog" | "cat";
  kitName: string;
  date: string;
  group: Exclude<Tab, "all">;
  closed: boolean;
  hasResults: boolean;
}

function toRows(home: Home): Row[] {
  return [...home.activeKits, ...home.completedKits, ...(home.closedKits ?? [])]
    .map((k: HomeKit) => ({
      code: k.code,
      href: (k.hasResults ? `/kits/${encodeURIComponent(k.code)}/results` : `/kits/${encodeURIComponent(k.code)}`) as Href,
      petName: k.pet?.name ?? null,
      petPhoto: k.pet?.photoUrl ?? null,
      species: k.species,
      kitName: kitDisplayName(k.species, k.panel),
      registeredAt: k.activatedAt ?? k.statusChangedAt,
      group: groupFor(k.status),
      closed: k.status === "closed",
      hasResults: k.hasResults,
    }))
    .sort((a, b) => new Date(b.registeredAt).getTime() - new Date(a.registeredAt).getTime())
    .map(({ registeredAt, ...r }) => ({ ...r, date: dateFmt.format(new Date(registeredAt)) }));
}

/** Who the vet card talks about: the one pet with results, or "your pets". */
function vetHeadline(rows: Row[]): string {
  const withResults = rows.filter((r) => r.hasResults);
  const names = [...new Set((withResults.length ? withResults : rows).map((r) => r.petName).filter((n): n is string => Boolean(n)))];
  const who = names.length === 1 ? (names[0]!.length > 14 ? names[0]!.slice(0, 13) + "…" : names[0]!) : null;
  if (withResults.length) return `Looking for personalized guidance with ${who ? `${who}’s` : "your pets’"} results?`;
  return `Looking for personalized guidance for ${who ?? "your pets"}?`;
}

const open = (url: string) => Linking.openURL(url);

// ── Hero slides ──────────────────────────────────────────────────────────

function TestsSlide({ width, top, greeting, counts }: { width: number; top: number; greeting: string; counts: Record<Tab, number> }) {
  return (
    <View style={{ width, height: "100%", overflow: "hidden" }}>
      <Image source={require("../../assets/home/hero-dog.jpg")} style={StyleSheet.absoluteFill} contentFit="cover" />
      <LinearGradient colors={["#0E2A30", "rgba(14,70,85,0.76)"]} locations={[0.05, 0.475]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.85 }} style={StyleSheet.absoluteFill} />
      <View style={{ paddingHorizontal: 20, paddingTop: top + 88 }}>
        <Display size={28} color="#FFFFFF">
          {greeting}
        </Display>
        <T weight="medium" size={21} color="rgba(255,255,255,0.85)" style={{ marginTop: 8, letterSpacing: -0.6, lineHeight: 31 }}>
          Let&apos;s check in on your pets&apos; health.
        </T>
        <View style={{ marginTop: 32, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", overflow: "hidden" }}>
          <BlurView intensity={12} tint="dark" style={{ paddingHorizontal: 24, paddingVertical: 20 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 24 }}>
              <Image source={require("../../assets/home/wordmark-plain-white.svg")} style={{ width: 118, height: 23 }} contentFit="contain" accessibilityLabel="petwealth" />
              <T style={{ fontFamily: fonts.display, fontSize: 24, fontStyle: "italic", color: "#FFFFFF", letterSpacing: -0.5 }}>tests</T>
            </View>
            <View style={{ gap: 12, marginBottom: 24 }}>
              {(
                [
                  [counts.registered, "Registered tests", "semibold"],
                  [counts.processing, "Tests processing", "medium"],
                  [counts.completed, "Test results ready", "regular"],
                ] as const
              ).map(([n, label, weight]) => (
                <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <T weight="semibold" size={25} color="#FFFFFF" style={{ fontVariant: ["tabular-nums"] }}>
                    {n}
                  </T>
                  <T weight={weight} size={18} color="#FFFFFF">
                    {label}
                  </T>
                </View>
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/register")}
              style={{ alignSelf: "flex-start", height: 44, justifyContent: "center", paddingHorizontal: 20, borderRadius: 999, borderWidth: 1, borderColor: "rgba(255,255,255,0.3)", backgroundColor: "rgba(255,255,255,0.1)" }}
            >
              <T weight="semibold" size={14} color="#FFFFFF">
                Register New Kit
              </T>
            </Pressable>
          </BlurView>
        </View>
      </View>
    </View>
  );
}

function PawpSlide({ width }: { width: number }) {
  return (
    <LinearGradient colors={["#EAC8F4", "#938FDA"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.85 }} style={{ width, height: "100%", alignItems: "center", justifyContent: "center", paddingHorizontal: 24, paddingTop: 56, paddingBottom: 80 }}>
      <Image source={require("../../assets/report/pawp-phone.png")} style={{ width: "100%", maxWidth: 280, aspectRatio: 599 / 399, borderRadius: 20 }} contentFit="contain" />
      <T weight="bold" size={11} color="#6F6A64" style={{ marginTop: 16, letterSpacing: 1.1, textTransform: "uppercase" }}>
        Need help?
      </T>
      <Display size={24} color="#5B3FA8" style={{ marginTop: 4, textAlign: "center" }}>
        24/7 Vet Support is Available
      </Display>
      <T size={14} color="#4B5563" style={{ marginTop: 8, textAlign: "center", lineHeight: 21 }}>
        Our vets can assess symptoms, advise if ER is needed, prescribe medications and help you prepare.
      </T>
      <PillLink label="Ask a Vet Anything" onPress={() => open(PAWP_URL)} />
    </LinearGradient>
  );
}

function ExploreSlide({ width }: { width: number }) {
  return (
    <View style={{ width, height: "100%", alignItems: "center", justifyContent: "center", backgroundColor: colors.stone, paddingHorizontal: 24, paddingTop: 56, paddingBottom: 80 }}>
      <Image source={require("../../assets/home/explore-box.png")} style={{ height: 176, width: "100%" }} contentFit="contain" />
      <Display size={26} style={{ marginTop: 8, textAlign: "center" }}>
        More Answers. Better Care.
      </Display>
      <T size={14} color="#4B5563" style={{ marginTop: 8, maxWidth: 330, textAlign: "center", lineHeight: 21 }}>
        You don&apos;t have to wait for symptoms to start asking questions. Explore at-home testing for a clearer picture of your pet&apos;s health.
      </T>
      <PillLink label="Explore Health Tests" dark onPress={() => open(EXPLORE_URL)} />
    </View>
  );
}

function PillLink({ label, onPress, dark }: { label: string; onPress: () => void; dark?: boolean }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={{ marginTop: 16, height: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 24, borderRadius: 999, backgroundColor: dark ? colors.ink : "#FFFFFF" }}
    >
      <T weight="semibold" size={14} color={dark ? "#FFFFFF" : colors.ink}>
        {label}
      </T>
      <ArrowRight size={16} color={dark ? "#FFFFFF" : colors.ink} />
    </Pressable>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────

export default function Dashboard() {
  const api = useApi();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const home = useQuery({ queryKey: keys.home, queryFn: () => api.get<Home>("home") });
  const pull = usePullRefresh(home.refetch);
  // A kit scanned with the phone's camera (see /activate): confirm it now that they're in.
  useOpenPendingKit();
  const [slide, setSlide] = useState(0);
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const track = useRef<ComponentRef<typeof ScrollView>>(null);
  const choseClassic = useChoseClassic();

  const rows = useMemo(() => (home.data ? toRows(home.data) : []), [home.data]);
  const counts = useMemo(() => {
    const c: Record<Tab, number> = { all: rows.length, registered: 0, processing: 0, completed: 0 };
    for (const r of rows) c[r.group]++;
    return c;
  }, [rows]);
  // Still setting up their account (a new sign-up, or a Google/Apple login that opened the app here).
  if (home.data?.profile.needsOnboarding) return <Redirect href="/onboarding" />;
  // The new app opens by default for anyone the APP_V2 flag lets in, unless they switched back.
  if (home.data?.features?.appV2 && choseClassic === false) return <Redirect href="/v2" />;
  // Still reading that choice (a moment, once per launch): don't flash today's Home first.
  if (home.data?.features?.appV2 && choseClassic === undefined) return <View style={{ flex: 1, backgroundColor: colors.canvas }} />;
  const q = query.trim().toLowerCase();
  const visible = rows.filter((r) => (tab === "all" || r.group === tab) && (!q || (r.petName ?? "").toLowerCase().includes(q)));
  const light = slide !== 0;
  const fg = light ? colors.ink : "#FFFFFF";

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={{ paddingBottom: insets.bottom + 48 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={colors.ink} />}
    >
      {/* Light clock and battery over the dark hero slide. */}
      <Stack.Screen options={{ statusBarStyle: light ? "dark" : "light" }} />
      {/* Hero carousel */}
      <View style={{ height: 555 + insets.top, backgroundColor: colors.ink }}>
        <ScrollView
          ref={track}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setSlide(Math.round(e.nativeEvent.contentOffset.x / width))}
          contentContainerStyle={{ paddingTop: 0 }}
        >
          <TestsSlide width={width} top={insets.top} greeting={greetingFor(home.data?.profile.firstName ?? null)} counts={counts} />
          <PawpSlide width={width} />
          <ExploreSlide width={width} />
        </ScrollView>
        <View style={{ position: "absolute", left: 20, right: 12, top: insets.top + 12, height: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Image
            source={light ? require("../../assets/brand/logo-dark.svg") : require("../../assets/home/wordmark-white.png")}
            style={{ width: 136, height: 22 }}
            contentFit="contain"
            accessibilityLabel="Petwealth"
          />
          <View style={{ flexDirection: "row" }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Register a kit" onPress={() => router.push("/register")} style={styles.iconButton}>
              <PencilLine size={24} color={fg} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Open menu" onPress={() => router.push("/account")} style={styles.iconButton}>
              <Menu size={28} color={fg} />
            </Pressable>
          </View>
        </View>
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 54, flexDirection: "row", justifyContent: "center", gap: 8 }}>
          {[0, 1, 2].map((i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`Show slide ${i + 1}`}
              hitSlop={10}
              onPress={() => {
                track.current?.scrollTo({ x: i * width, animated: true });
                setSlide(i);
              }}
              style={{ height: 4, width: 8, borderRadius: 2, backgroundColor: i === slide ? fg : light ? "rgba(25,36,43,0.3)" : "rgba(255,255,255,0.55)" }}
            />
          ))}
        </View>
      </View>

      {/* Sheet */}
      <View style={{ marginTop: -25, borderTopLeftRadius: 18, borderTopRightRadius: 18, backgroundColor: colors.canvas, paddingHorizontal: 14, paddingTop: 12, gap: 14 }}>
        {/* Anyone the portal's APP_V2 flag lets in who switched back; hidden for everyone else. */}
        {home.data?.features?.appV2 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setChoseClassic(false);
              router.replace("/v2");
            }}
            style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 999, backgroundColor: colors.lilac, paddingHorizontal: 20 }}
          >
            <T weight="semibold" size={15} style={{ flex: 1 }}>
              Try the new app (preview)
            </T>
            <ArrowRight size={18} color={colors.ink} />
          </Pressable>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }} style={{ borderRadius: 999, backgroundColor: colors.tabTrack }}>
          <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 4, padding: 4, flexGrow: 1 }}>
            {TABS.map((t) => {
              const active = tab === t.key;
              return (
                <Pressable
                  key={t.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setTab(t.key)}
                  style={[{ height: 40, flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingLeft: 14, paddingRight: 10, borderRadius: 999 }, active && { backgroundColor: "#FFFFFF", ...shadow.card }]}
                >
                  <T weight="semibold" size={13.5} color={active ? colors.inkSoft : colors.muted}>
                    {t.label}
                  </T>
                  <View style={{ minWidth: 22, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, backgroundColor: active ? colors.ink : "#E7DFD4", alignItems: "center" }}>
                    <T weight="bold" size={11} color={active ? "#FFFFFF" : colors.muted}>
                      {counts[t.key]}
                    </T>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        {rows.length ? (
          <>
            <View style={styles.search}>
              <Search size={16} color={colors.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search by pet name"
                accessibilityLabel="Search by pet name"
                placeholderTextColor={colors.faint}
                style={{ flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.ink }}
              />
              {query ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => setQuery("")}>
                  <X size={16} color={colors.muted} />
                </Pressable>
              ) : null}
            </View>

            {visible.length ? (
              <View style={{ gap: 4 }}>
                {visible.map((r) => (
                  <Pressable key={r.code} accessibilityRole="button" accessibilityLabel={`${r.petName ?? "Your pet"}, ${chipFor(r).label}, ${r.kitName}`} onPress={() => router.push(r.href)} style={styles.row}>
                    <PetAvatar name={r.petName} photoUrl={r.petPhoto} species={r.species} size={72} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <T weight="bold" size={15} color={colors.inkSoft} numberOfLines={1} style={{ flexShrink: 1 }}>
                          {r.petName ?? "Your pet"}
                        </T>
                        <View style={{ borderRadius: 7, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: chipFor(r).bg }}>
                          <T weight="bold" size={11} color={chipFor(r).fg} style={{ lineHeight: 15 }}>
                            {chipFor(r).label}
                          </T>
                        </View>
                      </View>
                      <T size={13} color={colors.body} numberOfLines={1} style={{ marginTop: 4 }}>
                        {[r.date, r.kitName].filter(Boolean).join(" • ")}
                      </T>
                    </View>
                    <View style={styles.arrow}>
                      <ArrowUpRight size={24} color={colors.ink} strokeWidth={2.5} />
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : q ? (
              <View style={{ paddingVertical: 24, alignItems: "center" }}>
                <T size={14} color={colors.muted}>
                  No tests match “{query.trim()}”.
                </T>
                <Pressable accessibilityRole="button" onPress={() => setQuery("")} style={styles.smallOutline}>
                  <T weight="semibold" size={14}>
                    Show all tests
                  </T>
                </Pressable>
              </View>
            ) : (
              <T size={13} color={colors.muted} style={{ paddingVertical: 24, textAlign: "center" }}>
                No tests in this tab yet.
              </T>
            )}
          </>
        ) : (
          <View style={{ alignItems: "center", borderRadius: 16, backgroundColor: "#FFFFFF", paddingHorizontal: 20, paddingVertical: 32 }}>
            <Image source={require("../../assets/home/empty-state-illustration.png")} style={{ width: "100%", maxWidth: 316, aspectRatio: 317 / 237 }} contentFit="contain" />
            <Display size={26} color="#1E293B" style={{ marginTop: 16, textAlign: "center", lineHeight: 32 }}>
              Start with your pet&apos;s first health check
            </Display>
            <T size={14.5} color={colors.body} style={{ marginTop: 8, textAlign: "center", lineHeight: 21 }}>
              Understand what&apos;s happening beneath the surface, before symptoms appear.
            </T>
            <View style={{ marginTop: 20, flexDirection: "row", gap: 12, width: "100%" }}>
              <Pressable accessibilityRole="link" onPress={() => open(STORE_URL)} style={[styles.halfButton, { borderWidth: 1, borderColor: colors.ink }]}>
                <T weight="semibold" size={14}>
                  Order Test Kit
                </T>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.push("/register")} style={[styles.halfButton, { backgroundColor: colors.ink, flexDirection: "row", gap: 4 }]}>
                <T weight="semibold" size={14} color="#FFFFFF">
                  Register New Kit
                </T>
                <ArrowRight size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        )}

        {/* Recommendations */}
        <View style={{ gap: 12, paddingTop: 16 }}>
          <T weight="bold" size={14.5}>
            Recommendations
          </T>
          <LinearGradient colors={["#EAC8F4", "#EAC8F4", "#DEDCFC"]} locations={[0, 0.649, 0.99]} style={{ borderRadius: 25, padding: 20, alignItems: "center" }}>
            <Image source={require("../../assets/report/pawp-phone.png")} style={{ width: "100%", maxWidth: 288, aspectRatio: 599 / 399 }} contentFit="contain" />
            <Display size={24} color="#351C6F" style={{ marginTop: 12, textAlign: "center" }}>
              {vetHeadline(rows)}
            </Display>
            <T size={14} color="#4B5563" style={{ marginTop: 8, textAlign: "center" }}>
              Schedule a call with our licensed 24/7 tele-vet via Pawp.
            </T>
            <Pressable accessibilityRole="link" onPress={() => open(PAWP_URL)} style={[styles.fullPill, { backgroundColor: "#FFFFFF" }]}>
              <T weight="semibold" size={14}>
                Ask a Vet Anything
              </T>
              <ArrowRight size={16} color={colors.ink} />
            </Pressable>
          </LinearGradient>
          <Pressable accessibilityRole="link" onPress={() => open(STORE_URL)} style={styles.shortcut}>
            <Image source={require("../../assets/home/shortcut-tube.png")} style={{ width: 40, height: 40 }} contentFit="contain" />
            <T weight="semibold" size={14.5} color={colors.inkSoft} style={{ flex: 1 }}>
              Purchase a health panel
            </T>
            <ChevronRight size={20} color="#6F6963" />
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push("/register")} style={styles.shortcut}>
            <Image source={require("../../assets/home/shortcut-kit.png")} style={{ width: 53, height: 40 }} contentFit="contain" />
            <T weight="semibold" size={14.5} color={colors.inkSoft} style={{ flex: 1 }}>
              Activate another kit
            </T>
            <ChevronRight size={20} color="#6F6963" />
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  search: { height: 50, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.field, backgroundColor: "#FFFFFF", paddingHorizontal: 14 },
  row: { height: 96, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, backgroundColor: "#FFFFFF", padding: 12, ...shadow.card },
  arrow: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: colors.lineSoft, backgroundColor: "#FFFDFA", alignItems: "center", justifyContent: "center" },
  smallOutline: { marginTop: 12, height: 40, justifyContent: "center", paddingHorizontal: 20, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: "#FFFFFF" },
  halfButton: { flex: 1, height: 48, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  fullPill: { marginTop: 16, height: 44, alignSelf: "stretch", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 999 },
  shortcut: { height: 64, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, backgroundColor: colors.shortcut, paddingHorizontal: 16 },
});
