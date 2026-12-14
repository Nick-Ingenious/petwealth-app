/**
 * A kit's results: native port of the customer report (packages/lab-report/src/report-view.tsx),
 * with the same copy and sections. The PDF comes from the portal's /api/kits/<code>/report.
 */
import { useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { ArrowRight, CalendarDays, ChevronLeft, Download, FlaskConical, Info, Sparkles, TestTube2 } from "lucide-react-native";
import { absoluteUrl, errorMessage, keys, useApi, type LabReport } from "@/lib/api";
import { AuthedImage, Display, LoadError, Loading, T } from "@/components/ui";
import { usePullRefresh } from "@/lib/pull-refresh";
import { colors } from "@/lib/theme";
import {
  CLINICAL_SIGNS,
  CT_EXPLAINER,
  DISCLAIMER,
  PANEL_TITLE,
  SPECIMEN,
  STORY_BODY,
  SUPPORT_EMAIL,
  formatAge,
  formatSex,
  formatWeight,
  heroBody,
  heroButton,
  heroTitle,
  whyWeRan,
} from "@/components/report/copy";
import { AskAVet, CareTab, EmergencySigns, InfoCard, KitJourney, KitLinks, NextTestCard, PathogenCard, fmt, openVet } from "@/components/report/sections";
import { PlanCard, ReferCard } from "@/components/revenue/ui";
import { REVENUE_MOCKUPS } from "@/lib/mockups";
import { statusBar } from "@/lib/status-bar";

const HEADER_TINT = {
  oral: "rgba(168,85,247,0.3)",
  fecal: "rgba(245,158,11,0.3)",
  respiratory: "rgba(20,184,166,0.3)",
} as const;

/** Web: linear-gradient(112deg / 110deg, ...). */
const HERO_GRADIENT = {
  needs_attention: { colors: ["#F2E93E", "#DFC116", "#D88220", "#B54707"] as const, locations: [0.03, 0.28, 0.55, 0.81] as const },
  clean: { colors: ["#6C8C86", "#4C8770", "#2E6A56"] as const, locations: [0, 0.55, 1] as const },
} as const;

export default function ResultsScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const api = useApi();
  const report = useQuery({ queryKey: keys.report(code), queryFn: () => api.get<LabReport>(`kits/${encodeURIComponent(code)}/report`) });
  const pull = usePullRefresh(report.refetch);

  if (report.isPending) return <Loading />;
  if (report.isError) return <LoadError message={errorMessage(report.error)} onRetry={() => report.refetch()} />;
  return <Report report={report.data} refreshing={pull.refreshing} onRefresh={pull.onRefresh} />;
}

