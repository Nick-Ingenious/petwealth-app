import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Check } from "lucide-react-native";
import { Field, T } from "@/components/ui";
import { colors, radius } from "@/lib/theme";

/** The SMS consent line, word for word from the portal. Unticked by default for new customers. */
export const SMS_CONSENT =
  "Text me updates about my Petwealth kit: a reminder to mail my sample, and when it's on the way to the lab, arrives, and when results are ready. Kit updates only, no marketing. Optional. Message frequency varies. Message & data rates may apply. Reply STOP to opt out, HELP for help. SMS Terms at app-v2.petwealth.com/sms-terms. Privacy Policy at petwealth.com.";

/** +14155550142 to "(415) 555-0142" for editing; the server stores E.164 again. */
export function displayPhone(e164: string | null | undefined): string {
  const d = (e164 ?? "").replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : (e164 ?? "");
}

/** Checkbox row on a white card (SMS opt-in, "Unknown" birthday). */
export function Checkbox({ checked, onChange, children, card = true }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; card?: boolean }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={[{ flexDirection: "row", alignItems: "flex-start", gap: 12 }, card ? { backgroundColor: colors.paper, borderRadius: radius.lg, padding: 16 } : null]}
    >
      <View
        style={{
          width: 22,
          height: 22,
          marginTop: 1,
          borderRadius: 6,
          borderWidth: 1.5,
          borderColor: checked ? colors.violet : colors.field,
          backgroundColor: checked ? colors.violet : colors.paper,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {checked ? <Check size={15} color="#FFFFFF" strokeWidth={3} /> : null}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

/** Two big choice cards with a picture (Pet Parent / Pet Professional). */
export function ImageChoice<V extends string>({
  legend,
  value,
  options,
  onChange,
  error,
}: {
  legend: string;
  value: V | null;
  options: { value: V; label: string; image: ReactNode }[];
  onChange: (v: V) => void;
  error?: string;
}) {
  return (
    <View style={{ gap: 8 }}>
      <T size={18}>
        {legend} <T color={colors.danger}>*</T>
      </T>
      <View style={{ flexDirection: "row", gap: 12 }} accessibilityRole="radiogroup" accessibilityLabel={legend}>
        {options.map((o) => {
          const on = value === o.value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={o.label}
              onPress={() => onChange(o.value)}
              style={{
                flex: 1,
                alignItems: "center",
                gap: 4,
                paddingTop: 20,
                paddingBottom: 16,
                paddingHorizontal: 8,
                borderRadius: radius.xl,
                borderWidth: 1,
                borderColor: on ? colors.lilac300 : colors.zinc200,
                backgroundColor: on ? colors.lilac100 : colors.paper,
              }}
            >
              {o.image}
              <T weight="semibold" size={17}>
                {o.label}
              </T>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <T size={14} color={colors.danger}>
          {error}
        </T>
      ) : null}
    </View>
  );
}

export interface AddressValues {
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
}

export const emptyAddress: AddressValues = { line1: "", line2: "", city: "", region: "", postalCode: "" };

/** Street, apt, city, state and ZIP. The API checks them; `error` is the one address message. */
export function AddressFields({ value, onChange, error, labels }: { value: AddressValues; onChange: (v: AddressValues) => void; error?: string; labels?: { line1: string; state: string } }) {
  const set = (k: keyof AddressValues) => (t: string) => onChange({ ...value, [k]: t });
  return (
    <View style={{ gap: 12 }}>
      <Field label={labels?.line1 ?? "Street address"} value={value.line1} onChangeText={set("line1")} autoComplete="address-line1" textContentType="streetAddressLine1" maxLength={120} />
      <Field label="Apt, suite (optional)" value={value.line2} onChangeText={set("line2")} autoComplete="address-line2" textContentType="streetAddressLine2" maxLength={120} />
      <Field label="City" value={value.city} onChangeText={set("city")} autoComplete="postal-address-locality" textContentType="addressCity" maxLength={80} />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Field
            label={labels?.state ?? "State"}
            value={value.region}
            onChangeText={(t) => set("region")(t.toUpperCase())}
            autoCapitalize="characters"
            autoComplete="postal-address-region"
            textContentType="addressState"
            maxLength={2}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="ZIP" value={value.postalCode} onChangeText={set("postalCode")} keyboardType="number-pad" autoComplete="postal-code" textContentType="postalCode" maxLength={10} />
        </View>
      </View>
      {error ? (
        <T size={14} color={colors.danger}>
          {error}
        </T>
      ) : null}
    </View>
  );
}

/** Green "Saved." line after a successful save. */
export function SavedNote({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <T accessibilityRole="text" accessibilityLiveRegion="polite" weight="medium" size={15} color="#047857" style={{ textAlign: "center" }}>
      {message}
    </T>
  );
}
