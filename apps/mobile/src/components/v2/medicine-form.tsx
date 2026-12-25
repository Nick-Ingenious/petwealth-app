import { useState } from "react";
import { Alert, Platform, Pressable, TextInput, View } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock, X } from "lucide-react-native";
import {
  MEDICINE_DOSE_MAX,
  MEDICINE_EVERY_MAX,
  MEDICINE_NAME_MAX,
  MEDICINE_TIMES_MAX,
  MEDICINE_UNITS,
  PET_LOG_NOTE_MAX,
  SHOT_EARLIEST_DAY,
  addDays,
  clockTime,
  medicineReminderHint,
  scheduleProblem,
  type MedicineUnit,
} from "@petwealth/domain";
import { isoDate } from "@/components/pets/birthday-field";
import { T } from "@/components/ui";
import { errorMessage, useApi, type V2PetLog } from "@/lib/api";
import { usePushStatus } from "@/lib/push";
import { DateField, FORM_ERROR, FormLabel, TextLink, formBox, formInput } from "./shot-form";
import { Chip, go, softShadow, v2 } from "./ui";

type Medicine = V2PetLog["medicines"][number];

const PLACEHOLDER = "rgba(74,85,101,0.6)";
const row = { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 8 } as const;

const timeOf = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
/** Any winter day does: only the time is read back. */
const atTime = (time: string) => {
  const [h, m] = time.split(":").map(Number) as [number, number];
  return new Date(2026, 0, 15, h, m);
};

/** A time (HH:MM). What the wheel shows counts straight away, so saving without closing it can't keep the old time. */
function TimeField({ label, value, onChange, onRemove }: { label: string; value: string; onChange: (time: string) => void; onRemove?: () => void }) {
  const [wheel, setWheel] = useState(false);
  const open = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({ value: atTime(value), mode: "time", onChange: (e, d) => e.type === "set" && d && onChange(timeOf(d)) });
    } else setWheel(!wheel);
  };
  return (
    <View style={{ marginTop: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${clockTime(value)}`}
          onPress={open}
          style={{ ...formBox, flex: 1, minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
        >
          <T>{clockTime(value)}</T>
          <Clock size={20} color={v2.body} />
        </Pressable>
        {onRemove ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${label.toLowerCase()}`} onPress={onRemove} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <X size={20} color={v2.body} />
          </Pressable>
        ) : null}
      </View>
      {wheel ? (
        <View style={{ marginTop: 4 }}>
          <DateTimePicker value={atTime(value)} mode="time" display="spinner" themeVariant="light" onChange={(_, d) => d && onChange(timeOf(d))} />
          <View style={{ alignItems: "flex-end" }}>
            <TextLink label="Done" onPress={() => setWheel(false)} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Send a change, then refresh the log everywhere it shows. */
function useLogChange(onDone: (message: string) => void) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (c: { path: string; body?: unknown; put?: boolean; message: string }) => (c.put ? api.put(c.path, c.body) : api.post(c.path, c.body)),
    onSuccess: (_, c) => onDone(c.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["v2", "plan"] }),
  });
}

/**
 * The log card's "Medicine" form, as on the portal: something given once, or a medicine that repeats.
 * With `medicine` it changes that one's schedule instead, and can stop it.
 */
