import { useState } from "react";
import { ActionSheetIOS, Alert, Platform, Pressable, TextInput, View, type TextInputProps } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { Camera, Check, Lock } from "lucide-react-native";
import { BREEDS } from "@petwealth/domain";
import { T } from "@/components/ui";
import { fonts } from "@/lib/theme";
import type { Pet, SampleKit, Species } from "./data";
import { Button, HERO_DOG, v2 } from "./ui";
import { AiPortrait, StyledPhoto, type Look } from "./ai-portrait";

// ── Photo ───────────────────────────────────────────────────────────────

async function pick(source: "camera" | "library") {
  const perm = source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert(source === "camera" ? "Camera access is off" : "Photo access is off", `Turn on ${source === "camera" ? "camera" : "photo"} access for Petwealth in Settings to add a picture of your pet.`);
    return null;
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.8 };
  const res = source === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  return res.canceled ? null : (res.assets[0]?.uri ?? null);
}

function chooseSource(onPick: (s: "camera" | "library") => void) {
  const options = ["Take Photo", "Choose from Library", "Cancel"];
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: 2 }, (i) => (i === 0 ? onPick("camera") : i === 1 ? onPick("library") : null));
  } else {
    Alert.alert("Add a photo", undefined, [
      { text: "Take Photo", onPress: () => onPick("camera") },
      { text: "Choose from Library", onPress: () => onPick("library") },
      { text: "Cancel", style: "cancel" },
    ]);
  }
}

/** Pet photo for the add and edit forms. A picked photo previews right away (the mockup doesn't upload it). */
export function PhotoPicker({ name, hasPhoto }: { name?: string; hasPhoto?: boolean }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  /** A new photo opens the AI portrait step; the chosen look (or null for the original) applies after. */
  const [aiOpen, setAiOpen] = useState(false);
  const [look, setLook] = useState<Look | null>(null);
  const source = picked ? { uri: picked } : hasPhoto && !removed ? HERO_DOG : null;
  const choose = () => chooseSource(async (s) => {
    const uri = await pick(s);
    if (uri) {
      setPicked(uri);
      setLook(null);
      setAiOpen(true);
    }
  });

  return (
    <View>
    <View style={{ marginTop: 28, flexDirection: "row", alignItems: "center", gap: 20 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={source ? "Change photo" : "Add a photo"} onPress={choose} style={{ width: 112, height: 112 }}>
        <View style={{ width: 112, height: 112, borderRadius: 56, overflow: "hidden" }}>
          {picked && look ? (
            <StyledPhoto uri={picked} look={look} size={112} />
          ) : source ? (
            <Image source={source} style={{ flex: 1 }} contentFit="cover" />
          ) : (
            <LinearGradient colors={[v2.lilacSoft, v2.lilac]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
              {name ? (
                <T size={46} style={{ fontFamily: fonts.display, lineHeight: 54 }}>
                  {name[0]}
                </T>
              ) : (
                <>
                  <Camera size={24} color={v2.ink} />
                  <T weight="semibold" size={12} style={{ marginTop: 4 }}>
                    Add photo
                  </T>
                </>
              )}
            </LinearGradient>
          )}
        </View>
        {source || name ? (
          <View style={{ position: "absolute", right: -2, bottom: -2, width: 36, height: 36, borderRadius: 18, borderWidth: 3, borderColor: v2.canvas, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
            <Camera size={16} color="#FFFFFF" />
          </View>
        ) : null}
      </Pressable>
      <View style={{ flex: 1 }}>
        <Pressable accessibilityRole="button" onPress={choose}>
          <T weight="semibold" size={15.5} color={v2.teal}>
            {source ? "Change photo" : "Add a photo"}
          </T>
        </Pressable>
        <T size={13.5} color={v2.body} style={{ marginTop: 4, lineHeight: 20 }}>
          {source ? "Square photos of their face work best." : "No photo handy? We'll draw one from the breed. You can change it any time."}
        </T>
        {picked && look && !aiOpen ? (
          <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
            <View style={{ borderRadius: 999, backgroundColor: v2.stone, paddingHorizontal: 10, paddingVertical: 2 }}>
              <T weight="semibold" size={12.5} color={v2.body}>
                AI-styled
              </T>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setLook(null)}>
              <T weight="semibold" size={13.5} color={v2.body} style={{ textDecorationLine: "underline" }}>
                Switch back to original
              </T>
            </Pressable>
          </View>
        ) : null}
        {picked && !look && !aiOpen ? (
          <Pressable accessibilityRole="button" onPress={() => setAiOpen(true)} style={{ marginTop: 8 }}>
            <T weight="semibold" size={13.5} color={v2.teal}>
              Make it a portrait with AI
            </T>
          </Pressable>
        ) : null}
        {source ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setPicked(null);
              setRemoved(true);
              setLook(null);
              setAiOpen(false);
            }}
            style={{ marginTop: 8 }}
          >
            <T weight="semibold" size={13.5} color={v2.body} style={{ textDecorationLine: "underline" }}>
              Use the breed picture instead
            </T>
          </Pressable>
        ) : null}
      </View>
    </View>
    {picked && aiOpen ? (
      <AiPortrait
        uri={picked}
        name={name}
        onUse={(l) => {
          setLook(l);
          setAiOpen(false);
        }}
      />
    ) : null}
    </View>
  );
}

// ── Fields ──────────────────────────────────────────────────────────────

function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ marginTop: 22 }}>
      <T weight="semibold" size={14} style={{ marginBottom: 8 }}>
        {label}
      </T>
      <TextInput
        placeholderTextColor="rgba(25,36,43,0.35)"
        style={[{ height: 56, borderRadius: 18, borderWidth: 1, borderColor: v2.ringLine, backgroundColor: "#FFFFFF", paddingHorizontal: 16, fontSize: 16, color: v2.ink }, style]}
        {...props}
      />
    </View>
  );
}

