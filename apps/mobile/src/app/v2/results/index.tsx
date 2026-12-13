import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowRight } from "lucide-react-native";
import { T } from "@/components/ui";
import { PANEL_NAME, PETS, RESULTS, headline } from "@/components/v2/data";
import { Avatar, Card, Chip, Display, Eyebrow, FindingsBar, MockGate, Page, PawpCard, StatusDot, countsLine, go, href, v2 } from "@/components/v2/ui";

export default function V2Results() {
  const { pet: petId } = useLocalSearchParams<{ pet?: string }>();
  const shown = RESULTS.filter((r) => !petId || r.petId === petId);

  return (
    <MockGate>
      <Page tab="results">
        <Display size={44}>Results</Display>
        <View style={{ marginTop: 20, flexDirection: "row", gap: 8 }}>
          {[{ id: undefined as string | undefined, name: "All pets" }, ...PETS].map((p) => (
            <Chip key={p.name} label={p.name} on={petId === p.id} onPress={() => router.replace(href(p.id ? `/results?pet=${p.id}` : "/results"))} />
          ))}
        </View>

        <View style={{ marginTop: 24, gap: 12 }}>
          {shown.map((r) => {
            const pet = PETS.find((p) => p.id === r.petId)!;
            return (
              <Card key={r.id} onPress={() => go(`/results/${r.id}`)} label={`${pet.name}, ${PANEL_NAME[r.panel]}: ${headline(r)}`}>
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
                <T weight="bold" size={22} style={{ marginTop: 12, letterSpacing: -0.4, lineHeight: 28 }}>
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

        <PawpCard style={{ marginTop: 32 }} />

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(href(petId ? `/shop?pet=${petId}` : "/shop"))}
          style={{ marginTop: 24, flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 28, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(25,36,43,0.2)", padding: 20 }}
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
      </Page>
    </MockGate>
  );
}