export function MedicineForm({ log, petName, medicine, onSaved, onCancel }: { log: V2PetLog; petName: string; medicine?: Medicine; onSaved: (message: string) => void; onCancel?: () => void }) {
  const today = isoDate(new Date());
  const latest = today < log.today ? today : log.today;
  const was = medicine?.schedule;
  const [repeats, setRepeats] = useState(Boolean(medicine));
  const [name, setName] = useState(medicine?.name ?? "");
  const [dose, setDose] = useState(medicine?.dose ?? "");
  const [day, setDay] = useState(latest);
  const [note, setNote] = useState("");
  const [every, setEvery] = useState(String(was?.every ?? 1));
  const [unit, setUnit] = useState<MedicineUnit>(was?.unit ?? "day");
  const [times, setTimes] = useState(was?.times ?? ["08:00"]);
  const [startsOn, setStartsOn] = useState(was?.startsOn ?? today);
  const [endsOn, setEndsOn] = useState(was?.endsOn ?? "");
  const change = useLogChange(onSaved);
  const { status: push } = usePushStatus();

  const schedule = { every: Number(every), unit, times, startsOn, endsOn: endsOn || null, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  const problem = repeats ? scheduleProblem(schedule) : null;
  const off = change.isPending || !name.trim() || Boolean(problem);

  const save = () => {
    if (!repeats) return change.mutate({ path: `v2/plan/${log.petId}/logs`, body: { kind: "medicine", medicineName: name, dose, day, note }, message: `Saved to ${petName}'s log.` });
    const body = { name, dose, ...schedule };
    if (medicine) change.mutate({ path: `v2/medicines/${medicine.id}`, body, put: true, message: `${name.trim()} is updated.` });
    else change.mutate({ path: `v2/plan/${log.petId}/medicines`, body, message: `${name.trim()} is on a schedule.` });
  };
  const stop = () =>
    medicine &&
    Alert.alert(`Stop ${medicine.name}?`, "There won't be any more reminders. Doses already on the log stay.", [
      { text: "Cancel", style: "cancel" },
      { text: "Stop", style: "destructive", onPress: () => change.mutate({ path: `v2/medicines/${medicine.id}/stop`, message: `${medicine.name} is stopped.` }) },
    ]);

  return (
    <View>
      <FormLabel>Name of the medicine</FormLabel>
      <TextInput
        value={name}
        onChangeText={setName}
        maxLength={MEDICINE_NAME_MAX}
        placeholder="As it's written on the label"
        placeholderTextColor={PLACEHOLDER}
        accessibilityLabel="Name of the medicine"
        style={{ ...formInput, minHeight: 52 }}
      />
      <FormLabel>Dose (optional)</FormLabel>
      <TextInput
        value={dose}
        onChangeText={setDose}
        maxLength={MEDICINE_DOSE_MAX}
        placeholder="As your vet or the label says"
        placeholderTextColor={PLACEHOLDER}
        accessibilityLabel="Dose (optional)"
        style={{ ...formInput, minHeight: 52 }}
      />
      {medicine ? null : (
        <View style={{ ...row, marginTop: 16 }}>
          <Chip label="Given once" on={!repeats} onPress={() => setRepeats(false)} />
          <Chip label="Repeats" on={repeats} onPress={() => setRepeats(true)} />
        </View>
      )}
      {repeats ? (
        <>
          <FormLabel>Every</FormLabel>
          <View style={row}>
            <TextInput
              value={every}
              onChangeText={(t) => setEvery(t.replace(/\D/g, ""))}
              keyboardType="number-pad"
              maxLength={String(MEDICINE_EVERY_MAX).length}
              accessibilityLabel="How many"
              style={{ ...formInput, marginTop: 0, width: 64, minHeight: 52, textAlign: "center" }}
            />
            {MEDICINE_UNITS.map((u) => (
              <Chip key={u} label={every === "1" ? u : `${u}s`} on={unit === u} onPress={() => setUnit(u)} />
            ))}
          </View>
          <FormLabel>{times.length > 1 ? "Times" : "Time"}</FormLabel>
          {times.map((t, i) => (
            <TimeField
              key={i}
              label={`Time ${i + 1}`}
              value={t}
              onChange={(v) => setTimes(times.map((x, j) => (j === i ? v : x)))}
              onRemove={times.length > 1 ? () => setTimes(times.filter((_, j) => j !== i)) : undefined}
            />
          ))}
          {times.length < MEDICINE_TIMES_MAX ? (
            <View style={row}>
              <Chip label="Add a time" on={false} onPress={() => setTimes([...times, ["20:00", "08:00", "14:00", "11:00"].find((t) => !times.includes(t))!])} />
            </View>
          ) : null}
          <DateField label="First day" value={startsOn} start={today} min={SHOT_EARLIEST_DAY} onChange={setStartsOn} />
          <DateField label="Last day (optional)" value={endsOn} start={addDays(startsOn, 7)} min={startsOn} onChange={setEndsOn} onClear={() => setEndsOn("")} />
          <T size={13.5} color={problem ? FORM_ERROR : v2.body} accessibilityLiveRegion="polite" style={{ marginTop: 6, lineHeight: 20 }}>
            {problem ?? medicineReminderHint({ every: schedule.every, unit })}
          </T>
          {push && push !== "on" ? (
            <Pressable accessibilityRole="link" onPress={() => go("/notifications")} style={{ minHeight: 44, justifyContent: "center" }}>
              <T weight="semibold" size={14} color={v2.teal} style={{ lineHeight: 20 }}>
                Notifications are off for this phone. Turn them on
              </T>
            </Pressable>
          ) : null}
        </>
      ) : (
        <>
          <DateField label="Date given" value={day} start={latest} min={SHOT_EARLIEST_DAY} max={latest} onChange={setDay} />
          <FormLabel>Add a note (optional)</FormLabel>
          <TextInput
            value={note}
            onChangeText={setNote}
            maxLength={PET_LOG_NOTE_MAX}
            multiline
            placeholder="What it was for, or how it went"
            placeholderTextColor={PLACEHOLDER}
            accessibilityLabel="Add a note (optional)"
            style={{ ...formInput, minHeight: 72, paddingTop: 12, paddingBottom: 12, lineHeight: 22, textAlignVertical: "top" }}
          />
        </>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: off, busy: change.isPending }}
        disabled={off}
        onPress={save}
        style={{ marginTop: 16, minHeight: 52, borderRadius: 999, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center", opacity: off ? 0.4 : 1 }}
      >
        <T weight="semibold" size={16} color="#FFFFFF">
          {change.isPending ? "Saving" : medicine ? "Save changes" : repeats ? "Save schedule" : `Save to ${petName}'s log`}
        </T>
      </Pressable>
      {medicine ? (
        <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
          <TextLink label="Stop this medicine" color={FORM_ERROR} onPress={stop} />
          {onCancel ? <TextLink label="Cancel" onPress={onCancel} /> : null}
        </View>
      ) : null}
      {change.isError ? (
        <T size={14} color={FORM_ERROR} accessibilityRole="alert" style={{ marginTop: 12 }}>
          {errorMessage(change.error)}
        </T>
      ) : null}
    </View>
  );
}

/** "Mark as given" for one dose, which puts it on the log. */
function GivenButton({ medicine: m, change }: { medicine: Medicine; change: ReturnType<typeof useLogChange> }) {
  if (!m.mark) return null;
  const mark = m.mark;
  const on = Boolean(m.due);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Mark ${m.name} as given`}
      accessibilityState={{ disabled: change.isPending, busy: change.isPending }}
      disabled={change.isPending}
      onPress={() => change.mutate({ path: `v2/medicines/${m.id}/given`, body: mark, message: `${m.name} is marked as given.` })}
      style={{ minHeight: 44, borderRadius: 999, paddingHorizontal: 16, justifyContent: "center", backgroundColor: on ? v2.teal : "#FFFFFF", borderWidth: 1, borderColor: on ? v2.teal : "rgba(25,36,43,0.15)", opacity: change.isPending ? 0.4 : 1 }}
    >
      <T weight="semibold" size={14.5} color={on ? "#FFFFFF" : v2.ink}>
        Mark as given
      </T>
    </Pressable>
  );
}

function ChangeError({ change }: { change: ReturnType<typeof useLogChange> }) {
  return change.isError ? (
    <T size={14} color={FORM_ERROR} accessibilityRole="alert" style={{ paddingVertical: 12 }}>
      {errorMessage(change.error)}
    </T>
  ) : null;
}

const itemRow = { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 12, rowGap: 8 } as const;

/** Doses whose time has come. */
export function DueMedicines({ log, onGiven }: { log: V2PetLog; onGiven: (message: string) => void }) {
  const change = useLogChange(onGiven);
  const due = log.medicines.filter((m) => m.due);
  if (!due.length && !change.isError) return null;
  return (
    <View style={{ marginTop: 16, borderRadius: 20, backgroundColor: v2.lilacSoft, paddingHorizontal: 16, paddingVertical: 4 }}>
      {due.map((m, i) => (
        <View key={m.id} style={{ ...itemRow, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: v2.line }}>
          <View style={{ flexShrink: 1 }}>
            <T weight="semibold" size={15}>
              {m.name}
            </T>
            <T size={14} color={v2.body} style={{ marginTop: 2, lineHeight: 21 }}>{`${m.dose ? `${m.dose}, due` : "Due"} ${m.due}`}</T>
          </View>
          <GivenButton medicine={m} change={change} />
        </View>
      ))}
      <ChangeError change={change} />
    </View>
  );
}

/** The pet's medicines on a schedule, on the full log: what's next, and a way to change or stop each. */
export function MedicineSchedules({ log, petName }: { log: V2PetLog; petName: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const done = (message: string) => {
    setOpen(null);
    setSaved(message);
  };
  const change = useLogChange(done);
  if (!log.medicines.length && !saved) return null;
  return (
    <View style={{ borderRadius: 28, padding: 20, backgroundColor: "#FFFFFF", marginTop: 16, ...softShadow }}>
      <T weight="bold" size={19} accessibilityRole="header">
        Medicine schedules
      </T>
      {log.medicines.map((m, i) => (
        <View key={m.id} style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: v2.line }}>
          <View style={itemRow}>
            <View style={{ flexShrink: 1 }}>
              <T size={15}>
                <T weight="semibold" size={15}>
                  {m.name}
                </T>
                {m.dose ? <T size={15} color={v2.body}>{` · ${m.dose}`}</T> : null}
              </T>
              <T size={14} color={v2.body} style={{ marginTop: 2, lineHeight: 21 }}>
                {m.line}
              </T>
              {m.next ? <T weight="semibold" size={14} color={v2.teal} style={{ lineHeight: 21 }}>{`Next ${m.next}`}</T> : null}
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {m.due ? null : <GivenButton medicine={m} change={change} />}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Change ${m.name}`}
                accessibilityState={{ expanded: open === m.id }}
                onPress={() => {
                  setSaved(null);
                  setOpen(open === m.id ? null : m.id);
                }}
                style={{ minHeight: 44, borderRadius: 999, paddingHorizontal: 16, justifyContent: "center", borderWidth: 1, borderColor: "rgba(25,36,43,0.15)" }}
              >
                <T weight="semibold" size={14.5}>
                  Change
                </T>
              </Pressable>
            </View>
          </View>
          {open === m.id ? <MedicineForm log={log} petName={petName} medicine={m} onSaved={done} onCancel={() => setOpen(null)} /> : null}
        </View>
      ))}
      <ChangeError change={change} />
      {saved && !change.isError ? (
        <T weight="semibold" size={14} color="#155C36" accessibilityRole="alert" style={{ marginTop: 8 }}>
          {saved}
        </T>
      ) : null}
    </View>
  );
}
