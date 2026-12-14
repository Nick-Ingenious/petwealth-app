import { View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowRight } from "lucide-react-native";
import { T } from "@/components/ui";
import { PETS, PRODUCTS, petById, planById, testPrice } from "@/components/v2/data";
import { Back, Button, Card, Chip, DarkCard, Display, Eyebrow, MockGate, MockNote, Page, TestPrice, go, money, packshot, v2 } from "@/components/v2/ui";

export default function V2Shop() {
  const { pet: petId } = useLocalSearchParams<{ pet?: string }>();
  const pet = petById(petId);
  const essentials = planById("essentials");

  return (
    <MockGate>
      <Page>
        <Back to="" />
        <Display size={44} style={{ marginTop: 20 }}>
          Shop tests
        </Display>
        <T size={15} color={v2.body} style={{ marginTop: 6, lineHeight: 22 }}>
          {pet.member ? `${pet.name}'s membership takes 20% off every one-off test.` : "Buy any test on its own. No membership needed."}
        </T>

        <Eyebrow style={{ marginTop: 20 }}>Testing for</Eyebrow>
        <View style={{ marginTop: 8, flexDirection: "row", gap: 8 }}>
          {PETS.map((p) => (
            <Chip key={p.id} label={p.name} on={p.id === pet.id} onPress={() => router.setParams({ pet: p.id })} />
          ))}
        </View>

        <View style={{ marginTop: 20, gap: 12 }}>
          {PRODUCTS.map((p) => (
            <Card key={p.id} onPress={() => go(`/shop/${p.id}?pet=${pet.id}`)} label={`${p.name}, ${money(testPrice(p, pet).price)}`} style={{ flexDirection: "row", gap: 14, padding: 14 }}>
              <View style={{ width: 104, borderRadius: 18, backgroundColor: v2.stone, padding: 8 }}>
                <Image source={packshot(p.id, pet.species)} style={{ flex: 1, minHeight: 84 }} contentFit="contain" />
              </View>
              <View style={{ flex: 1 }}>
                {p.tag ? (
                  <View style={{ alignSelf: "flex-start", borderRadius: 999, backgroundColor: v2.lilac, paddingHorizontal: 8, paddingVertical: 2, marginBottom: 4 }}>
                    <T weight="bold" size={11.5} style={{ lineHeight: 15 }}>
                      {p.tag}
                    </T>
                  </View>
                ) : null}
                <T weight="bold" size={16}>
                  {p.name}
                </T>
                <TestPrice product={p} pet={pet} size={14.5} color={v2.teal} />
                <T size={13.5} color={v2.body} style={{ marginTop: 4, lineHeight: 19 }}>
                  {p.blurb}
                </T>
                {p.id !== "oral" ? (
                  <T size={12.5} color={v2.body} style={{ marginTop: 4 }}>
                    {`${p.counts[pet.species]} targets screened for ${pet.species}s`}
                  </T>
                ) : null}
              </View>
              <ArrowRight size={18} color={v2.body} style={{ alignSelf: "center" }} />
            </Card>
          ))}
        </View>

        {pet.member ? null : (
          <DarkCard style={{ marginTop: 24 }}>
            <Eyebrow light>Testing more than once?</Eyebrow>
            <T weight="bold" size={20} color="#FFFFFF" style={{ marginTop: 6, lineHeight: 26 }}>
              Two tests a year with Essentials
            </T>
            <T size={14.5} color={v2.white80} style={{ marginTop: 6, lineHeight: 22 }}>
              {`Two single tests a year for ${money(essentials.price)}, save ${money(essentials.save)}. Plus a plan that updates with every result, and 20% off any extra test.`}
            </T>
            <Button variant="light" compact to={`/membership?pet=${pet.id}&plan=essentials`} style={{ marginTop: 16, alignSelf: "flex-start" }} arrow>
              See Essentials
            </Button>
          </DarkCard>
        )}

        <MockNote>Mockup: prices are the one-off prices on petwealth.com. Nothing is added to a cart.</MockNote>
      </Page>
    </MockGate>
  );
}
