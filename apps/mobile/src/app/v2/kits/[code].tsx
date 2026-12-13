import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Bell, Download, ImageDown, Lightbulb, Package, Printer, TestTube2, Truck } from "lucide-react-native";
import { T } from "@/components/ui";
import { DROP_OFF_WITHIN_DAYS, PACK_STEPS, PANEL_NAME, SAMPLE_KITS, SAMPLE_RMA, SAMPLE_TRACKING, STATUS, collectFor, kitByCode, mockQr, petById } from "@/components/v2/data";
import { Back, Button, Card, Display, Eyebrow, IllustratedSteps, KitPath, MockGate, MockNote, MockQr, NextPill, Page, SectionTitle, softShadow, v2, type KitStep } from "@/components/v2/ui";

const TITLE: Record<KitStep, string> = {
  collect: "Collect the sample",
  pack: "Pack the mailer",
  ship: "Ship it to the lab",
  shipped: "On its way to the lab",
};
const QR = mockQr();

function Tip({ children }: { children: string }) {
  return (
    <View style={{ marginTop: 16, flexDirection: "row", gap: 12, borderRadius: 20, backgroundColor: "#FDF6E3", padding: 16 }}>
      <Lightbulb size={20} color="#B7791F" />
      <T size={14} color="#5C4A1F" style={{ flex: 1, lineHeight: 21 }}>
        {children}
      </T>
    </View>
  );
}

/**
 * One kit from registered to results, v2 style. Same steps as the live kit screen: collect, pack,
 * ship with a FedEx QR code or a printed prepaid return label, then tracking until results.
 */
