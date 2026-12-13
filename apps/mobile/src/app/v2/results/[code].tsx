import { useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Check, Download, Stethoscope, TriangleAlert } from "lucide-react-native";
import { V2_PANEL_NAME, v2Date, v2NextSteps, v2WhatItMeans } from "@petwealth/domain";
import { LoadError, T } from "@/components/ui";
import { absoluteUrl, errorMessage, keys, useApi, type LabReport } from "@/lib/api";
import { usePullRefresh } from "@/lib/pull-refresh";
import { AmountFound, Back, Card, Display, Eyebrow, FindingsBar, PAWP_URL, Page, PageLoading, PawpCard, SectionTitle, darkGradient, softShadow, v2 } from "@/components/v2/ui";

type Pathogen = LabReport["detected"][number];

/** A plain-language label under a pathogen's name, when the lab copy has one (not a quoted nickname). */
function plainName(p: Pathogen): string | null {
  const plain = p.tagName && !/["“]/.test(p.tagName) ? p.tagName : p.commonName;
  return plain && plain !== p.name ? plain : null;
}

export default function V2ResultScreen() {
  const code = decodeURIComponent(String(useLocalSearchParams<{ code: string }>().code));
  const api = useApi();
  const report = useQuery({ queryKey: keys.report(code), queryFn: () => api.get<LabReport>(`kits/${encodeURIComponent(code)}/report`) });
  const pull = usePullRefresh(report.refetch);

  if (report.isPending) return <PageLoading />;
  if (report.isError) return <LoadError message={errorMessage(report.error)} onRetry={() => report.refetch()} />;
  return <Result report={report.data} refreshing={pull.refreshing} onRefresh={pull.onRefresh} />;
}

function Result({ report, refreshing, onRefresh }: { report: LabReport; refreshing: boolean; onRefresh: () => void }) {
  const api = useApi();
  const insets = useSafeAreaInsets();
  const [downloading, setDownloading] = useState(false);
  const petName = report.pet.name ?? "your pet";
  const Pet = report.pet.name ?? "Your pet";
  const them = report.pet.sex === "female" ? "her" : report.pet.sex === "male" ? "him" : "them";
  const detected = report.detected;
  const n = detected.length;
  const tested = n + report.notDetected.length;
  const summary = { status: "ready" as const, tested, detected: n };

  async function downloadPdf() {
    setDownloading(true);
    try {
      const name = `Petwealth-${(report.pet.name ?? "Pet").replace(/[^A-Za-z0-9]+/g, "-")}-${report.kitCode}.pdf`;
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
    <Page tab="results" bleed refreshing={refreshing} onRefresh={onRefresh}>
      <LinearGradient colors={darkGradient} style={{ paddingTop: insets.top + 40, paddingHorizontal: 20, paddingBottom: 32 }}>
        <Back to="/results" light label="Back to results" />
        <Eyebrow light style={{ marginTop: 24 }}>
          {V2_PANEL_NAME[report.panel]} · {v2Date(report.releasedAt)} · {Pet}
        </Eyebrow>
        <Display size={44} color="#FFFFFF" style={{ marginTop: 8 }}>
          {n ? `${n} finding${n === 1 ? "" : "s"} to review` : "All clear"}
        </Display>
        <FindingsBar result={summary} style={{ marginTop: 20 }} />
        <T size={15} color="rgba(255,255,255,0.8)" style={{ marginTop: 12 }}>
          {n ? `${n} detected · ${tested - n} not detected · ${tested} tested` : `Nothing detected across the ${tested} targets we tested for.`}
        </T>
      </LinearGradient>

      <View style={{ paddingHorizontal: 20 }}>
        {n ? (
          <>
            <SectionTitle style={{ marginTop: 32 }}>Detected</SectionTitle>
            <View style={{ gap: 12 }}>
              {detected.map((f) => (
                <Card key={f.name}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#F26B1D" }} />
                    <T weight="bold" size={16.5} style={{ flex: 1, fontStyle: "italic" }}>
                      {f.name}
                    </T>
                    <View style={{ borderRadius: 999, backgroundColor: "rgba(242,107,29,0.1)", paddingHorizontal: 10, paddingVertical: 4 }}>
                      <T weight="bold" size={12} color="#B44A0E">
                        Detected
                      </T>
                    </View>
                  </View>
                  {plainName(f) ? (
                    <T size={13.5} color={v2.body} style={{ marginTop: 2, paddingLeft: 18 }}>
                      {plainName(f)}
                    </T>
                  ) : null}
                  {f.whatIsIt ? (
                    <T size={14.5} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
                      {f.whatIsIt}
                    </T>
                  ) : null}
                  <AmountFound ct={f.cq} />
                  {f.zoonotic ? (
                    <View style={{ marginTop: 12, flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 18, backgroundColor: "#FDF6E3", padding: 14 }}>
                      <T size={14} color="#8A4B0F" style={{ flex: 1, lineHeight: 21 }}>
                        <T weight="bold" size={14} color="#8A4B0F">
                          {f.name} can spread to people.
                        </T>{" "}
                        Wash your hands after handling {petName} or cleaning up after {them}.
                      </T>
                      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "#F6E3A8", alignItems: "center", justifyContent: "center" }}>
                        <TriangleAlert size={16} color="#B7791F" />
                      </View>
                    </View>
                  ) : null}
                  {f.symptoms?.length ? (
                    <T size={13.5} color={v2.body} style={{ marginTop: 12 }}>
                      <T weight="semibold" size={13.5}>
                        Signs to watch:
                      </T>{" "}
                      {f.symptoms.slice(0, 3).join(", ").toLowerCase()}
                    </T>
                  ) : null}
                  <Pressable
                    accessibilityRole="link"
                    onPress={() => void Linking.openURL(PAWP_URL)}
                    style={({ pressed }) => ({ marginTop: 16, minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 999, backgroundColor: pressed ? "#B89FFF" : v2.lilac, paddingHorizontal: 16 })}
                  >
                    <Stethoscope size={16} color={v2.ink} />
                    <T weight="semibold" size={14.5}>
                      Talk with a vet now
                    </T>
                  </Pressable>
                  <T size={12.5} color={v2.body} style={{ marginTop: 8, textAlign: "center" }}>
                    Licensed vets available 24/7. Powered by Pawp.
                  </T>
                </Card>
              ))}
            </View>
          </>
        ) : null}

        {report.notDetected.length ? (
          <>
            <SectionTitle style={{ marginTop: 32 }}>Not detected</SectionTitle>
            <T size={14.5} color={v2.body} style={{ marginTop: -4, marginBottom: 12, lineHeight: 22 }}>
              {n ? `We also tested ${petName}'s sample for these. None were found.` : `We tested ${petName}'s sample for each of these. None were found.`}
            </T>
            <View style={{ borderRadius: 24, backgroundColor: "#FFFFFF", paddingHorizontal: 20, ...softShadow }}>
              {report.notDetected.map((f, i) => (
                <View key={f.name} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: v2.line }}>
                  <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(47,168,102,0.15)", alignItems: "center", justifyContent: "center" }}>
                    <Check size={14} strokeWidth={3} color="#1E7A48" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T size={15} style={{ fontStyle: "italic", lineHeight: 21 }}>
                      {f.name}
                    </T>
                    {plainName(f) ? (
                      <T size={13} color={v2.body} style={{ lineHeight: 18 }}>
                        {plainName(f)}
                      </T>
                    ) : null}
                  </View>
                  <T size={13} color={v2.body}>
                    Not detected
                  </T>
                </View>
              ))}
            </View>
          </>
        ) : null}

        <SectionTitle style={{ marginTop: 32 }}>What it means</SectionTitle>
        <T size={15} color={v2.body} style={{ lineHeight: 24 }}>
          {v2WhatItMeans(report.panel, n, petName)}
        </T>

        <SectionTitle style={{ marginTop: 32 }}>Next steps</SectionTitle>
        <View style={{ gap: 12 }}>
          {v2NextSteps(report.panel, n).map((s, i) => (
            <View key={s.title} style={{ flexDirection: "row", gap: 16, borderRadius: 24, backgroundColor: "#FFFFFF", padding: 16, ...softShadow }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
                <T weight="bold" size={15} color="#FFFFFF">
                  {i + 1}
                </T>
              </View>
              <View style={{ flex: 1 }}>
                <T weight="bold" size={15.5}>
                  {s.title}
                </T>
                <T size={14} color={v2.body} style={{ lineHeight: 21 }}>
                  {s.body}
                </T>
              </View>
            </View>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: downloading }}
          disabled={downloading}
          onPress={downloadPdf}
          style={({ pressed }) => ({ marginTop: 32, minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 999, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: v2.ringLine, paddingHorizontal: 24, opacity: pressed ? 0.85 : 1 })}
        >
          {downloading ? <ActivityIndicator color={v2.ink} /> : <Download size={20} color={v2.ink} />}
          <T weight="semibold" size={16}>
            Download the full report (PDF)
          </T>
        </Pressable>
        <T size={13} color={v2.body} style={{ marginTop: 8, textAlign: "center" }}>
          Bring it to {petName}&apos;s next vet visit, or forward it to your vet.
        </T>

        <PawpCard style={{ marginTop: 32 }} />
      </View>
    </Page>
  );
}
