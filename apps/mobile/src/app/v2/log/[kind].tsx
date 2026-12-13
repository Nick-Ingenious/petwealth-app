import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Camera, Check, X } from "lucide-react-native";
import { T } from "@/components/ui";
import { LOG_KINDS, POOP_DAY, POOP_TIME, petById } from "@/components/v2/data";
import { LoggedBanner, Question, SavedActions, Summary, TestOffer, VetPrompt } from "@/components/v2/log-form";
import { Back, Button, Chip, Display, Eyebrow, MockGate, MockNote, Page, softShadow, v2 } from "@/components/v2/ui";

/**
 * Log bleeding gums, vomiting, a lost tooth and the rest (?pet=, default Kaia): when it happened, a
 * note and an optional photo. Poop has its own screen; brushing logs from Home. Mockup: nothing is
 * saved and the photo isn't uploaded.
 */
export default function V2LogKind() {
  const params = useLocalSearchParams<{ kind: string; pet?: string }>();
  const pet = petById(params.pet);
  const home = pet.id === "kaia" ? "/" : `/?pet=${pet.id}`;
  const found = LOG_KINDS.find((k) => k.id === params.kind);
  const kind = !found || found.id === "brush" || found.id === "poop" ? LOG_KINDS.find((k) => k.id === "other")! : found;

  const [day, setDay] = useState<string>("Today");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState(false);
  const [saved, setSaved] = useState(false);
  // "Something else" needs a note, or there's nothing to log.
  const needsNote = kind.id === "other";
  const ready = time !== "" && (!needsNote || note.trim() !== "");
  const vet = "vet" in kind ? kind.vet : undefined;
  const hint = "hint" in kind ? kind.hint : undefined;

  return (
    <MockGate>
      <Page>
        <Back to={home} />
        <Eyebrow style={{ marginTop: 24 }}>{`${pet.name}'s health log`}</Eyebrow>
        <Display size={40} style={{ marginTop: 6 }}>
          {kind.title}
        </Display>
        <T size={15} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
          {`A quick note now makes it easier to spot a pattern, and to tell ${pet.pron} vet what happened.`}
        </T>

        {saved ? (
          <View accessibilityLiveRegion="polite">
            <LoggedBanner pet={pet} panel={kind.panel} />
            <Summary
              rows={[
                ["What", kind.label],
                ["When", `${day}, ${time.toLowerCase()}`],
                ...(note.trim() ? [["Notes", note.trim()]] : []),
                ...(photo ? [["Photo", "1 photo"]] : []),
              ]}
            />
            {vet ? <VetPrompt>{vet}</VetPrompt> : null}
            {kind.panel ? <TestOffer pet={pet} panel={kind.panel} /> : null}
            <SavedActions
              pet={pet}
              onAnother={() => {
                setSaved(false);
                setTime("");
                setNote("");
                setPhoto(false);
              }}
            />
          </View>
        ) : (
          <>
            <Question n={1} title="When did it happen?">
              {POOP_DAY.map((d) => (
                <Chip key={d} label={d} on={day === d} onPress={() => setDay(d)} />
              ))}
              <View style={{ width: "100%" }} />
              {POOP_TIME.map((t) => (
                <Chip key={t} label={t} on={time === t} onPress={() => setTime(t)} />
              ))}
            </Question>

            <View style={{ marginTop: 28 }}>
              <T weight="bold" size={17}>
                <T weight="bold" size={17} color={v2.body}>
                  {"2. "}
                </T>
                {needsNote ? "What did you notice?" : "Anything else?"}
              </T>
              <T size={14} color={v2.body} style={{ marginTop: 4 }}>
                {needsNote ? "A line is enough." : "Optional. How much, how often, or anything that seemed different."}
              </T>
              <TextInput
                value={note}
                onChangeText={setNote}
                multiline
                placeholder={hint}
                placeholderTextColor="rgba(25,36,43,0.35)"
                style={{ marginTop: 12, minHeight: 96, borderRadius: 20, borderWidth: 1, borderColor: v2.ringLine, backgroundColor: "#FFFFFF", padding: 16, fontSize: 16, color: v2.ink, textAlignVertical: "top", ...softShadow }}
              />
            </View>

            <View style={{ marginTop: 28 }}>
              <T weight="bold" size={17}>
                <T weight="bold" size={17} color={v2.body}>
                  {"3. "}
                </T>
                Add a photo
              </T>
              <T size={14} color={v2.body} style={{ marginTop: 4 }}>
                Optional. A photo helps a vet see what you saw.
              </T>
              {photo ? (
                <View style={{ marginTop: 12, minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 20, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: v2.ringLine, paddingLeft: 16, paddingRight: 6 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Check size={16} color="#2FA866" strokeWidth={3} />
                    <T weight="semibold" size={15}>
                      Photo added
                    </T>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel="Remove photo" onPress={() => setPhoto(false)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
                    <X size={20} color={v2.body} />
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setPhoto(true)}
                  style={{ marginTop: 12, minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 20, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(25,36,43,0.25)", backgroundColor: "#FFFFFF" }}
                >
                  <Camera size={20} color={v2.ink} />
                  <T weight="semibold" size={15}>
                    Take or choose a photo
                  </T>
                </Pressable>
              )}
            </View>

            <View style={{ marginTop: 24, opacity: ready ? 1 : 0.4 }}>
              <Button onPress={() => (ready ? setSaved(true) : undefined)}>{`Save to ${pet.name}'s log`}</Button>
            </View>
            {!ready ? (
              <T size={13} color={v2.body} style={{ marginTop: 8, textAlign: "center" }}>
                {needsNote ? "Pick the time of day and say what you noticed to save." : "Pick the time of day to save."}
              </T>
            ) : null}
          </>
        )}

        <MockNote>{"Mockup: nothing is saved and the photo isn't uploaded."}</MockNote>
      </Page>
    </MockGate>
  );
}