function Report({ report, refreshing, onRefresh }: { report: LabReport; refreshing: boolean; onRefresh: () => void }) {
  const insets = useSafeAreaInsets();
  const api = useApi();
  const [tab, setTab] = useState<"overview" | "care">("overview");
  const [downloading, setDownloading] = useState(false);
  const pet = report.pet;
  const clean = report.status === "clean";
  const total = report.detected.length + report.notDetected.length;
  const panelTitle = PANEL_TITLE[report.panel];
  const ai = report.aiSummary;
  const [lead, rest] = ai ? [ai.summary, ""] : heroBody(clean, report.detected.length, pet.name);
  const meaningFor = (name: string) => ai?.findings.find((f) => f.name.toLowerCase() === name.toLowerCase())?.meaning ?? null;
  const meta = [pet.breed, formatAge(pet.dateOfBirth), formatWeight(pet.weightLbs), formatSex(pet.sex)].filter(Boolean).join(" · ");
  const collected = fmt(report.journey.collectedAt);
  const hero = HERO_GRADIENT[report.status];

  async function downloadPdf() {
    setDownloading(true);
    try {
      const name = `Petwealth-${(pet.name ?? "Pet").replace(/[^A-Za-z0-9]+/g, "-")}-${report.kitCode}.pdf`;
      const dest = new File(Paths.cache, name);
      if (dest.exists) dest.delete();
      const task = File.createDownloadTask(absoluteUrl(`/api/kits/${encodeURIComponent(report.kitCode)}/report`), dest, { headers: await api.authHeaders() });
      const file = await task.downloadAsync();
      if (!file) throw new Error("download cancelled");
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Share report" });
      }
    } catch {
      Alert.alert("We couldn't download your report", "Check your connection and try again.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      {/* Light clock and battery over the dark report header. */}
      <Stack.Screen options={statusBar("light")} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#FFFFFF" />}
        style={{ backgroundColor: colors.canvas }}
      >
        {/* Header: pet photo (or a panel-tinted backdrop) under a dark shade. */}
        <View style={[s.header, { paddingTop: insets.top + 16 }]}>
          {pet.photoUrl ? <AuthedImage path={pet.photoUrl} style={StyleSheet.absoluteFill} /> : null}
          <LinearGradient
            colors={pet.photoUrl ? ["rgba(6,29,35,0)", "#061D23"] : [HEADER_TINT[report.panel], "rgba(0,0,0,0.8)"]}
            locations={pet.photoUrl ? [0.24, 1] : [0, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to kit"
              onPress={() => (router.canGoBack() ? router.back() : router.replace({ pathname: "/kits/[code]", params: { code: report.kitCode } }))}
              style={s.roundButton}
            >
              <ChevronLeft size={20} color="#FFFFFF" />
            </Pressable>
            <T weight="semibold" size={18} color="#FFFFFF" numberOfLines={2} style={{ flex: 1, textAlign: "center" }}>
              {pet.name ?? "Your pet"}&apos;s {panelTitle} Health Report
            </T>
            <Pressable accessibilityRole="button" accessibilityLabel="Download report" onPress={downloading ? undefined : downloadPdf} style={s.roundButton}>
              {downloading ? <ActivityIndicator color="#FFFFFF" /> : <Download size={20} color="#FFFFFF" />}
            </Pressable>
          </View>
          <Display size={60} color="#FFFFFF" numberOfLines={1} style={{ marginTop: 64, letterSpacing: -1.2, lineHeight: 66 }}>
            {pet.name ?? "Your pet"}
          </Display>
          {meta ? (
            <T size={14} color="#F1F5F9" style={{ marginTop: 4 }}>
              {meta}
            </T>
          ) : null}
          <View style={{ marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {collected ? (
              <View style={s.metaChip}>
                <CalendarDays size={16} color="#F1F5F9" />
                <T size={14} color="#F1F5F9">
                  {collected}
                </T>
              </View>
            ) : null}
            <View style={s.metaChip}>
              <TestTube2 size={16} color="#F1F5F9" />
              <T size={14} color="#F1F5F9">
                {report.kitCode}
              </T>
            </View>
          </View>
        </View>

        <View style={s.sheet}>
          <View accessibilityRole="tablist" style={s.tabs}>
            {(
              [
                ["overview", "Overview"],
                ["care", "Care & Next Steps"],
              ] as const
            ).map(([key, label]) => {
              const on = tab === key;
              return (
                <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setTab(key)} style={[s.tab, on ? s.tabOn : null]}>
                  <T weight="semibold" size={14} color={on ? colors.ink : colors.muted}>
                    {label}
                  </T>
                </Pressable>
              );
            })}
          </View>

          <View style={{ marginTop: 16 }}>
            {tab === "overview" ? (
              <View style={{ gap: 16 }}>
                {/* Status hero */}
                <LinearGradient colors={hero.colors} locations={hero.locations} start={{ x: 0, y: 0.3 }} end={{ x: 1, y: 0.7 }} style={s.hero}>
                  <T weight="semibold" size={12} color="rgba(255,255,255,0.8)" style={{ textTransform: "uppercase", letterSpacing: 1.44, textAlign: "center" }}>
                    {panelTitle} health status
                  </T>
                  <View style={s.heroIcon}>
                    <FlaskConical size={20} color="#FFFFFF" />
                  </View>
                  <Display size={32} color="#FFFFFF" style={{ marginTop: 12, textAlign: "center" }}>
                    {heroTitle(clean, pet.name)}
                  </Display>
                  <T size={14} color="#FFFFFF" style={{ marginTop: 12, textAlign: "center", lineHeight: 20 }}>
                    {lead}
                    {rest ? `\n${rest}` : ""}
                  </T>
                  <Pressable accessibilityRole="link" onPress={openVet} style={s.heroButton}>
                    <T weight="semibold" size={14} color="#FFFDFA">
                      {heroButton(clean)}
                    </T>
                    <ArrowRight size={16} color="#FFFDFA" />
                  </Pressable>
                  <T size={14} color="#FFFFFF" style={{ marginTop: 12, textAlign: "center" }}>
                    <T weight="bold" size={14} color="#FFFFFF">
                      Connect with a licensed vet in minutes.
                    </T>{" "}
                    <T weight="medium" size={14} color="#FFFFFF">
                      No appointment needed.
                    </T>
                  </T>
                </LinearGradient>

                {/* Count */}
                <View style={s.whiteCard}>
                  <Display size={30} style={{ textAlign: "center" }}>
                    {report.detected.length} of {total}
                  </Display>
                  <T weight="semibold" size={14} style={{ textAlign: "center" }}>
                    Pathogens Detected
                  </T>
                  {report.detected.length ? (
                    <T size={14} color={colors.body} style={{ marginTop: 12, lineHeight: 22 }}>
                      {CLINICAL_SIGNS}
                    </T>
                  ) : null}
                </View>

                {/* Pathogen profile */}
                {total ? (
                  <View>
                    <Display size={24} color="#1F2937" style={{ marginTop: 16 }}>
                      Complete Pathogen Profile
                    </Display>
                    <T size={14} color={colors.muted} style={{ marginTop: 4 }}>
                      {[`${total} strain${total === 1 ? "" : "s"} tested via qPCR`, SPECIMEN[report.panel], collected ? `Collected ${collected}` : null].filter(Boolean).join(" · ")}
                    </T>
                    <View style={{ marginTop: 16, gap: 12 }}>
                      {report.detected.map((p) => (
                        <PathogenCard key={p.name} p={p} petName={pet.name} defaultOpen meaning={meaningFor(p.name)} />
                      ))}
                      {report.notDetected.map((p) => (
                        <PathogenCard key={p.name} p={p} petName={pet.name} defaultOpen={false} />
                      ))}
                    </View>
                  </View>
                ) : null}

                <AskAVet petName={pet.name} />

                <InfoCard icon={<Info size={20} color={colors.ink} />} title="What do CT values mean?" style={{ borderWidth: 1, borderColor: "#E2DAD0", backgroundColor: "#F8F2EA" }}>
                  {CT_EXPLAINER}
                </InfoCard>
                <InfoCard icon={<FlaskConical size={20} color={colors.ink} />} title="Why we ran this check" style={{ backgroundColor: "#F3F0EB" }}>
                  {whyWeRan(report.species, report.panel, total, pet.name)}
                </InfoCard>

                <NextTestCard base={report.journey.collectedAt ?? report.releasedAt} />
                {REVENUE_MOCKUPS ? (
                  <>
                    <PlanCard variant="results" panel={report.panel} />
                    <ReferCard variant="results" />
                  </>
                ) : null}

                <View style={{ borderRadius: 12, backgroundColor: "#F4F0FF", padding: 20, alignItems: "center" }}>
                  <Sparkles size={24} color="#5B21B6" />
                  <Display size={18} color="#020617" style={{ marginTop: 8, textAlign: "center" }}>
                    Every test tells a story.
                  </Display>
                  <T weight="medium" size={14} color="#1F2937" style={{ marginTop: 4, textAlign: "center" }}>
                    {STORY_BODY}
                  </T>
                </View>

                <EmergencySigns panel={report.panel} />
                <KitJourney report={report} />
                <KitLinks report={report} />
              </View>
            ) : (
              <CareTab report={report} />
            )}
          </View>

          <View style={{ marginTop: 40, gap: 8, alignItems: "center" }}>
            <T weight="bold" size={14} style={{ textAlign: "center" }}>
              Questions?{" "}
              <T weight="bold" size={14} style={{ textDecorationLine: "underline" }} onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} accessibilityRole="link">
                {SUPPORT_EMAIL}
              </T>
            </T>
            <T size={14} color="#6A7282" style={{ textAlign: "center" }}>
              {DISCLAIMER}
            </T>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  header: { overflow: "hidden", backgroundColor: "#061D23", paddingHorizontal: 16, paddingBottom: 48 },
  roundButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  metaChip: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 6, backgroundColor: "rgba(255,255,255,0.2)", paddingHorizontal: 8, paddingVertical: 2 },
  sheet: { marginTop: -24, borderTopLeftRadius: 18, borderTopRightRadius: 18, backgroundColor: colors.canvas, paddingHorizontal: 16, paddingTop: 16 },
  tabs: { flexDirection: "row", borderRadius: 999, backgroundColor: colors.line, padding: 4 },
  tab: { flex: 1, height: 44, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  tabOn: { backgroundColor: "#FFFFFF", shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  hero: { borderRadius: 18, padding: 24, alignItems: "center", shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  heroIcon: { marginTop: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center" },
  heroButton: { marginTop: 20, height: 40, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.25)", paddingHorizontal: 20 },
  whiteCard: { borderRadius: 18, backgroundColor: "#FFFFFF", padding: 20 },
});
