import { useEffect, useState, type ReactNode } from "react";
import { Linking, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Bell, Check, Info, Lightbulb, Package, TestTube2 } from "lucide-react-native";
import { DROP_OFF_WITHIN_DAYS, V2_LAB_FOOTNOTE, V2_PANEL_NAME, v2Date, v2ShippedTitle } from "@petwealth/domain";
import { ErrorBanner, LoadError, T } from "@/components/ui";
import { COLLECT, IFU, PACK, type InstructionRow } from "@/components/kit/instructions";
import { ChangePet } from "@/components/kit/change-pet";
import { ShipDetails, SUPPORT_EMAIL } from "@/components/kit/ship-details";
import { ApiError, errorMessage, keys, useApi, type V2Kit } from "@/lib/api";
import { usePullRefresh } from "@/lib/pull-refresh";
import { Back, Card, Display, Eyebrow, GhostButton, NextPill, Page, PageLoading, SectionTitle, go, softShadow, v2 } from "@/components/v2/ui";

type Step = "activate" | "collect" | "pack" | "ship" | "shipped";

const TITLE: Record<Exclude<Step, "shipped">, string> = {
  activate: "Link this kit to your pet",
  collect: "Collect the sample",
  pack: "Pack the mailer",
  ship: "Ship it to the lab",
};

/** Packing has no server status, so it's remembered on this device: the same key the live kit screen uses. */
const packedKey = (code: string) => `pw-packed.${code.replace(/[^A-Za-z0-9._-]/g, "")}`;

/**
 * One kit from registered to results, v2 style, on the live kit's data: collect, pack, ship with
 * the live FedEx block (code, prepaid return label, pickups), then the status times until results.
 */
