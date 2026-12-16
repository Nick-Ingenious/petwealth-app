import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Trash2 } from "lucide-react-native";
import { PET_LOG_NOTE_MAX, PET_SYMPTOMS, relativeDay } from "@petwealth/domain";
import { T } from "@/components/ui";
import { errorMessage, useApi, type V2PetLog } from "@/lib/api";
import { fonts } from "@/lib/theme";
import { go, softShadow, v2 } from "./ui";

/** The pet's full log, behind "See all" on the log card. */
export const logHref = (petId: string) => `/plan/log?pet=${petId}`;

/**
 * "Log for Kaia", the same card on Plan and Home (as on the portal): "Brushed teeth" logs today in
 * one tap; a symptom opens a note and a save button. Plan lists the newest few entries (`full`)
 * and Home the latest one; both link to the full log, so a long log never pushes the rest of the
 * screen down. Every change refreshes both screens.
 */
export function LogCard({ log, petName, full = false }: { log: V2PetLog; petName: string; full?: boolean }) {
  const api = useApi();
  const qc = useQueryClient();
  const { petId, today } = log;
  // What a tap changed, shown until the server's answer comes back.
  const [brushOverride, setBrushOverride] = useState<boolean | null>(null);
  const [removed, setRemoved] = useState<string[]>([]);
  const [symptom, setSymptom] = useState<string | null>(null);
  const [more, setMore] = useState(full);
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (m: { path: string; body?: unknown; del?: boolean }) => (m.del ? api.del(m.path) : api.post(m.path, m.body)),
    onError: (e) => setError(errorMessage(e)),
    onSettled: async () => {
      await qc.invalidateQueries({ queryKey: ["v2", "plan"] });
      setBrushOverride(null);
      setRemoved([]);
    },
  });

  const brushed = brushOverride ?? log.brush.brushedToday;
  const day = brushed === log.brush.brushedToday ? log.brush.current : brushed ? log.brush.current + 1 : Math.max(0, log.brush.current - 1);
  const entries = log.entries.filter((e) => !removed.includes(e.id));
  const latest = entries[0];
  // Deleting here takes the entry off the total straight away too.
  const total = log.count - (log.entries.length - entries.length);
  const symptoms = more ? PET_SYMPTOMS : PET_SYMPTOMS.slice(0, 3);

  const brush = () => {
    setError(null);
    setBrushOverride(!brushed);
    save.mutate({ path: `v2/plan/${petId}/brush`, body: { brushed: !brushed } });
  };
  const submit = async () => {
    if (!symptom) return;
    setError(null);
    setSaved(false);
    try {
      await save.mutateAsync({ path: `v2/plan/${petId}/logs`, body: { kind: "symptom", symptom, note } });
      setSymptom(null);
      setNote("");
      setSaved(true);
    } catch {
      // Shown by onError.
    }
  };
  const remove = (id: string) => {
    setError(null);
    setRemoved((r) => [...r, id]);
    save.mutate({ path: `v2/plan/logs/${id}`, del: true });
  };

  return (
    <View style={{ borderRadius: 28, padding: 20, backgroundColor: "#FFFFFF", marginTop: 16, ...softShadow }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <T weight="bold" size={19} accessibilityRole="header" style={{ flexShrink: 1 }}>{`Log for ${petName}`}</T>
        {!full && log.count ? (
          <Pressable accessibilityRole="link" hitSlop={10} onPress={() => go(logHref(petId))}>
            <T weight="semibold" size={14.5} color={v2.teal}>
              See all
            </T>
          </Pressable>
        ) : null}
      </View>
      <T size={14.5} color={v2.body} style={{ marginTop: 4, lineHeight: 21 }}>
        Noticed something? Log it so you and your vet can spot patterns.
      </T>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }} accessibilityLiveRegion="polite">
        <Chip label={brushed ? `Brushed today · Day ${day}` : "Brushed teeth"} on={brushed} onPress={brush} />
        {symptoms.map((s) => (
          <Chip
            key={s.id}
            label={s.label}
            on={symptom === s.id}
            onPress={() => {
              setSaved(false);
              setSymptom(symptom === s.id ? null : s.id);
            }}
          />
        ))}
        {more ? null : <Chip label="More" on={false} onPress={() => setMore(true)} />}
      </View>

      {symptom ? (
        <>
          <T weight="semibold" size={14} color={v2.body} style={{ marginTop: 16 }}>
            Add a note (optional)
          </T>
          <TextInput
            value={note}
            onChangeText={setNote}
            maxLength={PET_LOG_NOTE_MAX}
            multiline
            placeholder="Once, about an hour after dinner"
            placeholderTextColor="rgba(74,85,101,0.6)"
            accessibilityLabel="Add a note (optional)"
            style={{ marginTop: 6, minHeight: 72, borderRadius: 20, borderWidth: 1, borderColor: "rgba(25,36,43,0.15)", paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, fontSize: 16, lineHeight: 22, color: v2.ink, fontFamily: fonts.regular, textAlignVertical: "top" }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: save.isPending }}
            disabled={save.isPending}
            onPress={submit}
            style={{ marginTop: 16, minHeight: 52, borderRadius: 999, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center", opacity: save.isPending ? 0.4 : 1 }}
          >
            <T weight="semibold" size={16} color="#FFFFFF">{`Save to ${petName}'s log`}</T>
          </Pressable>
        </>
      ) : null}
      {error ? (
        <T size={14} color="#B4440F" accessibilityRole="alert" style={{ marginTop: 12 }}>
          {error}
        </T>
      ) : saved ? (
        <T weight="semibold" size={14} color="#155C36" accessibilityRole="alert" style={{ marginTop: 12 }}>{`Saved to ${petName}'s log.`}</T>
      ) : null}

      {full && entries.length ? (
        <View style={{ marginTop: 16, borderTopWidth: 1, borderTopColor: v2.line }}>
          {entries.map((l, n) => (
            <EntryRow key={l.id} entry={l} when={relativeDay(l.day, today)} first={!n} onRemove={() => remove(l.id)} />
          ))}
        </View>
      ) : null}
      {full && entries.length < total ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => go(logHref(petId))}
          style={{ marginTop: 4, minHeight: 44, paddingTop: 8, borderTopWidth: 1, borderTopColor: v2.line, flexDirection: "row", alignItems: "center", gap: 8 }}
        >
          <T weight="semibold" size={14.5} color={v2.teal}>{`See all ${total} entries`}</T>
          <ArrowRight size={16} color={v2.teal} />
        </Pressable>
      ) : null}
      {!full && latest ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => go(logHref(petId))}
          style={{ marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: v2.line, flexDirection: "row", alignItems: "center", gap: 12 }}
        >
          <T size={14.5} style={{ flex: 1 }}>
            <T size={14.5} color={v2.body}>
              {"Latest: "}
            </T>
            <T weight="semibold" size={14.5}>
              {latest.label}
            </T>
            <T size={14.5} color={v2.body}>{` · ${relativeDay(latest.day, today)}`}</T>
          </T>
          <T size={13.5} color={v2.body}>{`${total} logged`}</T>
          <ArrowRight size={16} color={v2.body} />
        </Pressable>
      ) : null}
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: on ? v2.teal : "rgba(25,36,43,0.15)", backgroundColor: on ? v2.teal : "#FFFFFF" }}
    >
      {on ? <Check size={14} strokeWidth={3} color="#FFFFFF" /> : null}
      <T weight="semibold" size={14.5} color={on ? "#FFFFFF" : v2.ink}>
        {label}
      </T>
    </Pressable>
  );
}

/** One symptom or note, with its remove button. `when` is left out under a day heading. */
export function EntryRow({ entry: l, when, first, onRemove }: { entry: V2PetLog["entries"][number]; when?: string; first?: boolean; onRemove: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingTop: 12, paddingBottom: 4, borderTopWidth: first ? 0 : 1, borderTopColor: v2.line }}>
      <View style={{ flex: 1 }}>
        <T size={15}>
          <T weight="semibold" size={15}>
            {l.label}
          </T>
          {when ? <T size={15} color={v2.body}>{` · ${when}`}</T> : null}
        </T>
        {l.note ? (
          <T size={14} color={v2.body} style={{ marginTop: 2, lineHeight: 21 }}>
            {l.note}
          </T>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${l.label}${when ? `, ${when}` : ""}`}
        onPress={onRemove}
        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", marginTop: -10 }}
      >
        <Trash2 size={18} color={v2.body} />
      </Pressable>
    </View>
  );
}
