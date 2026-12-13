import { useState } from "react";
import { Pressable, TextInput, View, type TextInputProps } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Camera, Check, Lock } from "lucide-react-native";
import { BREEDS } from "@petwealth/domain";
import { T } from "@/components/ui";
import { kitByCode, type Species } from "@/components/v2/data";
import { Back, Button, Display, Eyebrow, MockGate, MockNote, Page, go, v2 } from "@/components/v2/ui";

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

/**
 * Add a pet, v2 style. Same fields as the live Add Pet form. Opened from a registered kit (?kit=)
 * the species is set by the kit and you go back to finish registering.
 */
export default function V2AddPet() {
  const params = useLocalSearchParams<{ kit?: string; species?: string }>();
  const kit = kitByCode(params.kit);
  const [species, setSpecies] = useState<Species | undefined>(kit?.species ?? (params.species === "dog" || params.species === "cat" ? params.species : undefined));
  const [breed, setBreed] = useState("");
  const [sex, setSex] = useState<"female" | "male">();
  const [fixed, setFixed] = useState<"yes" | "no">();
  const [dobUnknown, setDobUnknown] = useState(false);
  const back = kit ? `/register?kit=${kit.code}` : "";
  const q = breed.trim().toLowerCase();
  const suggestions = species && q.length > 1 ? BREEDS[species].filter((b) => b.toLowerCase().includes(q) && b.toLowerCase() !== q).slice(0, 4) : [];

  return (
    <MockGate>
      <Page>
        <Back to={back} />
        <Eyebrow style={{ marginTop: 24 }}>{kit ? "Before you register" : "Your pets"}</Eyebrow>
        <Display size={44} style={{ marginTop: 6 }}>
          Add a pet
        </Display>
        <T size={15} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
          So we can read results for their species, age and size.
        </T>

        <View style={{ marginTop: 28, flexDirection: "row", alignItems: "center", gap: 16 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Add a photo" style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: v2.lilac, alignItems: "center", justifyContent: "center" }}>
            <Camera size={24} color={v2.ink} />
            <T weight="semibold" size={12} style={{ marginTop: 4 }}>
              Add photo
            </T>
          </Pressable>
          <T size={14} color={v2.body} style={{ flex: 1, lineHeight: 21 }}>
            No photo handy? We'll draw one from the breed. You can change it any time.
          </T>
        </View>

        <Field label="Name" placeholder="What do you call them?" autoCorrect={false} />

        <Choice
          legend="Species"
          value={species}
          locked={Boolean(kit)}
          onChange={(v) => {
            setSpecies(v);
            setBreed("");
          }}
          options={[
            { value: "dog", label: "Dog" },
            { value: "cat", label: "Cat" },
          ]}
        />
        {kit ? (
          <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Lock size={14} color={v2.body} />
            <T size={13} color={v2.body}>{`Set by kit ${kit.code}`}</T>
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
            <Field label="Birthday" placeholder="MM / DD / YYYY" keyboardType="number-pad" editable={!dobUnknown} style={{ opacity: dobUnknown ? 0.5 : 1 }} />
          </View>
          <View style={{ width: 130 }}>
            <Field label="Weight (lbs)" placeholder="0" keyboardType="decimal-pad" />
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

        <Button arrow style={{ marginTop: 32 }} onPress={() => (router.canGoBack() ? router.back() : go(back))}>
          {kit ? "Add pet and keep registering" : "Add pet"}
        </Button>

        <MockNote>
          {`Mockup: the form isn't saved, and Add pet goes back ${kit ? "to registering" : "home"}. The live Add Pet form already saves all of these fields and draws the breed picture.`}
        </MockNote>
      </Page>
    </MockGate>
  );
}
