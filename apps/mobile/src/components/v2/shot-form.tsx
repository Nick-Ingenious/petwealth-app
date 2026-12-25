import { useState } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Calendar } from "lucide-react-native";
import { PET_LOG_NOTE_MAX, SHOT_EARLIEST_DAY, SHOT_NAME_MAX, addDays, nextShotProblem, shotDay, shotOptionLabel, shotReminderHint, shotTypesFor } from "@petwealth/domain";
import { DocumentField, type ChosenDocument } from "@/components/document-field";
import { fromIso, isoDate } from "@/components/pets/birthday-field";
import { T } from "@/components/ui";
import { errorMessage, keys, useApi, type V2PetLog } from "@/lib/api";
import { fonts } from "@/lib/theme";
import { Chip, v2 } from "./ui";

// Shared with the medicine form.
export const FORM_ERROR = "#B4440F";
export const formBox = { borderRadius: 20, borderWidth: 1, borderColor: "rgba(25,36,43,0.15)", paddingHorizontal: 16 } as const;
export const formInput = { ...formBox, marginTop: 6, fontSize: 16, color: v2.ink, fontFamily: fonts.regular } as const;

export function FormLabel({ children }: { children: string }) {
  return (
    <T weight="semibold" size={14} color={v2.body} style={{ marginTop: 16 }}>
      {children}
    </T>
  );
}

export function TextLink({ label, color = v2.teal, onPress }: { label: string; color?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: "center" }}>
      <T weight="semibold" size={15} color={color}>
        {label}
      </T>
    </Pressable>
  );
}

/** A day (yyyy-mm-dd). On iPhone the shown day counts once "Done" is tapped, so opening it by mistake sets nothing. */
export function DateField({ label, value, start, min, max, onChange, onClear }: { label: string; value: string; start: string; min: string; max?: string; onChange: (day: string) => void; onClear?: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const range = { minimumDate: fromIso(min), ...(max ? { maximumDate: fromIso(max) } : {}) };
  const open = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({ value: fromIso(value || start), mode: "date", ...range, onChange: (e, d) => e.type === "set" && d && onChange(isoDate(d)) });
    } else setDraft(draft === null ? value || start : null);
  };
  return (
    <>
      <FormLabel>{label}</FormLabel>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? shotDay(value) : "no date yet"}`}
        onPress={open}
        style={{ ...formBox, marginTop: 6, minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
      >
        <T color={value ? v2.ink : v2.body}>{value ? shotDay(value) : "Choose a date"}</T>
        <Calendar size={20} color={v2.body} />
      </Pressable>
      {draft !== null ? (
        <View style={{ marginTop: 4 }}>
          <DateTimePicker value={fromIso(draft)} mode="date" display="inline" themeVariant="light" {...range} accentColor={v2.teal} onChange={(_, d) => d && setDraft(isoDate(d))} />
          <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
            <TextLink label="Cancel" onPress={() => setDraft(null)} />
            <TextLink
              label="Done"
              onPress={() => {
                onChange(draft);
                setDraft(null);
              }}
            />
          </View>
        </View>
      ) : value && onClear ? (
        <View style={{ alignItems: "flex-start", marginLeft: -12 }}><TextLink label="Clear date" onPress={onClear} /></View>
      ) : null}
    </>
  );
}

/** The log card's "Shot" form, as on the portal: which shot, when, when the next one is due, a note and its paperwork. */
export function ShotForm({ log, petName, onSaved }: { log: V2PetLog; petName: string; onSaved: () => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [type, setType] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [day, setDay] = useState(log.today);
  const [next, setNext] = useState("");
  const [note, setNote] = useState("");
  const [doc, setDoc] = useState<ChosenDocument | null>(null);

  const save = useMutation({
    mutationFn: () =>
      api.post(`v2/plan/${log.petId}/logs`, {
        kind: "shot",
        shotType: type,
        day,
        note,
        ...(type === "other" ? { shotName: name } : {}),
        ...(next ? { nextDueOn: next } : {}),
        ...(doc ? { document: doc.dataUrl } : {}),
      }),
    onSuccess: async () => {
      await Promise.all([qc.invalidateQueries({ queryKey: ["v2", "plan"] }), qc.invalidateQueries({ queryKey: keys.petRecords(log.petId) })]);
      onSaved();
    },
  });

  const problem = next ? nextShotProblem(day, next) : null;
  const off = save.isPending || !type || Boolean(problem) || (type === "other" && !name.trim());

  return (
    <View>
      <FormLabel>Which shot?</FormLabel>
      <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        {shotTypesFor(log.species).map((t) => (
          <Chip key={t.id} label={shotOptionLabel(t)} on={type === t.id} onPress={() => setType(t.id)} />
        ))}
      </View>
      {type === "other" ? (
        <>
          <FormLabel>Name of the shot</FormLabel>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={SHOT_NAME_MAX}
            placeholder="As it's written on the paperwork"
            placeholderTextColor="rgba(74,85,101,0.6)"
            accessibilityLabel="Name of the shot"
            style={{ ...formInput, minHeight: 52 }}
          />
        </>
      ) : null}
      <DateField label="Date given" value={day} start={log.today} min={SHOT_EARLIEST_DAY} max={log.today} onChange={setDay} />
      <DateField label="Next shot due (optional)" value={next} start={addDays(day, 365)} min={addDays(day, 1)} onChange={setNext} onClear={() => setNext("")} />
      <T size={13.5} color={problem ? FORM_ERROR : v2.body} accessibilityLiveRegion="polite" style={{ marginTop: 6, lineHeight: 20 }}>
        {problem ?? (next ? shotReminderHint(next, log.today) : "Add the date from your vet and we'll remind you a month before.")}
      </T>
      <FormLabel>Add a note (optional)</FormLabel>
      <TextInput
        value={note}
        onChangeText={setNote}
        maxLength={PET_LOG_NOTE_MAX}
        multiline
        placeholder="Clinic, or how it went"
        placeholderTextColor="rgba(74,85,101,0.6)"
        accessibilityLabel="Add a note (optional)"
        style={{ ...formInput, minHeight: 72, paddingTop: 12, paddingBottom: 12, lineHeight: 22, textAlignVertical: "top" }}
      />
      <View style={{ marginTop: 12 }}>
        <DocumentField value={doc} onChange={setDoc} label="Add paperwork (optional)" />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: off, busy: save.isPending }}
        disabled={off}
        onPress={() => save.mutate()}
        style={{ marginTop: 16, minHeight: 52, borderRadius: 999, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center", opacity: off ? 0.4 : 1 }}
      >
        <T weight="semibold" size={16} color="#FFFFFF">
          {save.isPending ? "Saving" : `Save to ${petName}'s log`}
        </T>
      </Pressable>
      {save.isError ? (
        <T size={14} color={FORM_ERROR} accessibilityRole="alert" style={{ marginTop: 12 }}>
          {errorMessage(save.error)}
        </T>
      ) : null}
    </View>
  );
}
