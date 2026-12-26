import { useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Camera, FileText, Trash2, X } from "lucide-react-native";
import { BRUSH_LABEL, PET_LOG_NOTE_MAX, PET_SYMPTOMS, nextShotLine, petPhotoSchema, relativeDay } from "@petwealth/domain";
import { OpenDocument } from "@/components/document-field";
import { AuthedImage, T } from "@/components/ui";
import { errorMessage, keys, useApi, type V2PetLog } from "@/lib/api";
import { choosePhotoSource, pickPhoto, resizePhoto, type PhotoSource } from "@/lib/photo";
import { fonts } from "@/lib/theme";
import { DueMedicines, MedicineForm } from "./medicine-form";
import { ShotForm } from "./shot-form";
import { Chip, go, softShadow, v2 } from "./ui";

/** The pet's full log, behind "See all" on the log card. */
export const logHref = (petId: string) => `/plan/log?pet=${petId}`;

/**
 * "Log for Kaia", the same card on Plan and Home (as on the portal): "Brushed teeth" and the
 * symptoms open a note, a photo and a save button, and "Shot" and "Medicine" their own forms.
 * Brushing goes on the log once a day. A medicine that's due shows here too, to mark as given. Plan lists the newest few entries (`full`)
 * and Home the latest one; both link to the full log, so a long log never pushes the rest of the
 * screen down. Every change refreshes both screens.
 * The full log uses it too, with `onAdded`, just to add entries.
 */
