import { useState } from "react";
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Stack, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, CheckCircle2, Download, FileText, Mail, Send, Stethoscope, TriangleAlert } from "lucide-react-native";
import { pathogenInfo } from "@petwealth/domain";
import { T } from "@/components/ui";
import { PANEL_NAME, PAWP_URL, RESULTS, SAMPLE_VET_EMAIL, objectPronoun, pdfName, STATUS, WHAT_IT_MEANS, detectedCount, headline, petById, planById, nextSteps, notDetected, resultById, logsBeforeResult } from "@/components/v2/data";
import { AmountFound, Back, Button, Card, DarkCard, Display, Eyebrow, FindingsBar, HealthLogList, List, MockGate, MockNote, NextPill, Page, PawpCard, Row, SectionTitle, TextLink, darkGradient, v2, money } from "@/components/v2/ui";
import { statusBar } from "@/lib/status-bar";
import { fonts } from "@/lib/theme";

export default function V2Result() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const r = resultById(id) ?? RESULTS[0]!;
  const pet = petById(r.petId);
  const n = detectedCount(r);
  const detected = r.findings.filter((f) => f.detected);
  const clear = r.status === "ready" ? notDetected(r) : [];
  const before = logsBeforeResult(r);
  const essentials = planById("essentials");
  const steps = nextSteps(r).map((s) => ({ ...s, title: s.title.replace("her vet", `${pet.pron} vet`), body: s.body.replace("Mochi", pet.name).replace("her routine", `${pet.pron} routine`) }));
  const insets = useSafeAreaInsets();
  const [sharing, setSharing] = useState(false);
  const [sent, setSent] = useState(false);

  return (
    <MockGate>
      <Stack.Screen options={statusBar("light")} />
      <Page bleed>
        <LinearGradient colors={darkGradient} style={{ paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: 32 }}>
          <Back to="/results" light />
          <Eyebrow light style={{ marginTop: 24 }}>{`${PANEL_NAME[r.panel]} · ${r.date} · ${pet.name}`}</Eyebrow>
          <Display size={44} color="#FFFFFF" style={{ marginTop: 8 }}>
            {headline(r)}
          </Display>
          <FindingsBar result={r} style={{ marginTop: 20 }} />
          <T size={15} color={v2.white80} style={{ marginTop: 12 }}>
            {r.status === "processing"
              ? "We'll let you know the moment they're ready."
              : r.findings.length
                ? `${n} detected · ${r.tested - n} not detected · ${r.tested} tested`
                : `Nothing detected across the ${r.tested} pathogens we tested for.`}
          </T>
        </LinearGradient>

        <View style={{ paddingHorizontal: 20 }}>
          {r.status === "processing" ? (
            <Card style={{ marginTop: 24 }}>
              <T weight="bold" size={16}>
                Your sample is in our lab
              </T>
              <T size={14.5} color={v2.body} style={{ marginTop: 4, lineHeight: 22 }}>
                {"Results usually take 24 to 48 hours.* We'll send a notification when they're in."}
              </T>
              <T size={12.5} color={v2.body} style={{ marginTop: 12 }}>
                *Once your sample reaches our lab.
              </T>
            </Card>
          ) : null}

          {sent ? (
            <View style={{ marginTop: 20, flexDirection: "row", gap: 12, borderRadius: 24, backgroundColor: "rgba(47,168,102,0.12)", padding: 16 }}>
              <CheckCircle2 size={20} color="#155C36" />
              <T size={14.5} color="#155C36" style={{ flex: 1, lineHeight: 21 }}>
                {`Sent to ${SAMPLE_VET_EMAIL}. Your vet gets ${pet.name}'s full ${PANEL_NAME[r.panel].toLowerCase()} results as a PDF.`}
              </T>
            </View>
          ) : null}

          {detected.length ? (
            <>
              <SectionTitle style={{ marginTop: 32 }}>Detected</SectionTitle>
              <View style={{ gap: 12 }}>
                {detected.map((f) => {
                  const info = pathogenInfo(f.labCode);
                  return (
                    <Card key={f.labCode}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: STATUS.detected }} />
                        <T weight="bold" size={16.5} style={{ flex: 1, fontStyle: "italic" }}>
                          {f.name}
                        </T>
                        <View style={{ borderRadius: 999, backgroundColor: "rgba(242,107,29,0.10)", paddingHorizontal: 10, paddingVertical: 4 }}>
                          <T weight="bold" size={12} color="#B44A0E" style={{ lineHeight: 16 }}>
                            Detected
                          </T>
                        </View>
                      </View>
                      <T size={14.5} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
                        {WHAT_IT_MEANS[f.labCode]?.replace("Mochi", pet.name) ?? info?.whatIsIt ?? ""}
                      </T>
                      {f.ct !== undefined ? <AmountFound ct={f.ct} /> : null}
                      {info?.zoonotic ? (
                        <View style={{ marginTop: 12, flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 18, backgroundColor: "#FDF6E3", padding: 14 }}>
                          <T size={14} color="#8A4B0F" style={{ flex: 1, lineHeight: 21 }}>
                            <T weight="bold" size={14} color="#8A4B0F">{`${f.name} can spread to people. `}</T>
                            {`Wash your hands after handling ${pet.name} or cleaning up after ${objectPronoun(pet.pron)}.`}
                          </T>
                          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "#F6E3A8", alignItems: "center", justifyContent: "center" }}>
                            <TriangleAlert size={16} color="#B7791F" />
                          </View>
                        </View>
                      ) : null}
                      {info?.symptoms?.length ? (
                        <T size={13.5} color={v2.body} style={{ marginTop: 12 }}>
                          <T weight="semibold" size={13.5}>
                            {"Signs to watch: "}
                          </T>
                          {info.symptoms.slice(0, 3).join(", ").toLowerCase()}
                        </T>
                      ) : null}
                      <View style={{ marginTop: 16, gap: 8 }}>
                        <Button compact variant="lilac" onPress={() => Linking.openURL(PAWP_URL)} icon={(c) => <Stethoscope size={18} color={c} />}>
                          Talk with a vet now
                        </Button>
                        <Button compact variant="secondary" onPress={() => setSharing(true)} icon={(c) => <Mail size={18} color={c} />}>
                          Share with your vet
                        </Button>
                        <T size={12.5} color={v2.body} style={{ textAlign: "center" }}>
                          Licensed vets available 24/7. Powered by Pawp.
                        </T>
                      </View>
                    </Card>
                  );
                })}
              </View>
            </>
          ) : null}

          {clear.length ? (
            <>
              <SectionTitle style={{ marginTop: 32 }}>Not detected</SectionTitle>
              <T size={14.5} color={v2.body} style={{ marginTop: -4, marginBottom: 12, lineHeight: 22 }}>
                {detected.length ? `We also tested ${pet.name}'s sample for these. None were found.` : `We tested ${pet.name}'s sample for each of these. None were found.`}
              </T>
              <List>
                {clear.map((f, i) => (
                  <Row
                    key={f.labCode}
                    first={i === 0}
                    icon={
                      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(47,168,102,0.15)", alignItems: "center", justifyContent: "center" }}>
                        <Check size={14} color="#1E7A48" strokeWidth={3} />
                      </View>
                    }
                    right={
                      <T size={13} color={v2.body}>
                        Not detected
                      </T>
                    }
                  >
                    <T size={15} style={{ fontStyle: "italic", lineHeight: 21 }}>
                      {f.name}
                    </T>
                    {f.plain ? (
                      <T size={13} color={v2.body} style={{ lineHeight: 18 }}>
                        {f.plain}
                      </T>
                    ) : null}
                  </Row>
                ))}
              </List>
            </>
          ) : null}

          {before.length ? (
            <>
              <SectionTitle style={{ marginTop: 32 }} right={<TextLink to={`/log?pet=${pet.id}`}>See all</TextLink>}>
                Logged before this test
              </SectionTitle>
              <T size={14.5} color={v2.body} style={{ marginTop: -4, marginBottom: 12, lineHeight: 22 }}>
                {"What you noticed in the 30 days before " + pet.name + "'s sample. It's included when you share these results with " + pet.pron + " vet."}
              </T>
              <HealthLogList entries={before} />
            </>
          ) : null}

          {r.status === "ready" ? (
            <>
              <SectionTitle style={{ marginTop: 32 }}>What it means</SectionTitle>
              <T size={15} color={v2.body} style={{ lineHeight: 24 }}>
                {detected.length
                  ? `We found bacteria linked to gum disease in ${pet.name}'s sample. Finding them early, before there are signs, gives you and ${pet.pron} vet more options.`
                  : `None of the pathogens on this panel were found in ${pet.name}'s sample. A clear result is a good baseline to compare against next time.`}{" "}
                {"These results don't diagnose a condition: they show what's present so you and your vet can decide what to do."}
              </T>

              <SectionTitle style={{ marginTop: 32 }}>Next steps</SectionTitle>
              <View style={{ gap: 12 }}>
                {steps.map((s, i) => (
                  <Card key={s.title} style={{ flexDirection: "row", gap: 16, padding: 16, borderRadius: 24 }}>
                    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
                      <T weight="bold" size={15} color="#FFFFFF">
                        {String(i + 1)}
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
                  </Card>
                ))}
              </View>

              <View style={{ marginTop: 32, gap: 12 }}>
                <NextPill onPress={() => setSharing(true)}>{`Next: share results with ${pet.pron} vet`}</NextPill>
                <Button variant="secondary" icon={(c) => <Download size={20} color={c} />}>
                  Download PDF
                </Button>
              </View>

              {pet.member ? (
                <Card style={{ marginTop: 32 }}>
                  <Eyebrow>Included in your membership</Eyebrow>
                  <T weight="bold" size={17} style={{ marginTop: 4 }}>
                    {`Follow-up ${PANEL_NAME[r.panel].toLowerCase()} test in June`}
                  </T>
                  <T size={14.5} color={v2.body} style={{ marginTop: 4 }}>
                    {"We'll ship it at month 6 so you can see what's changed."}
                  </T>
                  <View style={{ marginTop: 12 }}>
                    <TextLink to="/plan">{`See ${pet.name}'s plan`}</TextLink>
                  </View>
                </Card>
              ) : (
                <DarkCard style={{ marginTop: 32 }}>
                  <Eyebrow light>Recheck in 6 months</Eyebrow>
                  <T weight="bold" size={19} color="#FFFFFF" style={{ marginTop: 4 }}>
                    Test twice a year with Essentials
                  </T>
                  <T size={14.5} color={v2.white80} style={{ marginTop: 4, lineHeight: 22 }}>
                    {`Two single tests a year for ${money(essentials.price)}, save ${money(essentials.save)}. Your next one ships in 6 months.`}
                  </T>
                  <Button variant="light" compact to={`/membership?pet=${pet.id}&plan=essentials`} style={{ marginTop: 16, alignSelf: "flex-start" }}>
                    See membership
                  </Button>
                </DarkCard>
              )}
            </>
          ) : null}

          <PawpCard style={{ marginTop: 32 }} />

          <MockNote>Mockup: emailing the PDF, the download and the follow-up schedule aren't wired. Talk with a vet now opens the live Pawp link. Findings, Ct values and load bands are sample data; the real screens use the bands already set in the app.</MockNote>
        </View>
      </Page>

      <Modal visible={sharing} transparent animationType="slide" onRequestClose={() => setSharing(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(25,36,43,0.45)" }}>
          <Pressable style={{ flex: 1 }} onPress={() => setSharing(false)} accessibilityLabel="Close" />
          <View style={{ backgroundColor: v2.canvas, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: 20, paddingTop: 24, paddingBottom: insets.bottom + 20 }}>
            <T weight="bold" size={22}>{`Share with ${pet.pron} vet`}</T>
            <T size={14.5} color={v2.body} style={{ marginTop: 4, lineHeight: 22 }}>
              {`We'll email ${pet.name}'s full ${PANEL_NAME[r.panel].toLowerCase()} results as a PDF, so your vet sees everything we tested for and found${before.length ? ", and what you logged at home" : ""}.`}
            </T>
            <T weight="semibold" size={13} style={{ marginTop: 20 }}>{"Your vet's email"}</T>
            <TextInput defaultValue={SAMPLE_VET_EMAIL} keyboardType="email-address" autoCapitalize="none" style={field} />
            <T weight="semibold" size={13} style={{ marginTop: 16 }}>Note (optional)</T>
            <TextInput
              multiline
              defaultValue={`Hi, these are ${pet.name}'s at-home ${PANEL_NAME[r.panel].toLowerCase()} test results from Petwealth. Could we go over them at ${pet.pron} next visit?`}
              style={[field, { height: 96, paddingTop: 12, textAlignVertical: "top" }]}
            />
            <View style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#FFFFFF", borderRadius: 16, padding: 14 }}>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: "#F3ECE3", alignItems: "center", justifyContent: "center" }}>
                <FileText size={20} color={v2.teal} />
              </View>
              <View style={{ flex: 1 }}>
                <T weight="semibold" size={14.5} numberOfLines={1}>{pdfName(pet.name, r)}</T>
                <T size={13} color={v2.body}>{`Full report · all ${r.tested} results${before.length ? ` · ${before.length} health log ${before.length === 1 ? "entry" : "entries"}` : ""}`}</T>
              </View>
            </View>
            <View style={{ marginTop: 20, gap: 4 }}>
              <Button
                onPress={() => {
                  setSharing(false);
                  setSent(true);
                }}
                icon={(c) => <Send size={20} color={c} />}
              >
                Send to vet
              </Button>
              <Button variant="light" onPress={() => setSharing(false)}>
                Cancel
              </Button>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </MockGate>
  );
}

const field = {
  marginTop: 6,
  height: 48,
  borderRadius: 16,
  backgroundColor: "#FFFFFF",
  paddingHorizontal: 16,
  fontFamily: fonts.regular,
  fontSize: 15,
  color: "#19242B",
} as const;
