import { View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Stack, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, Download, Send } from "lucide-react-native";
import { pathogenInfo } from "@petwealth/domain";
import { T } from "@/components/ui";
import { NEXT_STEPS, PANEL_NAME, RESULTS, STATUS, WHAT_IT_MEANS, detectedCount, headline, petById, planById, resultById } from "@/components/v2/data";
import { Back, Button, Card, DarkCard, Display, Eyebrow, FindingsBar, List, MockGate, MockNote, Page, Row, SectionTitle, TextLink, darkGradient, v2, money } from "@/components/v2/ui";
import { statusBar } from "@/lib/status-bar";

export default function V2Result() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const r = resultById(id) ?? RESULTS[0]!;
  const pet = petById(r.petId);
  const n = detectedCount(r);
  const detected = r.findings.filter((f) => f.detected);
  const clear = r.findings.filter((f) => !f.detected);
  const essentials = planById("essentials");
  const steps = NEXT_STEPS[r.panel].map((s) => ({ ...s, title: s.title.replace("her vet", `${pet.pron} vet`), body: s.body.replace("Kaia", pet.name).replace("her routine", `${pet.pron} routine`) }));
  const insets = useSafeAreaInsets();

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
                ? `${n} detected · ${r.findings.length - n} not detected · ${r.tested} tested`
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
                        {WHAT_IT_MEANS[f.labCode]?.replace("Kaia", pet.name) ?? info?.whatIsIt ?? ""}
                      </T>
                      {info?.symptoms?.length ? (
                        <T size={13.5} color={v2.body} style={{ marginTop: 8 }}>
                          <T weight="semibold" size={13.5}>
                            {"Signs to watch: "}
                          </T>
                          {info.symptoms.slice(0, 3).join(", ").toLowerCase()}
                        </T>
                      ) : null}
                    </Card>
                  );
                })}
              </View>
            </>
          ) : null}

          {clear.length ? (
            <>
              <SectionTitle style={{ marginTop: 32 }}>Not detected</SectionTitle>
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
                    <T size={15} style={{ fontStyle: "italic" }}>
                      {f.name}
                    </T>
                  </Row>
                ))}
              </List>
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
                <Button icon={(c) => <Send size={20} color={c} />}>{`Share with ${pet.pron} vet`}</Button>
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

          <MockNote>Mockup: sharing, the PDF and the follow-up schedule aren't wired. Findings are sample data.</MockNote>
        </View>
      </Page>
    </MockGate>
  );
}