function Choice<V extends string>({ legend, options, value, onChange, locked }: { legend: string; options: { value: V; label: string }[]; value?: V; onChange: (v: V) => void; locked?: boolean }) {
  return (
    <View style={{ marginTop: 22 }}>
      <T weight="semibold" size={14} style={{ marginBottom: 8 }}>
        {legend}
      </T>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {options.map((o) => {
          const on = value === o.value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, disabled: locked && !on }}
              disabled={locked}
              onPress={() => onChange(o.value)}
              style={{ flex: 1, minHeight: 52, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: on ? v2.teal : "#FFFFFF", borderWidth: on ? 0 : 1, borderColor: v2.ringLine, opacity: locked && !on ? 0.4 : 1 }}
            >
              <T weight="semibold" size={15.5} color={on ? "#FFFFFF" : v2.ink}>
                {o.label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const usDate = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${m}/${d}/${y}`;
};

/**
 * The pet form, for adding and editing. Same fields as the live form. Species is locked when a kit
 * set it, and on an existing pet (its results depend on it).
 */
export function PetForm({ pet, kit, species: initialSpecies, submit, onDone }: { pet?: Pet; kit?: SampleKit; species?: Species; submit: string; onDone: () => void }) {
  const [species, setSpecies] = useState<Species | undefined>(pet?.species ?? kit?.species ?? initialSpecies);
  const [breed, setBreed] = useState(pet?.breed ?? "");
  const [sex, setSex] = useState<"female" | "male" | undefined>(pet?.sex);
  const [fixed, setFixed] = useState<"yes" | "no" | undefined>(pet ? (pet.spayedNeutered ? "yes" : "no") : undefined);
  const [dobUnknown, setDobUnknown] = useState(false);
  const q = breed.trim().toLowerCase();
  const suggestions = species && q.length > 1 ? BREEDS[species].filter((b) => b.toLowerCase().includes(q) && b.toLowerCase() !== q).slice(0, 4) : [];
  const lockNote = kit ? `Set by kit ${kit.code}` : pet ? "Results are read for this species, so it can't change. Email us if it's wrong." : null;

  return (
    <View>
      <PhotoPicker name={pet?.name} hasPhoto={Boolean(pet?.photo)} />

      <Field label="Name" defaultValue={pet?.name} placeholder="What do you call them?" autoCorrect={false} />

      <Choice
        legend="Species"
        value={species}
        locked={Boolean(kit || pet)}
        onChange={(v) => {
          setSpecies(v);
          setBreed("");
        }}
        options={[
          { value: "dog", label: "Dog" },
          { value: "cat", label: "Cat" },
        ]}
      />
      {lockNote ? (
        <View style={{ marginTop: 8, flexDirection: "row", gap: 6 }}>
          <Lock size={14} color={v2.body} style={{ marginTop: 3 }} />
          <T size={13} color={v2.body} style={{ flex: 1, lineHeight: 20 }}>
            {lockNote}
          </T>
        </View>
      ) : null}

      <Field label="Breed" placeholder="Start typing, or choose Mixed breed" value={breed} onChangeText={setBreed} autoCorrect={false} />
      {suggestions.length ? (
        <View style={{ marginTop: 6, borderRadius: 18, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: v2.ringLine, overflow: "hidden" }}>
          {suggestions.map((b, i) => (
            <Pressable key={b} onPress={() => setBreed(b)} style={{ paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: v2.line }}>
              <T size={15}>{b}</T>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Field label="Birthday" defaultValue={pet ? usDate(pet.birthday) : undefined} placeholder="MM / DD / YYYY" keyboardType="number-pad" editable={!dobUnknown} style={{ opacity: dobUnknown ? 0.5 : 1 }} />
        </View>
        <View style={{ width: 130 }}>
          <Field label="Weight (lbs)" defaultValue={pet ? pet.weight.replace(/\D+$/, "").trim() : undefined} placeholder="0" keyboardType="decimal-pad" />
        </View>
      </View>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: dobUnknown }} onPress={() => setDobUnknown((d) => !d)} style={{ marginTop: 10, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: dobUnknown ? 0 : 1.5, borderColor: "rgba(25,36,43,0.3)", backgroundColor: dobUnknown ? v2.teal : "#FFFFFF", alignItems: "center", justifyContent: "center" }}>
          {dobUnknown ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
        </View>
        <T size={14.5} color={v2.body}>
          Not sure of the birthday (rescue or rehomed)
        </T>
      </Pressable>

      <Choice
        legend="Sex"
        value={sex}
        onChange={setSex}
        options={[
          { value: "female", label: "Female" },
          { value: "male", label: "Male" },
        ]}
      />
      <Choice
        legend="Spayed or neutered"
        value={fixed}
        onChange={setFixed}
        options={[
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
        ]}
      />

      <Button arrow style={{ marginTop: 32 }} onPress={onDone}>
        {submit}
      </Button>
    </View>
  );
}
