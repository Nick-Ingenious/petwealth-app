import { useState } from "react";
import { TextInput, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { T } from "@/components/ui";
import { POOP_ATE, POOP_DAY, POOP_LOOK, POOP_TIME, petById, poopNeedsVet } from "@/components/v2/data";
import { LoggedBanner, Question, SavedActions, Summary, TestOffer, VetPrompt, toggle } from "@/components/v2/log-form";
import { Back, Button, Chip, Display, Eyebrow, MockGate, MockNote, Page, softShadow, v2 } from "@/components/v2/ui";

/**
 * Log an irregular poop: what it looked like, when it happened and what they ate. Saving shows a
 * summary, a vet prompt for signs worth a vet's eye, and the fecal test. Mockup: nothing is saved.
 */
export default function V2LogPoop() {
  const params = useLocalSearchParams<{ pet?: string }>();
  const pet = petById(params.pet);
  const home = pet.id === "kaia" ? "/" : `/?pet=${pet.id}`;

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
        <Back to={home} />
        <Eyebrow style={{ marginTop: 24 }}>{`${pet.name}'s health log`}</Eyebrow>
        <Display size={40} style={{ marginTop: 6 }}>
          Log an irregular poop
        </Display>
        <T size={15} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
          {`A quick note now makes it easier to spot a pattern, and to tell ${pet.pron} vet what happened.`}
        </T>

        {saved ? (
          <View accessibilityLiveRegion="polite">
            <LoggedBanner pet={pet} panel="fecal" />
            <Summary
              rows={[
                ["When", `${day}, ${time.toLowerCase()}`],
                ["Looked", POOP_LOOK.filter((l) => look.includes(l.id)).map((l) => l.label).join(", ")],
                ["Ate", POOP_ATE.filter((a) => ate.includes(a.id)).map((a) => a.label).join(", ") || "Not sure"],
                ...(notes.trim() ? [["Notes", notes.trim()]] : []),
              ]}
            />
            {poopNeedsVet(look) ? (
              <VetPrompt>
                <T weight="bold" size={15} color="#8A4B0F">
                  {"Worth a vet's eye. "}
                </T>
                {`Blood, worms or straining can need a check, especially if it happens again or ${pet.name} seems unwell.`}
              </VetPrompt>
            ) : null}
            <TestOffer pet={pet} panel="fecal" />
            <SavedActions pet={pet} onAnother={reset} />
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
