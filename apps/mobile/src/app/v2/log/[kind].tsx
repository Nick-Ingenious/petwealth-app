import { useState } from "react";
import { TextInput, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { T } from "@/components/ui";
import { LOG_KINDS, petById } from "@/components/v2/data";
import { LoggedBanner, PhotoField, SavedActions, Summary, TestOffer, VetPrompt, WhenPicker } from "@/components/v2/log-form";
import { Back, Button, Display, Eyebrow, MockGate, MockNote, Page, softShadow, v2 } from "@/components/v2/ui";

/**
 * Log bleeding gums, vomiting, a lost tooth and the rest (?pet=, default Mochi): when it happened, a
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
            <WhenPicker n={1} day={day} setDay={setDay} time={time} setTime={setTime} />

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

            <PhotoField n={3} on={photo} set={setPhoto} />

            <View style={{ marginTop: 24, opacity: ready ? 1 : 0.4 }}>
              <Button onPress={() => (ready ? setSaved(true) : undefined)}>{`Save to ${pet.name}'s log`}</Button>
            </View>
            {!ready ? (
              <T size={13} color={v2.body} style={{ marginTop: 8, textAlign: "center" }}>
                {needsNote ? "Pick a time of day and say what you noticed to save." : "Pick a time of day to save."}
              </T>
            ) : null}
          </>
        )}

        <MockNote>{"Mockup: nothing is saved and the photo isn't uploaded."}</MockNote>
      </Page>
    </MockGate>
  );
}
