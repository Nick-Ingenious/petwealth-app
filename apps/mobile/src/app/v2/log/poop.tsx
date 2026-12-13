import { useState, type ReactNode } from "react";
import { Linking, Pressable, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { Check, TriangleAlert } from "lucide-react-native";
import { T } from "@/components/ui";
import { PAWP_URL, POOP_ATE, POOP_DAY, POOP_LOOK, POOP_TIME, petById, planById, poopNeedsVet, productById, testPrice, type Pet } from "@/components/v2/data";
import { Back, Button, Card, Chip, Display, Eyebrow, MockGate, MockNote, Page, TestPrice, TextLink, go, money, packshot, softShadow, v2 } from "@/components/v2/ui";

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

function Question({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: 28 }}>
      <T weight="bold" size={17}>
        <T weight="bold" size={17} color={v2.body}>{`${n}. `}</T>
        {title}
      </T>
      {hint ? (
        <T size={14} color={v2.body} style={{ marginTop: 4 }}>
          {hint}
        </T>
      ) : null}
      <View style={{ marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>
    </View>
  );
}

/** One buy option: a radio-style card with its price. */
function Option({ on, onPress, title, price, body, badge }: { on: boolean; onPress: () => void; title: string; price: ReactNode; body: string; badge?: string }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={{ flexDirection: "row", gap: 12, borderRadius: 20, backgroundColor: "#FFFFFF", padding: 16, borderWidth: on ? 2 : 1, borderColor: on ? v2.teal : v2.ringLine }}
    >
      <View style={{ marginTop: 2, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? v2.teal : "rgba(25,36,43,0.25)", alignItems: "center", justifyContent: "center" }}>
        {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: v2.teal }} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <T weight="bold" size={16} style={{ flex: 1 }}>
            {title}
          </T>
          {price}
        </View>
        <T size={14} color={v2.body} style={{ lineHeight: 20 }}>
          {body}
        </T>
        {badge ? (
          <View style={{ marginTop: 8, alignSelf: "flex-start", borderRadius: 999, backgroundColor: v2.lilac, paddingHorizontal: 10, paddingVertical: 4 }}>
            <T weight="bold" size={12.5}>
              {badge}
            </T>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * After a log: recommend the fecal test, with the same buy options as its product page. A member
 * pet gets the member price; a pet without a membership can also pick Essentials.
 */
function FecalOffer({ pet }: { pet: Pet }) {
  const p = productById("fecal")!;
  const t = testPrice(p, pet);
  const plan = planById("essentials");
  const save = p.price * 2 - plan.price;
  const [member, setMember] = useState(false);

  return (
    <View style={{ marginTop: 20, borderRadius: 28, backgroundColor: "#F1EBFF", padding: 20 }}>
      <Eyebrow style={{ color: "rgba(25,36,43,0.7)" }}>{`Recommended for ${pet.name}`}</Eyebrow>
      <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={{ width: 76, height: 76, borderRadius: 18, backgroundColor: "#FFFFFF", padding: 6 }}>
          <Image source={packshot("fecal", pet.species)} style={{ flex: 1 }} contentFit="contain" accessibilityLabel="Fecal test" />
        </View>
        <View style={{ flex: 1 }}>
          <T weight="bold" size={18} style={{ lineHeight: 23 }}>
            Find the cause with a fecal test
          </T>
          <T size={14} color={v2.body} style={{ marginTop: 4, lineHeight: 20 }}>
            {`Screens for ${p.counts[pet.species]} targets, including common parasites and bacteria. Results in 24 to 48 hours.*`}
          </T>
        </View>
      </View>

      <View style={{ marginTop: 16, gap: 10 }}>
        <Option
          on={!member}
          onPress={() => setMember(false)}
          title="One-time purchase"
          price={<TestPrice product={p} pet={pet} size={16} save={false} color={v2.ink} />}
          body={pet.member ? `Member price for ${pet.name}: 20% off with ${pet.pron} membership.` : `Just this test, for ${pet.name}.`}
        />
        {pet.member ? null : (
          <Option
            on={member}
            onPress={() => setMember(true)}
            title={`${plan.name} membership`}
            price={
              <T weight="bold" size={16}>
                {`${money(plan.price)}/yr`}
              </T>
            }
            body="This test now and again in 6 months, plus an action plan and 20% off any extra test."
            badge={`Save ${money(save)}`}
          />
        )}
      </View>

      <Button style={{ marginTop: 16 }} onPress={() => go(member ? `/membership?pet=${pet.id}&plan=essentials` : `/shop/fecal?pet=${pet.id}&added=1`)}>
        {member ? `Join ${plan.name} · ${money(plan.price)}/year` : `Buy fecal test · ${money(t.price)}`}
      </Button>
      <T size={13} color={v2.body} style={{ marginTop: 8, textAlign: "center" }}>
        Ships back free with the prepaid return label
      </T>
      <T size={12.5} color={v2.body} style={{ marginTop: 12 }}>
        *Once your sample reaches our lab.
      </T>
      <View style={{ marginTop: 8, alignSelf: "flex-start" }}>
        <TextLink to={`/shop/fecal?pet=${pet.id}`}>See what the fecal test checks for</TextLink>
      </View>
    </View>
  );
}

/**
 * Log an irregular poop: what it looked like, when it happened and what they ate. Saving shows a
 * summary, a vet prompt for signs worth a vet's eye, and the fecal test. Mockup: nothing is saved.
 */
export default function V2LogPoop() {
  const params = useLocalSearchParams<{ pet?: string }>();
  const pet = petById(params.pet);
  const plan = pet.id === "kaia" ? "/plan" : `/plan?pet=${pet.id}`;

  const [look, setLook] = useState<string[]>([]);
  const [day, setDay] = useState<string>("Today");
  const [time, setTime] = useState("");
  const [ate, setAte] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState(false);
  const ready = look.length > 0 && time !== "";

  const reset = () => {
    setSaved(false);
    setLook([]);
    setTime("");
    setAte([]);
    setNotes("");
  };

  return (
    <MockGate>
      <Page>
        <Back to={plan} />
        <Eyebrow style={{ marginTop: 24 }}>{`${pet.name}'s health log`}</Eyebrow>
        <Display size={40} style={{ marginTop: 6 }}>
          Log an irregular poop
        </Display>
        <T size={15} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
          {`A quick note now makes it easier to spot a pattern, and to tell ${pet.pron} vet what happened.`}
        </T>

        {saved ? (
          <View accessibilityLiveRegion="polite">
            <View style={{ marginTop: 24, flexDirection: "row", gap: 12, borderRadius: 24, backgroundColor: "rgba(47,168,102,0.12)", padding: 16 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: "#2FA866", alignItems: "center", justifyContent: "center" }}>
                <Check size={14} color="#FFFFFF" strokeWidth={3} />
              </View>
              <T size={15} color="#155C36" style={{ flex: 1, lineHeight: 22 }}>
                <T weight="semibold" size={15} color="#155C36">{`Logged for ${pet.name}. `}</T>
                {`It's kept with ${pet.pron} results, so you and ${pet.pron} vet can spot patterns.`}
              </T>
            </View>

            <Card style={{ marginTop: 16, paddingVertical: 4 }}>
              {[
                ["When", `${day}, ${time.toLowerCase()}`],
                ["Looked", POOP_LOOK.filter((l) => look.includes(l.id)).map((l) => l.label).join(", ")],
                ["Ate", POOP_ATE.filter((a) => ate.includes(a.id)).map((a) => a.label).join(", ") || "Not sure"],
                ...(notes.trim() ? [["Notes", notes.trim()]] : []),
              ].map(([k, v], i) => (
                <View key={k} style={{ flexDirection: "row", gap: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: v2.line }}>
                  <T weight="semibold" size={14} color={v2.body} style={{ width: 64 }}>
                    {k}
                  </T>
                  <T size={15} style={{ flex: 1 }}>
                    {v}
                  </T>
                </View>
              ))}
            </Card>

            {poopNeedsVet(look) ? (
              <View style={{ marginTop: 16, borderRadius: 24, backgroundColor: "#FDF6E3", padding: 20 }}>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <TriangleAlert size={20} color="#8A4B0F" />
                  <T size={15} color="#8A4B0F" style={{ flex: 1, lineHeight: 22 }}>
                    <T weight="bold" size={15} color="#8A4B0F">
                      {"Worth a vet's eye. "}
                    </T>
                    {`Blood, worms or straining can need a check, especially if it happens again or ${pet.name} seems unwell.`}
                  </T>
                </View>
                <Button variant="lilac" compact style={{ marginTop: 16 }} onPress={() => Linking.openURL(PAWP_URL)}>
                  Talk with a vet now
                </Button>
                <T size={12.5} color={v2.body} style={{ marginTop: 8, textAlign: "center" }}>
                  Licensed vets available 24/7. Powered by Pawp.
                </T>
              </View>
            ) : null}

            <FecalOffer pet={pet} />

            <Button style={{ marginTop: 24 }} onPress={() => go(plan)}>
              Done
            </Button>
            <Button variant="secondary" style={{ marginTop: 12 }} onPress={reset}>
              Log another
            </Button>
          </View>
        ) : (
          <>
            <Question n={1} title="What did it look like?" hint="Pick all that apply.">
              {POOP_LOOK.map((l) => (
                <Chip key={l.id} label={l.label} on={look.includes(l.id)} onPress={() => setLook(toggle(look, l.id))} />
              ))}
            </Question>

            <Question n={2} title="When did it happen?">
              {POOP_DAY.map((d) => (
                <Chip key={d} label={d} on={day === d} onPress={() => setDay(d)} />
              ))}
              <View style={{ width: "100%" }} />
              {POOP_TIME.map((t) => (
                <Chip key={t} label={t} on={time === t} onPress={() => setTime(t)} />
              ))}
            </Question>

            <Question n={3} title={`What did ${pet.name} eat in the day before?`} hint="Pick all that apply. A change in food is a common cause.">
              {POOP_ATE.map((a) => (
                <Chip key={a.id} label={a.label} on={ate.includes(a.id)} onPress={() => setAte(toggle(ate, a.id))} />
              ))}
            </Question>

            <View style={{ marginTop: 28 }}>
              <T weight="bold" size={17}>
                Anything else?
              </T>
              <T size={14} color={v2.body} style={{ marginTop: 4 }}>
                Optional. What they ate, how much, or anything that seemed different.
              </T>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                multiline
                placeholder="Switched to a new kibble on Monday"
                placeholderTextColor="rgba(25,36,43,0.35)"
                style={{ marginTop: 12, minHeight: 96, borderRadius: 20, borderWidth: 1, borderColor: v2.ringLine, backgroundColor: "#FFFFFF", padding: 16, fontSize: 16, color: v2.ink, textAlignVertical: "top", ...softShadow }}
              />
            </View>

            <View style={{ marginTop: 24, opacity: ready ? 1 : 0.4 }}>
              <Button onPress={() => (ready ? setSaved(true) : undefined)}>{`Save to ${pet.name}'s log`}</Button>
            </View>
            {!ready ? (
              <T size={13} color={v2.body} style={{ marginTop: 8, textAlign: "center" }}>
                Pick what it looked like and the time of day to save.
              </T>
            ) : null}
          </>
        )}

        <MockNote>Mockup: nothing is saved. Picking blood, worms or straining shows the vet prompt after you save.</MockNote>
      </Page>
    </MockGate>
  );
}
