import { useEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, Linking, RefreshControl, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Info, TestTube2 } from "lucide-react-native";
import { PANEL_LABEL } from "@petwealth/domain";
import { Button, Header, KitImage, LoadError, Loading, T } from "@/components/ui";
import { COLLECT, PACK, Rows } from "@/components/kit/instructions";
import { ChangePet } from "@/components/kit/change-pet";
import { ShipDetails } from "@/components/kit/ship-details";
import { BookletRef, Locked, NextStep, Step, Tip, type StepState } from "@/components/kit/steps";
import { ApiError, errorMessage, keys, useApi, type Kit } from "@/lib/api";
import { SUPPORT_EMAIL } from "@/components/report/copy";
import { usePullRefresh } from "@/lib/pull-refresh";
import { colors } from "@/lib/theme";

type JourneyStep = Kit["journey"]["step"];

/** Packing has no server status, so "I've packed the mailer" is remembered on this device. */
const packedKey = (code: string) => `pw-packed.${code.replace(/[^A-Za-z0-9._-]/g, "")}`;

export default function KitScreen() {
  const params = useLocalSearchParams<{ code: string; registered?: string }>();
  const code = decodeURIComponent(String(params.code));
  const registered = Boolean(params.registered);
  const api = useApi();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const kitQuery = useQuery({ queryKey: keys.kit(code), queryFn: () => api.get<Kit>(`kits/${encodeURIComponent(code)}`) });
  const pull = usePullRefresh(kitQuery.refetch);

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const stepsTop = useRef(0);
  const scrollTo = useRef<number | null>(null);
  const [packed, setPacked] = useState(false);

  useEffect(() => {
    SecureStore.getItemAsync(packedKey(code))
      .then((v) => setPacked(v === "1"))
      .catch(() => {});
  }, [code]);

  const collected = useMutation({
    mutationFn: () => api.post(`kits/${encodeURIComponent(code)}/collected`),
    onSuccess: async () => {
      scrollTo.current = 3;
      await Promise.all([qc.invalidateQueries({ queryKey: keys.kit(code) }), qc.invalidateQueries({ queryKey: keys.home })]);
    },
  });

  const markPacked = (value: boolean) => {
    (value ? SecureStore.setItemAsync(packedKey(code), "1") : SecureStore.deleteItemAsync(packedKey(code))).catch(() => {});
    if (value) scrollTo.current = 4;
    setPacked(value);
  };

  /** After a tap moves the journey on, bring the step that opened into view. */
  const onStepLayout = (n: number) => (y: number) => {
    if (scrollTo.current === n) {
      scrollTo.current = null;
      const top = stepsTop.current + y;
      AccessibilityInfo.isReduceMotionEnabled().then((reduce) => scroll.current?.scrollTo({ y: Math.max(0, top - 12), animated: !reduce }));
    }
  };

  if (kitQuery.isPending) return <Loading />;
  if (kitQuery.isError) {
    if (kitQuery.error instanceof ApiError && kitQuery.error.status === 404) {
      return <LoadError message="We couldn't find that kit on your account." onRetry={() => router.replace("/")} />;
    }
    return <LoadError message={errorMessage(kitQuery.error)} onRetry={() => kitQuery.refetch()} />;
  }

  const kit = kitQuery.data;
  const petName = kit.pet?.name ?? "your pet";
  const guide = COLLECT[kit.panel];
  const state = (s: JourneyStep): StepState => (kit.journey.done.includes(s) ? "done" : kit.journey.step === s ? "current" : "todo");
  const shipState = state("ship");
  const waitingToShip = kit.journey.step === "ship";
  // "Sample mailed" is checked once the kit has shipped; the step's text says we're awaiting results.
  const resultsState: StepState = kit.journey.done.includes("results") || kit.journey.step === "results" ? "done" : "todo";

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas, paddingTop: insets.top }}>
      <Header onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 48 }}
        refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={colors.ink} />}
      >
        {registered ? (
          <T weight="semibold" size={34} style={{ marginTop: 8, lineHeight: 40 }} accessibilityRole="header">
            Success!{" "}
            <T weight="light" size={34}>
              Your test kit is registered.
            </T>
          </T>
        ) : (
          <T weight="semibold" size={34} style={{ marginTop: 8, lineHeight: 40 }} accessibilityRole="header">
            {petName}&apos;s {PANEL_LABEL[kit.panel]} test
          </T>
        )}
        <KitImage species={kit.species} panel={kit.panel} style={{ marginTop: 24, alignSelf: "center", maxWidth: 384 }} />
        {registered ? (
          <>
            <T weight="light" size={28} style={{ marginTop: 16, lineHeight: 36 }}>
              Collect your pet&apos;s test sample as instructed and mail it back to our lab.
            </T>
            <T size={19} color={colors.zinc500} style={{ marginTop: 16 }}>
              Results will begin populating in your dashboard within 24–48 hours of the lab receiving your kit.
            </T>
          </>
        ) : null}

        {kit.closeOut ? (
          // Closed out by our team: no steps left to do, just what happened and what's next.
          <View style={{ marginTop: 40, gap: 20, borderRadius: 24, borderWidth: 1, borderColor: colors.zinc200, backgroundColor: "#FFFFFF", padding: 20 }}>
            <View style={{ alignSelf: "flex-start", flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, borderRadius: 12, backgroundColor: colors.lilac100, paddingHorizontal: 12, paddingVertical: 6 }}>
              <TestTube2 size={16} color="#8B5CF6" />
              <T weight="medium" size={17} style={{ fontVariant: ["tabular-nums"] }}>
                ID: {kit.code}
              </T>
              <T size={17} color={colors.zinc500}>
                ({PANEL_LABEL[kit.panel]})
              </T>
            </View>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Info size={24} color={colors.zinc500} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <T weight="semibold" size={22} accessibilityRole="header">
                  {kit.closeOut.title}
                </T>
                <T size={17} color={colors.zinc700} style={{ marginTop: 8 }}>
                  {kit.closeOut.message}
                </T>
              </View>
            </View>
            {kit.closeOut.replacementCode ? (
              <>
                <T size={17} color={colors.zinc700}>
                  We&apos;ve sent you a replacement kit, {kit.closeOut.replacementCode}, so {petName} can still be tested.
                </T>
                <Button
                  title="Open replacement kit"
                  variant="lilac"
                  onPress={() => router.push({ pathname: "/kits/[code]", params: { code: kit.closeOut!.replacementCode! } })}
                  icon={<ArrowRight size={20} color={colors.ink} />}
                />
              </>
            ) : (
              <T size={17} color={colors.zinc700}>
                Our team will be in touch about next steps. Questions? Email{" "}
                <T
                  weight="semibold"
                  size={17}
                  color={colors.ink}
                  style={{ textDecorationLine: "underline" }}
                  onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Kit ${kit.code}`)}`)}
                >
                  {SUPPORT_EMAIL}
                </T>{" "}
                with your kit ID.
              </T>
            )}
          </View>
        ) : (
          <View style={{ marginTop: 40 }} onLayout={(e) => (stepsTop.current = e.nativeEvent.layout.y)}>
            <Step title="Activate kit" state="done">
              <T size={17} color={colors.zinc700}>
                Your Petwealth health test kit is linked to{" "}
                <T weight="bold" size={17} color={colors.zinc700}>
                  {petName}
                </T>
              </T>
              <View style={{ marginTop: 8, alignSelf: "flex-start", flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, borderRadius: 12, backgroundColor: colors.lilac100, paddingHorizontal: 12, paddingVertical: 6 }}>
                <TestTube2 size={16} color="#8B5CF6" />
                <T weight="medium" size={17} style={{ fontVariant: ["tabular-nums"] }}>
                  ID: {kit.code}
                </T>
                <T size={17} color={colors.zinc500}>
                  ({PANEL_LABEL[kit.panel]})
                </T>
              </View>
              <ChangePet kit={kit} />
            </Step>

            <Step n={2} title="Collect sample" state={state("collect")}>
              {state("collect") === "current" ? (
                <View style={{ gap: 20, borderRadius: 24, borderWidth: 1, borderColor: colors.zinc200, backgroundColor: colors.paper, padding: 16, overflow: "hidden" }}>
                  <View style={{ gap: 8 }}>
                    <T weight="semibold" size={23}>
                      {guide.title}
                    </T>
                    <BookletRef pages="p.12-15" />
                  </View>
                  {guide.intro ? (
                    <T size={17} color={colors.zinc500}>
                      {guide.intro}
                    </T>
                  ) : null}
                  <Rows rows={guide.rows} />
                  <View style={{ marginHorizontal: -16, marginBottom: -16 }}>
                    <NextStep
                      prompt="Is the tube sealed in its bag? Let us know and we'll show you how to pack the mailer."
                      label={`I've collected ${petName}'s sample`}
                      busy={collected.isPending}
                      error={collected.error ? errorMessage(collected.error) : null}
                      onPress={() => collected.mutate()}
                      footnote="Up next: pack the mailer, then ship it with FedEx"
                    />
                  </View>
                </View>
              ) : (
                <T size={17} color={colors.zinc500}>
                  {state("collect") === "done" ? "Sample collected" : "Not collected yet"}
                </T>
              )}
            </Step>

            {waitingToShip ? (
              <>
                <View onLayout={(e) => onStepLayout(3)(e.nativeEvent.layout.y)}>
                  <Step n={3} title="Pack the mailer" state={packed ? "done" : "current"}>
                    {packed ? (
                      <T size={17} color={colors.zinc500}>
                        Packed ·{" "}
                        <T size={17} color={colors.zinc500} style={{ textDecorationLine: "underline" }} onPress={() => markPacked(false)} accessibilityRole="button">
                          Show steps again
                        </T>
                      </T>
                    ) : (
                      <View style={{ gap: 16 }}>
                        <BookletRef pages="p.16-18" />
                        <Rows rows={PACK} />
                        {kit.mailerKits.length ? (
                          <T size={17} color={colors.zinc700}>
                            Include your other tubes in the same mailer: {kit.mailerKits.map((k) => `${k.code}${k.petName ? ` (${k.petName})` : ""}`).join(", ")}.
                          </T>
                        ) : null}
                        <NextStep
                          prompt="Is the bubble mailer sealed? We'll show your FedEx code for the drop-off."
                          label="I've packed the mailer"
                          onPress={() => markPacked(true)}
                          footnote="Up next: show your FedEx code at the counter"
                        />
                      </View>
                    )}
                  </Step>
                </View>
                <View onLayout={(e) => onStepLayout(4)(e.nativeEvent.layout.y)}>
                  <Step n={4} title="Ship to the lab" state={packed ? "current" : "todo"}>
                    {packed ? <ShipDetails kit={kit} shipped={false} /> : <Locked>Your FedEx code appears here</Locked>}
                  </Step>
                </View>
              </>
            ) : (
              <>
                <Step n={3} title="Pack the mailer" state={shipState}>
                  {shipState === "done" ? (
                    <T size={17} color={colors.zinc500}>
                      Packed
                    </T>
                  ) : (
                    <Locked>Opens after you collect</Locked>
                  )}
                </Step>
                <Step n={4} title="Ship to the lab" state={shipState}>
                  {shipState === "todo" ? <Locked>Your FedEx code appears here</Locked> : <ShipDetails kit={kit} shipped={shipState === "done"} />}
                </Step>
              </>
            )}

            <Step title="Sample mailed" state={resultsState} last>
              <T weight="semibold" size={23}>
                {kit.status === "completed" ? `${petName}'s results are ready` : `Awaiting ${petName}'s test results`}
              </T>
              <T size={17} color={colors.zinc600} style={{ marginTop: 4 }}>
                {kit.status === "completed" ? "Your report is ready to view." : `${petName.charAt(0).toUpperCase()}${petName.slice(1)}'s report will appear in your dashboard.`}
              </T>
              {kit.status === "rerun" ? (
                <>
                  <T size={16} color={colors.zinc500} style={{ marginTop: 8 }}>
                    Current status: Rerunning {petName}&apos;s sample
                  </T>
                  {/* Shown only in the app; we don't email or text customers about reruns. */}
                  <View style={{ marginTop: 16 }}>
                    <Tip>
                      <T size={17} color={colors.zinc700}>
                        Rerunning is very common for ensuring high-quality assurance on your results. This typically does not delay your results, but since we are a tightly
                        integrated lab, you see in real time how things are moving forward.
                      </T>
                    </Tip>
                  </View>
                </>
              ) : kit.journey.step === "results" && kit.status !== "completed" ? (
                <T size={16} color={colors.zinc500} style={{ marginTop: 8 }}>
                  Current status: {kit.statusLabel}
                </T>
              ) : null}
              {kit.hasReport ? (
                <Button
                  title="View results"
                  variant="lilac"
                  onPress={() => router.push({ pathname: "/kits/[code]/results", params: { code: kit.code } })}
                  icon={<ArrowRight size={20} color={colors.ink} />}
                  style={{ marginTop: 16 }}
                />
              ) : null}
            </Step>
          </View>
        )}

        <Button
          title="Go to Dashboard"
          onPress={() => router.replace("/")}
          icon={<ArrowRight size={20} color="#FFFFFF" />}
          style={{ marginTop: 48, height: 64 }}
        />
      </ScrollView>
    </View>
  );
}