export default function V2Kit() {
  const params = useLocalSearchParams<{ code: string; step?: string; pet?: string; label?: string }>();
  const kit = kitByCode(params.code) ?? SAMPLE_KITS[0]!;
  const pet = petById(params.pet ?? (kit.species === "cat" ? "miso" : "kaia"));
  const step: KitStep = params.step === "pack" || params.step === "ship" || params.step === "shipped" ? params.step : "collect";
  const pdf = params.label === "pdf";
  const guide = collectFor(kit.panel);
  const to = (next: KitStep) => router.setParams({ step: next });

  return (
    <MockGate>
      <Page tab="home">
        <Back to="" />
        <Eyebrow style={{ marginTop: 24 }}>{`${pet.name} · ${PANEL_NAME[kit.panel]} test`}</Eyebrow>
        <Display size={42} style={{ marginTop: 6 }}>
          {TITLE[step]}
        </Display>
        <View style={{ marginTop: 12, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, backgroundColor: "rgba(202,179,255,0.3)", paddingHorizontal: 12, paddingVertical: 6 }}>
          <TestTube2 size={16} color="#6B4FC0" />
          <T size={14}>{kit.code}</T>
        </View>

        {step === "collect" ? (
          <>
            {guide ? (
              <>
                <T size={15} color={v2.body} style={{ marginTop: 24, lineHeight: 22 }}>
                  {`${guide.intro} The booklet in your kit has the same steps.`}
                </T>
                <IllustratedSteps steps={guide.steps} style={{ marginTop: 16 }} />
              </>
            ) : null}
            <View style={{ marginTop: 32 }}>
              <NextPill onPress={() => to("pack")}>{`I've collected ${pet.name}'s sample`}</NextPill>
            </View>
          </>
        ) : null}

        {step === "pack" ? (
          <>
            <T size={15} color={v2.body} style={{ marginTop: 24 }}>
              Everything you need came in the kit.
            </T>
            <IllustratedSteps steps={PACK_STEPS} style={{ marginTop: 16 }} />
            <Tip>Testing more than one pet? Put all the tubes in the same mailer. One FedEx code covers them.</Tip>
            <View style={{ marginTop: 32 }}>
              <NextPill onPress={() => to("ship")}>It's packed. Get my FedEx code</NextPill>
            </View>
          </>
        ) : null}

        {step === "ship" ? (
          <>
            <View style={{ marginTop: 24, flexDirection: "row", borderRadius: 999, backgroundColor: "#FFFFFF", padding: 4, borderWidth: 1, borderColor: v2.ringLine }}>
              {[
                { id: "qr", label: "QR code at FedEx" },
                { id: "pdf", label: "Print a label" },
              ].map((o) => {
                const on = (o.id === "pdf") === pdf;
                return (
                  <Pressable
                    key={o.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    onPress={() => router.setParams({ label: o.id })}
                    style={{ flex: 1, minHeight: 44, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: on ? v2.teal : "transparent" }}
                  >
                    <T weight="semibold" size={14.5} color={on ? "#FFFFFF" : v2.body}>
                      {o.label}
                    </T>
                  </Pressable>
                );
              })}
            </View>

            {pdf ? (
              <Card style={{ marginTop: 16 }}>
                <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(14,70,85,0.1)", alignItems: "center", justifyContent: "center" }}>
                  <Printer size={24} color={v2.teal} />
                </View>
                <T weight="bold" size={22} style={{ marginTop: 16, lineHeight: 27 }}>
                  Your prepaid return label is ready
                </T>
                <T size={15} color={v2.body} style={{ marginTop: 8, lineHeight: 23 }}>
                  Print it, attach it to your sealed mailer, and drop it off at a FedEx location or drop box.
                </T>
                <Button style={{ marginTop: 20 }} icon={(c) => <Printer size={20} color={c} />}>
                  Print label
                </Button>
                <Button variant="secondary" style={{ marginTop: 10 }} icon={(c) => <Download size={20} color={c} />}>
                  Save PDF
                </Button>
              </Card>
            ) : (
              <Card style={{ marginTop: 16, alignItems: "center" }}>
                <T weight="bold" size={22} style={{ textAlign: "center", lineHeight: 27 }}>
                  Show this at any FedEx counter
                </T>
                <T size={15} color={v2.body} style={{ marginTop: 8, lineHeight: 23, textAlign: "center" }}>
                  They'll print the label and stick it on for you, so you don't need a printer.
                </T>
                <View style={{ marginTop: 20, borderRadius: 12, overflow: "hidden" }}>
                  <MockQr cells={QR} />
                </View>
                <T size={13.5} color={v2.body} style={{ marginTop: 12 }}>
                  {`Return number ${SAMPLE_RMA}`}
                </T>
                <Button style={{ marginTop: 20, alignSelf: "stretch" }} icon={(c) => <ImageDown size={20} color={c} />}>
                  Save to Photos
                </Button>
              </Card>
            )}

            <Tip>
              {pdf
                ? `Drop it off within ${DROP_OFF_WITHIN_DAYS} days of collecting, at a FedEx location or drop box.`
                : `Drop it off within ${DROP_OFF_WITHIN_DAYS} days of collecting, at a staffed FedEx location that scans QR codes. Drop boxes can't print labels.`}
            </Tip>

            <Card style={{ marginTop: 16 }}>
              <View style={{ flexDirection: "row", gap: 16 }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: v2.lilac, alignItems: "center", justifyContent: "center" }}>
                  <Truck size={20} color={v2.ink} />
                </View>
                <View style={{ flex: 1 }}>
                  <T weight="bold" size={16}>
                    Rather stay home?
                  </T>
                  <T size={14} color={v2.body} style={{ marginTop: 4, lineHeight: 21 }}>
                    Schedule a free FedEx pickup. A driver collects your sealed mailer from your door. You'll need a printer.
                  </T>
                </View>
              </View>
              <Button variant="secondary" compact style={{ marginTop: 16 }}>
                Schedule a free pickup
              </Button>
            </Card>

            <View style={{ marginTop: 32 }}>
              <NextPill onPress={() => to("shipped")}>I've dropped it off</NextPill>
            </View>
          </>
        ) : null}

        {step === "shipped" ? (
          <>
            <Card style={{ marginTop: 24 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
                  <Package size={20} color="#FFFFFF" />
                </View>
                <View>
                  <T weight="bold" size={16}>{`FedEx ${SAMPLE_RMA}`}</T>
                  <T size={13.5} color={v2.body}>
                    Updates automatically from FedEx
                  </T>
                </View>
              </View>
              <View style={{ marginTop: 20 }}>
                {SAMPLE_TRACKING.map((t, i) => {
                  const last = i === SAMPLE_TRACKING.length - 1;
                  return (
                    <View key={t.title} style={{ flexDirection: "row", gap: 14 }}>
                      <View style={{ alignItems: "center", width: 12 }}>
                        <View style={{ marginTop: 5, width: 12, height: 12, borderRadius: 6, backgroundColor: t.done ? STATUS.clear : "rgba(25,36,43,0.2)" }} />
                        {!last ? <View style={{ width: 2, flex: 1, backgroundColor: "rgba(25,36,43,0.1)" }} /> : null}
                      </View>
                      <View style={{ flex: 1, paddingBottom: last ? 0 : 16 }}>
                        <T weight="bold" size={15.5} color={t.done ? v2.ink : v2.body}>
                          {t.title}
                        </T>
                        <T size={13.5} color={v2.body}>
                          {t.when}
                        </T>
                      </View>
                    </View>
                  );
                })}
              </View>
            </Card>
            <View style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, backgroundColor: "#FFFFFF", padding: 16, ...softShadow }}>
              <Bell size={20} color={v2.teal} />
              <T size={14.5} style={{ flex: 1 }}>{`We'll let you know the moment ${pet.name}'s results are ready.`}</T>
            </View>
            <Button to="" variant="secondary" style={{ marginTop: 24 }}>
              Back to home
            </Button>
          </>
        ) : null}

        <SectionTitle style={{ marginTop: 40 }}>Your kit's path</SectionTitle>
        <KitPath current={step} petName={pet.name} />
        <T size={12.5} color={v2.body} style={{ marginTop: 12 }}>
          *Once your sample reaches our lab.
        </T>

        <MockNote>
          Mockup: the buttons step through the path. The QR code is a stand-in and the dates are sample data; the live kit screen shows the real FedEx code or label, books pickups, and moves on by itself from FedEx tracking.
        </MockNote>
      </Page>
    </MockGate>
  );
}