export default function V2KitScreen() {
  const code = decodeURIComponent(String(useLocalSearchParams<{ code: string }>().code));
  const api = useApi();
  const qc = useQueryClient();
  const kitQuery = useQuery({ queryKey: keys.v2Kit(code), queryFn: () => api.get<V2Kit>(`v2/kits/${encodeURIComponent(code)}`) });
  const pull = usePullRefresh(kitQuery.refetch);
  const [packed, setPacked] = useState(false);

  useEffect(() => {
    SecureStore.getItemAsync(packedKey(code))
      .then((v) => setPacked(v === "1"))
      .catch(() => {});
  }, [code]);

  const collected = useMutation({
    mutationFn: () => api.post(`kits/${encodeURIComponent(code)}/collected`),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.v2Kit(code) }),
        qc.invalidateQueries({ queryKey: keys.v2Home }),
        qc.invalidateQueries({ queryKey: keys.kit(code) }),
        qc.invalidateQueries({ queryKey: keys.home }),
      ]),
  });

  const markPacked = () => {
    SecureStore.setItemAsync(packedKey(code), "1").catch(() => {});
    setPacked(true);
  };

  if (kitQuery.isPending) return <PageLoading />;
  if (kitQuery.isError) {
    if (kitQuery.error instanceof ApiError && kitQuery.error.status === 404) {
      return <LoadError message="We couldn't find that kit on your account." onRetry={() => router.replace("/v2")} />;
    }
    return <LoadError message={errorMessage(kitQuery.error)} onRetry={() => kitQuery.refetch()} />;
  }

  const kit = kitQuery.data;
  const petName = kit.pet?.name ?? "your pet";
  const Pet = kit.pet?.name ?? "Your pet";
  const home = kit.pet ? `?pet=${kit.pet.id}` : "";
  const step: Step =
    kit.journey.step === "activate" ? "activate" : kit.journey.step === "collect" ? "collect" : kit.journey.step === "ship" ? (packed ? "ship" : "pack") : "shipped";

  if (kit.closeOut) {
    return (
      <Page>
        <Back />
        <Eyebrow style={{ marginTop: 24 }}>
          {Pet} · {V2_PANEL_NAME[kit.panel]} test
        </Eyebrow>
        <Display size={40} style={{ marginTop: 4 }}>
          {kit.closeOut.title}
        </Display>
        <CodeChip code={kit.code} />
        <Card style={{ marginTop: 24, flexDirection: "row", gap: 12 }}>
          <Info size={20} color={v2.body} style={{ marginTop: 2 }} />
          <T size={15} color={v2.body} style={{ flex: 1, lineHeight: 23 }}>
            {kit.closeOut.message}
          </T>
        </Card>
        {kit.closeOut.replacementCode ? (
          <View style={{ marginTop: 24, gap: 12 }}>
            <T size={15} style={{ lineHeight: 23 }}>
              We&apos;ve sent you a replacement kit, {kit.closeOut.replacementCode}, so {petName} can still be tested.
            </T>
            <NextPill onPress={() => router.replace(`/v2/kits/${encodeURIComponent(kit.closeOut!.replacementCode!)}`)}>Open the replacement kit</NextPill>
          </View>
        ) : (
          <T size={15} color={v2.body} style={{ marginTop: 24, lineHeight: 23 }}>
            Our team will be in touch about next steps. Questions? Email{" "}
            <T
              weight="semibold"
              size={15}
              color={v2.teal}
              style={{ textDecorationLine: "underline" }}
              accessibilityRole="link"
              onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Kit ${kit.code}`)}`)}
            >
              {SUPPORT_EMAIL}
            </T>{" "}
            with your kit ID.
          </T>
        )}
      </Page>
    );
  }

  const guide = COLLECT[kit.panel];

  return (
    <Page refreshing={pull.refreshing} onRefresh={pull.onRefresh}>
      <Back to={home} />
      <Eyebrow style={{ marginTop: 24 }}>
        {Pet} · {V2_PANEL_NAME[kit.panel]} test
      </Eyebrow>
      <Display size={42} style={{ marginTop: 4 }}>
        {kit.status === "completed" ? `${Pet}'s results are ready` : step === "shipped" ? v2ShippedTitle(kit.status) : TITLE[step]}
      </Display>
      <CodeChip code={kit.code} />
      <ChangePet kit={kit} />

      {step === "activate" ? (
        <>
          <T size={15} color={v2.body} style={{ marginTop: 24, lineHeight: 23 }}>
            This kit isn&apos;t linked to a pet yet. Finish registering it to see the collection steps.
          </T>
          <View style={{ marginTop: 24 }}>
            <NextPill onPress={() => router.push({ pathname: "/kits/[code]", params: { code: kit.code } })}>Finish registering</NextPill>
          </View>
        </>
      ) : null}

      {step === "collect" ? (
        <>
          {guide.intro ? (
            <T size={15} color={v2.body} style={{ marginTop: 24, lineHeight: 23 }}>
              {guide.intro}
            </T>
          ) : null}
          <T size={15} color={v2.body} style={{ marginTop: 8, lineHeight: 23 }}>
            The booklet in your kit has the same steps.
          </T>
          <Steps rows={guide.rows} />
          <View style={{ marginTop: 32, gap: 12 }}>
            {collected.error ? <ErrorBanner message={errorMessage(collected.error)} /> : null}
            <NextPill busy={collected.isPending} onPress={() => collected.mutate()}>{`I've collected ${petName}'s sample`}</NextPill>
          </View>
        </>
      ) : null}

      {step === "pack" ? (
        <>
          <T size={15} color={v2.body} style={{ marginTop: 24 }}>
            Everything you need came in the kit.
          </T>
          <Steps rows={PACK} />
          {kit.mailerKits.length ? (
            <TipBox>
              Put your other tubes in the same mailer: {kit.mailerKits.map((k) => `${k.code}${k.petName ? ` (${k.petName})` : ""}`).join(", ")}. One FedEx code covers them.
            </TipBox>
          ) : null}
          <View style={{ marginTop: 32 }}>
            <NextPill onPress={markPacked}>It&apos;s packed. Get my FedEx code</NextPill>
          </View>
        </>
      ) : null}

      {step === "ship" ? (
        <>
          {/* The live FedEx block: QR code or prepaid return label, save and print, and pickups. */}
          <Card style={{ marginTop: 24 }}>
            <ShipDetails kit={kit} shipped={false} />
          </Card>
          <T size={14} color={v2.body} style={{ marginTop: 24, lineHeight: 21 }}>
            Once FedEx scans your mailer, this page moves on by itself.
          </T>
        </>
      ) : null}

      {step === "shipped" ? (
        <>
          <Card style={{ marginTop: 24 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
                <Package size={20} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T weight="bold" size={16} numberOfLines={1}>
                  {kit.mailer?.rmaNumber ? `FedEx ${kit.mailer.rmaNumber}` : v2ShippedTitle(kit.status)}
                </T>
                <T size={13.5} color={v2.body}>
                  {kit.status === "rerun" ? `Rerunning ${petName}'s sample` : kit.statusLabel}
                </T>
              </View>
            </View>
            <View style={{ marginTop: 20, marginLeft: 5, borderLeftWidth: 2, borderLeftColor: "rgba(25,36,43,0.1)", paddingLeft: 20, gap: 16 }}>
              {[
                { title: "On its way to the lab", at: kit.tracking.inTransitAt },
                { title: "At the lab", at: kit.tracking.receivedAt },
                { title: "Results ready", at: kit.tracking.completedAt, todo: "Usually 24 to 48 hours*" },
              ].map((t) => (
                <View key={t.title}>
                  <View style={{ position: "absolute", left: -28, top: 3, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: "#FFFFFF", backgroundColor: t.at ? "#2FA866" : "rgba(25,36,43,0.2)" }} />
                  <T weight="bold" size={15.5} color={t.at ? v2.ink : v2.body}>
                    {t.title}
                  </T>
                  <T size={13.5} color={v2.body}>
                    {t.at ? v2Date(t.at) : (t.todo ?? "Not yet")}
                  </T>
                </View>
              ))}
            </View>
          </Card>
          {kit.status === "rerun" ? <TipBox>Rerunning is a normal quality check and usually doesn&apos;t delay results. You see it because our lab is part of the app.</TipBox> : null}
          {kit.hasReport ? (
            <View style={{ marginTop: 24 }}>
              <NextPill onPress={() => go(`/results/${encodeURIComponent(kit.code)}`)}>{`See ${petName}'s results`}</NextPill>
            </View>
          ) : (
            <View style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, backgroundColor: "#FFFFFF", padding: 16, ...softShadow }}>
              <Bell size={20} color={v2.teal} />
              <T size={14.5} style={{ flex: 1 }}>
                We&apos;ll let you know the moment {petName}&apos;s results are ready.
              </T>
            </View>
          )}
        </>
      ) : null}

      <SectionTitle style={{ marginTop: 40 }}>Your kit&apos;s path</SectionTitle>
      <KitPath step={step} done={kit.status === "completed"} petName={petName} collectedAt={kit.tracking.collectedAt} inTransitAt={kit.tracking.inTransitAt} />
      <T size={12.5} color={v2.body} style={{ marginTop: 12 }}>
        {V2_LAB_FOOTNOTE}
      </T>

      <View style={{ marginTop: 32 }}>
        <GhostButton onPress={() => router.replace(`/v2${home}` as never)} icon={<ArrowRight size={20} color={v2.ink} />}>
          Back to home
        </GhostButton>
      </View>
    </Page>
  );
}