export function LogCard({ log, petName, full = false, onAdded }: { log: V2PetLog; petName: string; full?: boolean; onAdded?: () => void }) {
  // On the full log screen the entries have their own card below, so this one only adds to them.
  const addOnly = Boolean(onAdded);
  const api = useApi();
  const qc = useQueryClient();
  const { petId, today } = log;
  // Entries just deleted, hidden until the server's answer comes back.
  const [removed, setRemoved] = useState<string[]>([]);
  // What the note and photo below are for: "brush" or a symptom.
  const [picked, setPicked] = useState<string | null>(null);
  const [form, setForm] = useState<"shot" | "medicine" | null>(null);
  const [more, setMore] = useState(full);
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (m: { path: string; body?: unknown; del?: boolean }) => (m.del ? api.del(m.path) : api.post(m.path, m.body)),
    onError: (e) => setError(errorMessage(e)),
    onSettled: async () => {
      // Removing a shot takes its paperwork off the pet's records too.
      await Promise.all([qc.invalidateQueries({ queryKey: ["v2", "plan"] }), qc.invalidateQueries({ queryKey: keys.petRecords(petId) })]);
      setRemoved([]);
    },
  });

  const brushed = log.brush.brushedToday;
  const entries = log.entries.filter((e) => !removed.includes(e.id));
  const latest = entries[0];
  // Deleting here takes the entry off the total straight away too.
  const total = log.count - (log.entries.length - entries.length);
  const symptoms = more ? PET_SYMPTOMS : PET_SYMPTOMS.slice(0, 3);

  const added = (message = `Saved to ${petName}'s log.`) => {
    setSaved(message);
    onAdded?.();
  };
  const pick = (id: string) => {
    setError(null);
    setSaved(null);
    setForm(null);
    setPicked(picked === id ? null : id);
  };
  const brush = () => {
    if (!brushed) return pick("brush");
    setError(null);
    setForm(null);
    setPicked(null);
    setSaved(`Today's brushing is already in ${petName}'s log.`);
  };
  const submit = async () => {
    if (!picked) return;
    setError(null);
    setSaved(null);
    try {
      await save.mutateAsync({ path: `v2/plan/${petId}/logs`, body: { ...(picked === "brush" ? { kind: "brush" } : { kind: "symptom", symptom: picked }), note, ...(photo ? { photo } : {}) } });
      setPicked(null);
      setNote("");
      setPhoto(null);
      added();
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
        <T weight="bold" size={19} accessibilityRole="header" style={{ flexShrink: 1 }}>{addOnly ? "Add to the log" : `Log for ${petName}`}</T>
        {!full && !addOnly && (log.count || log.medicines.length) ? (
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

      <DueMedicines log={log} onGiven={added} />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }} accessibilityLiveRegion="polite">
        <Chip label={brushed ? `Brushed today · Day ${log.brush.current}` : BRUSH_LABEL} on={brushed || picked === "brush"} onPress={brush} />
        {(["shot", "medicine"] as const).map((f) => (
          <Chip
            key={f}
            label={f === "shot" ? "Shot" : "Medicine"}
            on={form === f}
            onPress={() => {
              setSaved(null);
              setPicked(null);
              setForm(form === f ? null : f);
            }}
          />
        ))}
        {symptoms.map((s) => (
          <Chip
            key={s.id}
            label={s.label}
            on={picked === s.id}
            onPress={() => pick(s.id)}
          />
        ))}
        {more ? null : <Chip label="More" on={false} onPress={() => setMore(true)} />}
      </View>

      {form === "shot" ? (
        <ShotForm
          log={log}
          petName={petName}
          onSaved={() => {
            setForm(null);
            added();
          }}
        />
      ) : null}
      {form === "medicine" ? (
        <MedicineForm
          log={log}
          petName={petName}
          onSaved={(message) => {
            setForm(null);
            added(message);
          }}
        />
      ) : null}
      {picked ? (
        <>
          <T weight="semibold" size={14} color={v2.body} style={{ marginTop: 16 }}>
            Add a note (optional)
          </T>
          <TextInput
            value={note}
            onChangeText={setNote}
            maxLength={PET_LOG_NOTE_MAX}
            multiline
            placeholder={picked === "brush" ? "Tried the chicken toothpaste" : "Once, about an hour after dinner"}
            placeholderTextColor="rgba(74,85,101,0.6)"
            accessibilityLabel="Add a note (optional)"
            style={{ marginTop: 6, minHeight: 72, borderRadius: 20, borderWidth: 1, borderColor: "rgba(25,36,43,0.15)", paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, fontSize: 16, lineHeight: 22, color: v2.ink, fontFamily: fonts.regular, textAlignVertical: "top" }}
          />
          <PhotoField photo={photo} onChange={setPhoto} />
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
        <T weight="semibold" size={14} color="#155C36" accessibilityRole="alert" style={{ marginTop: 12 }}>
          {saved}
        </T>
      ) : null}

      {!addOnly && log.medicines.length ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => go(logHref(petId))}
          style={{ marginTop: 16, minHeight: 44, paddingTop: 12, borderTopWidth: 1, borderTopColor: v2.line, flexDirection: "row", alignItems: "center", gap: 8 }}
        >
          <T weight="semibold" size={14.5} color={v2.teal}>{`${log.medicines.length === 1 ? "1 medicine" : `${log.medicines.length} medicines`} on a schedule`}</T>
          <ArrowRight size={16} color={v2.teal} />
        </Pressable>
      ) : null}
      {full && entries.length ? (
        <View style={{ marginTop: 16, borderTopWidth: 1, borderTopColor: v2.line }}>
          {entries.map((l, n) => (
            <EntryRow key={l.id} entry={l} when={relativeDay(l.day, today)} today={today} first={!n} onRemove={() => remove(l.id)} />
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
      {!full && !addOnly && latest ? (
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

/** Big enough for a vet to make out the detail, small enough to upload in a moment. */
const PHOTO_SIDE = 1200;

/** Take or choose one photo for the entry. It's held here and saved with the entry. */
function PhotoField({ photo, onChange }: { photo: string | null; onChange: (dataUrl: string | null) => void }) {
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);

  const choose = async (source: PhotoSource) => {
    setFailed(false);
    try {
      const asset = await pickPhoto(source, { why: "add a photo to the log" });
      if (!asset) return;
      setWorking(true);
      let dataUrl = await resizePhoto(asset, PHOTO_SIDE, 0.75);
      // A very detailed picture can still be over the limit: go smaller rather than fail.
      if (!petPhotoSchema.safeParse(dataUrl).success) dataUrl = await resizePhoto(asset, PHOTO_SIDE / 2, 0.7);
      onChange(dataUrl);
    } catch {
      setFailed(true);
    } finally {
      setWorking(false);
    }
  };

  return (
    <>
      {photo ? (
        <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, borderWidth: 1, borderColor: "rgba(25,36,43,0.15)", padding: 8 }}>
          <Image source={{ uri: photo }} style={{ width: 56, height: 56, borderRadius: 14 }} contentFit="cover" accessibilityLabel="Your photo" />
          <T weight="semibold" size={14.5} style={{ flex: 1 }}>
            Photo added
          </T>
          <Pressable accessibilityRole="button" accessibilityLabel="Remove photo" onPress={() => onChange(null)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <X size={20} color={v2.body} />
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: working }}
          disabled={working}
          onPress={() => choosePhotoSource(choose)}
          style={{ marginTop: 12, minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 20, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(25,36,43,0.3)" }}
        >
          {working ? <ActivityIndicator size="small" color={v2.ink} /> : <Camera size={20} color={v2.ink} />}
          <T weight="semibold" size={14.5}>
            {working ? "Adding photo" : "Add a photo (optional)"}
          </T>
        </Pressable>
      )}
      {failed ? (
        <T size={14} color="#B4440F" accessibilityRole="alert" style={{ marginTop: 8 }}>
          We could not add that photo. Try another one.
        </T>
      ) : null}
    </>
  );
}

/** An entry's photo: a small square that opens full screen. */
function EntryPhoto({ path, label }: { path: string; label: string }) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  return (
    <>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Open the photo for ${label}`} onPress={() => setOpen(true)} style={{ marginTop: 8, width: 72, height: 72, borderRadius: 14, overflow: "hidden" }}>
        <AuthedImage path={path} style={StyleSheet.absoluteFill} />
      </Pressable>
      <Modal visible={open} animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: "#19242B" }}>
          <AuthedImage path={path} contentFit="contain" accessibilityLabel={`Photo for ${label}`} style={StyleSheet.absoluteFill} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close photo"
            onPress={() => setOpen(false)}
            style={{ position: "absolute", top: insets.top + 8, right: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(25,36,43,0.7)", alignItems: "center", justifyContent: "center" }}
          >
            <X size={22} color="#FFFFFF" />
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

/** One shot, medicine, symptom or note, with its photo or paperwork and remove button. `when` is left out under a day heading. */
export function EntryRow({ entry: l, when, today, first, onRemove }: { entry: V2PetLog["entries"][number]; when?: string; today: string; first?: boolean; onRemove: () => void }) {
  const next = l.shot ? nextShotLine(l.shot.nextDueOn, today, l.shot.replaced) : null;
  // A shot takes its reminder and paperwork with it, so it's worth a second tap.
  const confirmRemove = () =>
    Alert.alert(`Remove ${l.label}?`, `${l.document ? "Its paperwork is deleted too. " : ""}This cannot be undone.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: onRemove },
    ]);
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingTop: 12, paddingBottom: 4, borderTopWidth: first ? 0 : 1, borderTopColor: v2.line }}>
      <View style={{ flex: 1 }}>
        <T size={15}>
          <T weight="semibold" size={15}>
            {l.label}
          </T>
          {when ? <T size={15} color={v2.body}>{` · ${when}`}</T> : null}
        </T>
        {next ? (
          <T weight="semibold" size={14} color={v2.teal} style={{ marginTop: 2, lineHeight: 21 }}>
            {next}
          </T>
        ) : null}
        {l.medicine?.dose ? (
          <T size={14} color={v2.body} style={{ marginTop: 2, lineHeight: 21 }}>
            {l.medicine.dose}
          </T>
        ) : null}
        {l.note ? (
          <T size={14} color={v2.body} style={{ marginTop: 2, lineHeight: 21 }}>
            {l.note}
          </T>
        ) : null}
        {l.photoUrl ? <EntryPhoto path={l.photoUrl} label={l.label} /> : null}
        {l.document ? (
          <OpenDocument doc={l.document} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
            <FileText size={16} color={v2.teal} />
            <T weight="semibold" size={14} color={v2.teal}>
              Open paperwork
            </T>
          </OpenDocument>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${l.label}${when ? `, ${when}` : ""}`}
        onPress={l.shot ? confirmRemove : onRemove}
        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", marginTop: -10 }}
      >
        <Trash2 size={18} color={v2.body} />
      </Pressable>
    </View>
  );
}
