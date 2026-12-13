import { useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { T } from "@/components/ui";
import { PRODUCTS, RESULTS, petById, planById, productById, testPrice } from "@/components/v2/data";
import { Back, Button, Card, Display, Eyebrow, List, MockGate, MockNote, Page, Row, SectionTitle, TestPrice, money, packshot, v2 } from "@/components/v2/ui";

/** The four oral bacteria, named from the sample oral result. */
const ORAL_BACTERIA = RESULTS.find((r) => r.id === "kaia-oral")!.findings.map((f) => f.name);

const COVERS: Record<string, string> = {
  complete: "Fecal, oral and respiratory testing in one box, for a full baseline.",
  fecal: "Parasites, bacteria and viruses, from one small stool sample.",
  respiratory: "The most common causes of coughs and sneezes, from two quick swabs.",
};

export default function V2Product() {
  const { id, pet: petId } = useLocalSearchParams<{ id: string; pet?: string }>();
  const p = productById(id) ?? PRODUCTS[0]!;
  const pet = petById(petId);
  const plan = planById(p.id === "complete" ? "complete" : "essentials");
  const [choice, setChoice] = useState<"once" | "member">("once");
  const insets = useSafeAreaInsets();

  const t = testPrice(p, pet);
  // A member pet already has a membership: just the 20% off one-off, no membership option.
  const options = pet.member
    ? [{ id: "once" as const, title: "Member price", sub: `20% off with ${pet.name}'s membership`, price: money(t.price) }]
    : [
        { id: "once" as const, title: "One-time", sub: p.save ? `Save ${money(p.save)} vs buying each test` : "Just this test", price: money(p.price) },
        {
          id: "member" as const,
          title: `With ${plan.name} membership`,
          sub: p.id === "complete" ? `Plus a follow-up test at month 6 · save ${money(plan.save)}` : `Two tests a year · save ${money(plan.save)}`,
          price: `${money(plan.price)}/yr`,
        },
      ];

  const footer = (
    <View style={{ backgroundColor: "#FFFFFF", paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16), borderTopWidth: 1, borderTopColor: v2.line }}>
      {choice === "once" ? (
        <Button>{`Add to cart · ${money(t.price)}`}</Button>
      ) : (
        <Button to={`/membership?pet=${pet.id}&plan=${plan.id}`}>{`Join ${plan.name} · ${money(plan.price)}/year`}</Button>
      )}
    </View>
  );

  return (
    <MockGate>
      <Page footer={footer}>
        <Back to={`/shop?pet=${pet.id}`} />
        <View style={{ marginTop: 16, height: 240, borderRadius: 28, backgroundColor: v2.stone, padding: 20 }}>
          <Image source={packshot(p.id, pet.species)} style={{ flex: 1 }} contentFit="contain" accessibilityLabel={p.name} />
        </View>

        <Eyebrow style={{ marginTop: 20 }}>{`For ${pet.name} · ${pet.species === "dog" ? "Dog" : "Cat"}`}</Eyebrow>
        <Display size={36} style={{ marginTop: 6 }}>
          {p.name}
        </Display>
        <View style={{ marginTop: 4 }}>
          <TestPrice product={p} pet={pet} size={22} save={false} color={v2.teal} />
        </View>
        <T size={15} color={v2.body} style={{ marginTop: 6, lineHeight: 22 }}>
          {p.blurb}
        </T>

        {/* One-time vs membership */}
        <View style={{ marginTop: 20, gap: 10 }}>
          {options.map((o) => {
            const on = o.id === choice;
            return (
              <Pressable
                key={o.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => setChoice(o.id)}
                style={{ flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 22, padding: 16, backgroundColor: "#FFFFFF", borderWidth: on ? 2 : 1, borderColor: on ? v2.teal : v2.ringLine }}
              >
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? v2.teal : "rgba(25,36,43,0.25)", alignItems: "center", justifyContent: "center" }}>
                  {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: v2.teal }} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <T weight="semibold" size={15.5}>
                    {o.title}
                  </T>
                  <T size={13.5} color={v2.body}>
                    {o.sub}
                  </T>
                </View>
                <T weight="bold" size={15.5}>
                  {o.price}
                </T>
              </Pressable>
            );
          })}
        </View>

        <SectionTitle style={{ marginTop: 32 }}>{"What's tested"}</SectionTitle>
        {p.id === "oral" ? (
          <List>
            {ORAL_BACTERIA.map((name, i) => (
              <Row key={name} first={i === 0}>
                <T size={15} style={{ fontStyle: "italic" }}>
                  {name}
                </T>
              </Row>
            ))}
          </List>
        ) : (
          <Card>
            <T weight="bold" size={28} color={v2.teal}>
              {String(p.counts[pet.species])}
            </T>
            <T size={14.5} color={v2.body}>
              {`pathogens tested for ${pet.species}s`}
            </T>
            <T size={14.5} style={{ marginTop: 10, lineHeight: 22 }}>
              {COVERS[p.id]}
            </T>
          </Card>
        )}

        <SectionTitle style={{ marginTop: 32 }}>How it works</SectionTitle>
        <View style={{ gap: 12 }}>
          {[
            ["Collect at home", "Everything you need is in the box."],
            ["Send it to our lab", "Mail your sample back to us."],
            ["Get results in the app", "Usually 24 to 48 hours,* with what each finding means and what to do next."],
          ].map(([title, body], i) => (
            <Card key={title} style={{ flexDirection: "row", gap: 16, padding: 16, borderRadius: 24 }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
                <T weight="bold" size={15} color="#FFFFFF">
                  {String(i + 1)}
                </T>
              </View>
              <View style={{ flex: 1 }}>
                <T weight="bold" size={15.5}>
                  {title}
                </T>
                <T size={14} color={v2.body} style={{ lineHeight: 21 }}>
                  {body}
                </T>
              </View>
            </Card>
          ))}
        </View>
        <T size={12.5} color={v2.body} style={{ marginTop: 12 }}>
          *Once your sample reaches our lab.
        </T>

        <MockNote>Mockup: nothing is added to a cart or charged.</MockNote>
      </Page>
    </MockGate>
  );
}