function CodeChip({ code }: { code: string }) {
  return (
    <View style={{ marginTop: 12, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, backgroundColor: "rgba(202,179,255,0.3)", paddingHorizontal: 12, paddingVertical: 6 }}>
      <TestTube2 size={16} color="#6B4FC0" />
      <T weight="medium" size={14} style={{ fontVariant: ["tabular-nums"] }}>
        {code}
      </T>
    </View>
  );
}

function TipBox({ children }: { children: ReactNode }) {
  return (
    <View style={{ marginTop: 16, flexDirection: "row", gap: 12, borderRadius: 20, backgroundColor: "#FDF6E3", padding: 16 }}>
      <Lightbulb size={20} color="#B7791F" style={{ marginTop: 2 }} />
      <T size={14} color="#5C4A1F" style={{ flex: 1, lineHeight: 21 }}>
        {children}
      </T>
    </View>
  );
}

/** Booklet steps as v2 cards: illustration left, numbered instruction right. */
function Steps({ rows }: { rows: InstructionRow[] }) {
  return (
    <View style={{ marginTop: 16, gap: 12 }}>
      {rows.map((s, i) => (
        <View key={s.image} style={{ borderRadius: 24, backgroundColor: "#FFFFFF", padding: 12, ...softShadow }}>
          {s.subhead ? (
            <T weight="bold" size={12} color={v2.body} style={{ marginBottom: 8, paddingHorizontal: 4, letterSpacing: 1.2, textTransform: "uppercase" }}>
              {s.subhead}
            </T>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <Image source={IFU[s.image]} accessibilityLabel={s.alt} style={{ width: 80, height: 80, borderRadius: 16, backgroundColor: "#F3ECE3" }} contentFit="contain" />
            <T size={15} style={{ flex: 1, paddingRight: 8, lineHeight: 22 }}>
              <T weight="bold" size={15} color={v2.teal}>
                {i + 1}.{" "}
              </T>
              {s.text}
            </T>
          </View>
        </View>
      ))}
    </View>
  );
}

const PATH = [
  { id: "activate", title: "Register kit" },
  { id: "collect", title: "Collect the sample" },
  { id: "pack", title: "Pack the mailer" },
  { id: "ship", title: "Ship to the lab" },
  { id: "results", title: "Get results" },
] as const;

/** A kit's path from registered to results, with where it is now. */
function KitPath({ step, done: allDone, petName, collectedAt, inTransitAt }: { step: Step; done: boolean; petName: string; collectedAt: string | null; inTransitAt: string | null }) {
  const at = allDone ? PATH.length : step === "shipped" ? PATH.length - 1 : PATH.findIndex((s) => s.id === step);
  const doneText: Record<string, string> = {
    activate: `Linked to ${petName}`,
    collect: collectedAt ? `Sample collected ${v2Date(collectedAt, false)}` : "Sample collected",
    pack: "Packed",
    ship: inTransitAt ? `With FedEx ${v2Date(inTransitAt, false)}` : "With FedEx",
    results: "Results ready",
  };
  const todo: Record<string, string> = {
    activate: "Link the kit to your pet.",
    collect: "Follow the steps when you're ready.",
    pack: "Seal the specimen bag inside the white mailer.",
    ship: `Your FedEx code shows up here, and by email. Drop off within ${DROP_OFF_WITHIN_DAYS} days of collecting.`,
    results: "Usually 24 to 48 hours*",
  };
  return (
    <Card>
      {PATH.map((s, i) => {
        const done = i < at;
        const now = i === at;
        const last = i === PATH.length - 1;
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
                  backgroundColor: done ? "#2FA866" : now ? v2.teal : "rgba(25,36,43,0.06)",
                }}
              >
                {done ? (
                  <Check size={16} strokeWidth={3} color="#FFFFFF" />
                ) : (
                  <T weight="bold" size={13} color={now ? "#FFFFFF" : v2.body}>
                    {i + 1}
                  </T>
                )}
              </View>
              {last ? null : <View style={{ width: 2, flex: 1, minHeight: 16, backgroundColor: done ? "#2FA866" : "rgba(25,36,43,0.1)" }} />}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : 18 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <T weight="bold" size={16} color={done || now ? v2.ink : v2.body}>
                  {s.title}
                </T>
                {now ? (
                  <View style={{ borderRadius: 999, backgroundColor: v2.lilac, paddingHorizontal: 8, paddingVertical: 1 }}>
                    <T weight="bold" size={11} style={{ letterSpacing: 0.8 }}>
                      NOW
                    </T>
                  </View>
                ) : null}
              </View>
              <T size={14} color={v2.body} style={{ lineHeight: 20 }}>
                {done ? doneText[s.id] : todo[s.id]}
              </T>
            </View>
          </View>
        );
      })}
    </Card>
  );
}
