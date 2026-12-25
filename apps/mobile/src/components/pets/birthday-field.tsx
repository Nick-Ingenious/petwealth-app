import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Calendar } from "lucide-react-native";
import { Button, T } from "@/components/ui";
import { Checkbox } from "@/components/forms/fields";
import { colors, radius } from "@/lib/theme";

/** yyyy-mm-dd in the phone's own calendar (no time zone shift). */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The other way: midnight on that day on the phone. */
export function fromIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

const display = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" });

/** Birthday with "Unknown (rescue or rehomed)", which the API saves as no birthday. */
export function BirthdayField({ value, unknown, onChange, onUnknownChange, error }: { value: string | null; unknown: boolean; onChange: (iso: string) => void; onUnknownChange: (v: boolean) => void; error?: string }) {
  const [iosOpen, setIosOpen] = useState(false);
  const today = new Date();
  const current = value ? fromIso(value) : new Date(today.getFullYear() - 2, today.getMonth(), today.getDate());

  function open() {
    if (unknown) return;
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: current,
        mode: "date",
        maximumDate: today,
        minimumDate: new Date(1990, 0, 1),
        onChange: (e, d) => e.type === "set" && d && onChange(isoDate(d)),
      });
    } else setIosOpen((o) => !o);
  }

  return (
    <View style={{ gap: 8 }}>
      <T size={14} color={colors.zinc500}>
        Birthday*
      </T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={value && !unknown ? `Birthday: ${display.format(current)}. Change birthday` : "Choose birthday"}
        accessibilityState={{ disabled: unknown }}
        onPress={open}
        style={{
          height: 56,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: error ? colors.danger : colors.zinc200,
          backgroundColor: colors.paper,
          paddingHorizontal: 20,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          opacity: unknown ? 0.5 : 1,
        }}
      >
        <T size={16} color={value && !unknown ? colors.ink : colors.zinc500}>
          {value && !unknown ? display.format(current) : "Choose a date"}
        </T>
        <Calendar size={20} color={colors.zinc500} />
      </Pressable>
      {iosOpen && !unknown ? (
        <View style={{ backgroundColor: colors.paper, borderRadius: radius.lg, padding: 8 }}>
          <DateTimePicker
            value={current}
            mode="date"
            display="inline"
            maximumDate={today}
            minimumDate={new Date(1990, 0, 1)}
            accentColor={colors.violet}
            onChange={(_, d) => d && onChange(isoDate(d))}
          />
          <Button title="Done" variant="outline" size="md" onPress={() => setIosOpen(false)} />
        </View>
      ) : null}
      <Checkbox
        card={false}
        checked={unknown}
        onChange={(v) => {
          onUnknownChange(v);
          if (v) setIosOpen(false);
        }}
      >
        <T size={16} color={colors.zinc700}>
          Unknown (rescue or rehomed)
        </T>
      </Checkbox>
      {error ? (
        <T size={14} color={colors.danger}>
          {error}
        </T>
      ) : null}
    </View>
  );
}
