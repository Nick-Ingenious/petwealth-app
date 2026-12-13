import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { ArrowRight } from "lucide-react-native";
import { T } from "@/components/ui";
import { PANEL_NAME, PETS, RESULTS, headline, logsFor } from "@/components/v2/data";
import {
  Avatar,
  Card,
  Chip,
  Display,
  Eyebrow,
  FindingsBar,
  HealthLogList,
  MockGate,
  Page,
  PawpCard,
  SectionTitle,
  StatusDot,
  TextLink,
  countsLine,
  go,
  href,
  v2,
} from "@/components/v2/ui";

const EMPTY_ART = require("../../../../assets/home/empty-state-illustration.png");

export default function V2Results() {
  const { pet: petId, empty } = useLocalSearchParams<{ pet?: string; empty?: string }>();
  // ?empty=1 shows a brand-new customer with no tests yet.
  const shown = empty ? [] : RESULTS.filter((r) => !petId || r.petId === petId);

  return (
    <MockGate>
      <Page tab="results">
        <Display size={44}>Results</Display>
        {shown.length ? (
          <>
            <View style={{ marginTop: 20, flexDirection: "row", gap: 8 }}>
              {[{ id: undefined as string | undefined, name: "All pets" }, ...PETS].map((p) => (
                <Chip
                  key={p.name}
                  label={p.name}
                  on={petId === p.id}
                  onPress={() => router.replace(href(p.id ? `/results?pet=${p.id}` : "/results"))}
                />
              ))}
            </View>

            <View style={{ marginTop: 24, gap: 12 }}>
              {shown.map((r) => {
                const pet = PETS.find((p) => p.id === r.petId)!;
                return (
                  <Card
                    key={r.id}
                    onPress={() => go(`/results/${r.id}`)}
                    label={`${pet.name}, ${PANEL_NAME[r.panel]}: ${headline(r)}`}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                      <Avatar pet={pet} size={36} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                          <StatusDot result={r} />
                          <Eyebrow>{`${PANEL_NAME[r.panel]} · ${r.date}`}</Eyebrow>
                        </View>
                        <T size={13.5} color={v2.body}>
                          {pet.name} · {r.kit}
                        </T>
                      </View>
                      <ArrowRight size={20} color={v2.body} />
                    </View>
                    <T
                      weight="bold"
                      size={22}
                      style={{ marginTop: 12, letterSpacing: -0.4, lineHeight: 28 }}
                    >
                      {headline(r)}
                    </T>
                    <FindingsBar result={r} style={{ marginTop: 12 }} />
                    <T size={13.5} color={v2.body} style={{ marginTop: 10 }}>
                      {countsLine(r)}
                    </T>
                  </Card>
                );
              })}
            </View>
          </>
        ) : (
          <Card style={{ marginTop: 24, alignItems: "center", paddingTop: 32 }}>
            <Image
              source={EMPTY_ART}
              style={{ width: "100%", maxWidth: 316, aspectRatio: 317 / 237 }}
              contentFit="contain"
              accessibilityLabel="A Petwealth test kit box"
            />
            <T
              weight="bold"
              size={26}
              style={{ marginTop: 16, textAlign: "center", lineHeight: 31, letterSpacing: -0.3 }}
            >
              {"Start with your pet's first health check"}
            </T>
            <T
              size={15}
              color={v2.body}
              style={{ marginTop: 8, textAlign: "center", lineHeight: 22 }}
            >
              {"Understand what's happening beneath the surface, before symptoms appear."}
            </T>
            <View style={{ marginTop: 24, flexDirection: "row", gap: 12, alignSelf: "stretch" }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => go("/shop")}
                style={{
                  flex: 1,
                  minHeight: 52,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: "rgba(25,36,43,0.15)",
                  alignItems: "center",
                  justifyContent: "center",
                  paddingHorizontal: 8,
                }}
              >
                <T weight="semibold" size={15}>
                  Order a test kit
                </T>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => go("/register")}
                style={{
                  flex: 1,
                  minHeight: 52,
                  borderRadius: 999,
                  backgroundColor: v2.ink,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  paddingHorizontal: 8,
                }}
              >
                <T weight="semibold" size={15} color="#FFFFFF">
                  Register a kit
                </T>
                <ArrowRight size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          </Card>
        )}

        {shown.length ? (
          <View style={{ marginTop: 32 }}>
            <SectionTitle right={<TextLink to={petId ? "/log/poop?pet=" + petId : "/log/poop"}>Log something</TextLink>}>Health log</SectionTitle>
            <T size={14.5} color={v2.body} style={{ marginTop: -4, marginBottom: 12, lineHeight: 22 }}>
              What you noticed at home, next to what the lab found. It goes in the PDF when you share results with your vet.
            </T>
            {logsFor(petId).length ? (
              <HealthLogList entries={logsFor(petId)} showPet={!petId} />
            ) : (
              <View style={{ borderRadius: 24, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(25,36,43,0.2)", padding: 20 }}>
                <T size={14.5} color={v2.body}>
                  Nothing logged yet.
                </T>
              </View>
            )}
          </View>
        ) : null}

        <PawpCard style={{ marginTop: 32 }} />

        {shown.length ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(href(petId ? `/shop?pet=${petId}` : "/shop"))}
            style={{
              marginTop: 24,
              flexDirection: "row",
              alignItems: "center",
              gap: 16,
              borderRadius: 28,
              borderWidth: 1,
              borderStyle: "dashed",
              borderColor: "rgba(25,36,43,0.2)",
              padding: 20,
            }}
          >
            <View style={{ flex: 1 }}>
              <T weight="bold" size={16}>
                Test something new
              </T>
              <T size={14} color={v2.body}>
                Fecal, oral or respiratory, on its own. No membership needed.
              </T>
            </View>
            <ArrowRight size={20} color={v2.body} />
          </Pressable>
        ) : null}
      </Page>
    </MockGate>
  );
}
