import { useState, type ReactNode } from "react";
import { Linking, Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { ArrowRight, Camera, Check, TriangleAlert, X } from "lucide-react-native";
import { T } from "@/components/ui";
import { LOG_KINDS, PANEL_NAME, PAWP_URL, POOP_DAY, POOP_TIME, headline, logText, logsFor, planById, productById, recentResult, testPrice, type Panel, type Pet } from "./data";
import { Button, Card, Chip, Eyebrow, TestPrice, TextLink, go, money, packshot, v2 } from "./ui";

/** Shared pieces of the log screens: questions, the vet prompt, the test offer and the Home log card. */

export const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

export function Question({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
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

/** Question title with its number, for questions that aren't a row of chips. */
export function QuestionTitle({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return (
    <>
      <T weight="bold" size={17}>
        <T weight="bold" size={17} color={v2.body}>{`${n}. `}</T>
        {title}
      </T>
      {hint ? (
        <T size={14} color={v2.body} style={{ marginTop: 4 }}>
          {hint}
        </T>
      ) : null}
    </>
  );
}

/** One labelled row of single-choice chips inside a question. */
function PickOne({ label, options, value, onChange }: { label: string; options: readonly string[]; value: string; onChange: (v: string) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ marginTop: 12 }}>
      <T weight="semibold" size={12.5} color={v2.body} style={{ letterSpacing: 0.8, textTransform: "uppercase" }}>
        {label}
      </T>
      <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((o) => (
          <Chip key={o} label={o} on={value === o} onPress={() => onChange(o)} />
        ))}
      </View>
    </View>
  );
}

/** "When did it happen?": the day and the time of day, as two separate picks. */
export function WhenPicker({ n, day, setDay, time, setTime }: { n: number; day: string; setDay: (v: string) => void; time: string; setTime: (v: string) => void }) {
  return (
    <View style={{ marginTop: 28 }}>
      <QuestionTitle n={n} title="When did it happen?" hint="Pick a day and a time of day." />
      <PickOne label="Day" options={POOP_DAY} value={day} onChange={setDay} />
      <PickOne label="Time of day" options={POOP_TIME} value={time} onChange={setTime} />
    </View>
  );
}

/** Optional photo for any log. Mockup: "taking" one just marks it added. */
export function PhotoField({ n, on, set }: { n: number; on: boolean; set: (v: boolean) => void }) {
  return (
    <View style={{ marginTop: 28 }}>
      <QuestionTitle n={n} title="Add a photo" hint="Optional. A photo helps a vet see what you saw." />
      {on ? (
        <View style={{ marginTop: 12, minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 20, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: v2.ringLine, paddingLeft: 16, paddingRight: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Check size={16} color="#2FA866" strokeWidth={3} />
            <T weight="semibold" size={15}>
              Photo added
            </T>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Remove photo" onPress={() => set(false)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <X size={20} color={v2.body} />
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => set(true)}
          style={{ marginTop: 12, minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 20, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(25,36,43,0.25)", backgroundColor: "#FFFFFF" }}
        >
          <Camera size={20} color={v2.ink} />
          <T weight="semibold" size={15}>
            Take or choose a photo
          </T>
        </Pressable>
      )}
    </View>
  );
}

/** Green "Logged" banner at the top of a saved log. */
export function LoggedBanner({ pet, panel }: { pet: Pet; panel: Panel | null }) {
  return (
    <View style={{ marginTop: 24, flexDirection: "row", gap: 12, borderRadius: 24, backgroundColor: "rgba(47,168,102,0.12)", padding: 16 }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: "#2FA866", alignItems: "center", justifyContent: "center" }}>
        <Check size={14} color="#FFFFFF" strokeWidth={3} />
      </View>
      <T size={15} color="#155C36" style={{ flex: 1, lineHeight: 22 }}>
        <T weight="semibold" size={15} color="#155C36">{`Logged for ${pet.name}. `}</T>
        {`It's in ${pet.pron} health log${panel ? `, and shows on ${pet.pron} ${PANEL_NAME[panel].toLowerCase()} results` : ""}, so you and ${pet.pron} vet can spot patterns.`}
      </T>
    </View>
  );
}

/** The saved entry as label and value rows. */
export function Summary({ rows }: { rows: string[][] }) {
  return (
    <Card style={{ marginTop: 16, paddingVertical: 4 }}>
      {rows.map(([k, v], i) => (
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
  );
}

/** Amber prompt to talk with a vet, for signs worth a vet's eye. */
export function VetPrompt({ children }: { children: ReactNode }) {
  return (
    <View style={{ marginTop: 16, borderRadius: 24, backgroundColor: "#FDF6E3", padding: 20 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <TriangleAlert size={20} color="#8A4B0F" />
        <T size={15} color="#8A4B0F" style={{ flex: 1, lineHeight: 22 }}>
          {children}
        </T>
      </View>
      <Button variant="lilac" compact style={{ marginTop: 16 }} onPress={() => Linking.openURL(PAWP_URL)}>
        Talk with a vet now
      </Button>
      <T size={12.5} color={v2.body} style={{ marginTop: 8, textAlign: "center" }}>
        Licensed vets available 24/7. Powered by Pawp.
      </T>
    </View>
  );
}

/** Done (to Home), See health log and Log another, under every saved log. */
export function SavedActions({ pet, onAnother }: { pet: Pet; onAnother: () => void }) {
  return (
    <>
      <Button style={{ marginTop: 24 }} onPress={() => go(`/?pet=${pet.id}`)}>
        Done
      </Button>
      <Button variant="secondary" style={{ marginTop: 12 }} onPress={() => go(`/log?pet=${pet.id}`)}>
        {`See ${pet.name}'s health log`}
      </Button>
      <View style={{ marginTop: 8, alignItems: "center" }}>
        <Pressable accessibilityRole="button" onPress={onAnother} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 16 }}>
          <T weight="semibold" size={14.5} color={v2.teal}>
            Log another
          </T>
        </Pressable>
      </View>
    </>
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

const PITCH: Record<Panel, { title: string; covers: string }> = {
  fecal: { title: "Find the cause with a fecal test", covers: "parasites, bacteria and viruses" },
  oral: { title: "See what's behind it with an oral test", covers: "the bacteria behind gum disease" },
  respiratory: { title: "See what's behind it with a respiratory test", covers: "common viruses and bacteria" },
};

/**
 * After a log: the test that looks into it. A pet tested for it in the last 90 days gets a link to
 * that result instead. Otherwise the same buy options as the product page: member price for a
 * member, or one-time vs Essentials for a pet without a membership.
 */
export function TestOffer({ pet, panel }: { pet: Pet; panel: Panel }) {
  const [member, setMember] = useState(false);
  const recent = recentResult(pet.id, panel);
  const name = PANEL_NAME[panel].toLowerCase();
  const shop = `/shop/${panel}?pet=${pet.id}`;

  if (recent) {
    return (
      <Card style={{ marginTop: 20 }}>
        <Eyebrow>{`${pet.name}'s last ${name} test · ${recent.date}`}</Eyebrow>
        <Pressable accessibilityRole="link" onPress={() => go(`/results/${recent.id}`)} style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <T weight="bold" size={20} style={{ flex: 1 }}>
            {headline(recent)}
          </T>
          <ArrowRight size={20} color={v2.body} />
        </Pressable>
        <T size={14.5} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
          {recent.status === "processing"
            ? "Results are on the way. What you logged will show next to them."
            : "If it keeps happening, test again to see what's changed, or talk with a vet."}
        </T>
        {recent.status === "processing" ? null : (
          <View style={{ marginTop: 12, alignSelf: "flex-start" }}>
            <TextLink to={shop}>Test again</TextLink>
          </View>
        )}
      </Card>
    );
  }

  const p = productById(panel)!;
  const t = testPrice(p, pet);
  const plan = planById("essentials");
  const save = p.price * 2 - plan.price;
  const pitch = PITCH[panel];

  return (
    <View style={{ marginTop: 20, borderRadius: 28, backgroundColor: "#F1EBFF", padding: 20 }}>
      <Eyebrow style={{ color: "rgba(25,36,43,0.7)" }}>{`Recommended for ${pet.name}`}</Eyebrow>
      <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={{ width: 76, height: 76, borderRadius: 18, backgroundColor: "#FFFFFF", padding: 6 }}>
          <Image source={packshot(panel, pet.species)} style={{ flex: 1 }} contentFit="contain" accessibilityLabel={`${PANEL_NAME[panel]} test`} />
        </View>
        <View style={{ flex: 1 }}>
          <T weight="bold" size={18} style={{ lineHeight: 23 }}>
            {pitch.title}
          </T>
          <T size={14} color={v2.body} style={{ marginTop: 4, lineHeight: 20 }}>
            {/* Oral never quotes its count. */}
            {(panel === "oral" ? `Screens for ${pitch.covers}.` : `Screens for ${p.counts[pet.species]} targets, including ${pitch.covers}.`) +
              " Results in 24 to 48 hours.*"}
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
            badge={save > 0 ? `Save ${money(save)}` : undefined}
          />
        )}
      </View>

      <Button style={{ marginTop: 16 }} onPress={() => go(member ? `/membership?pet=${pet.id}&plan=essentials` : `${shop}&added=1`)}>
        {member ? `Join ${plan.name} · ${money(plan.price)}/year` : `Buy ${name} test · ${money(t.price)}`}
      </Button>
      <T size={13} color={v2.body} style={{ marginTop: 8, textAlign: "center" }}>
        Ships back free with the prepaid return label
      </T>
      <T size={12.5} color={v2.body} style={{ marginTop: 12 }}>
        *Once your sample reaches our lab.
      </T>
      <View style={{ marginTop: 8, alignSelf: "flex-start" }}>
        <TextLink to={shop}>{`See what the ${name} test checks for`}</TextLink>
      </View>
    </View>
  );
}

/**
 * One-tap log chips. "Brushed teeth" logs straight away and adds a day to the streak; the rest open
 * their log screen. Set `brush` to false to leave brushing out (the Health log screen), and
 * `compact` to show the three most common with a "More" chip (Home).
 */
export function LogChips({ pet, brush = true, compact = false, streak = 12 }: { pet: Pet; brush?: boolean; compact?: boolean; streak?: number }) {
  const [brushed, setBrushed] = useState(false);
  // Compact (Home): the three most common, then "More" opens the rest in place.
  const [all, setAll] = useState(!compact);
  const kinds = LOG_KINDS.filter((k) => k.id !== "brush");
  const shown = all ? kinds : kinds.slice(0, 3);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} accessibilityLiveRegion="polite">
      {brush ? <Chip label={brushed ? `Brushed today · Day ${streak + 1}` : "Brushed teeth"} on={brushed} onPress={() => setBrushed(!brushed)} /> : null}
      {shown.map((k) => (
        <Chip key={k.id} label={k.label} onPress={() => go(`/log/${k.id}?pet=${pet.id}`)} />
      ))}
      {all ? null : <Chip label="More" onPress={() => setAll(true)} />}
    </View>
  );
}

/** Home: log something for the pet in one tap, with the latest entry and a way into the full log. */
export function LogCard({ pet, style }: { pet: Pet; style?: StyleProp<ViewStyle> }) {
  const entries = logsFor(pet.id);
  const latest = entries[0] ? logText(entries[0]) : null;
  return (
    <Card style={style}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <T weight="bold" size={19}>{`Log for ${pet.name}`}</T>
        {entries.length ? <TextLink to={`/log?pet=${pet.id}`}>See all</TextLink> : null}
      </View>
      <T size={14.5} color={v2.body} style={{ marginTop: 4, lineHeight: 21 }}>
        {`Noticed something? Log it so you and ${pet.pron} vet can spot patterns.`}
      </T>
      <View style={{ marginTop: 16 }}>
        <LogChips pet={pet} compact />
      </View>
      {latest ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => go(`/log?pet=${pet.id}`)}
          style={{ marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: v2.line, flexDirection: "row", alignItems: "center", gap: 12 }}
        >
          <T size={14.5} style={{ flex: 1 }}>
            <T size={14.5} color={v2.body}>
              Latest:{" "}
            </T>
            <T weight="semibold" size={14.5}>
              {latest.title}
            </T>
            <T size={14.5} color={v2.body}>{` · ${latest.when}`}</T>
          </T>
          <T size={13.5} color={v2.body}>{`${entries.length} logged`}</T>
          <ArrowRight size={16} color={v2.body} />
        </Pressable>
      ) : null}
    </Card>
  );
}
