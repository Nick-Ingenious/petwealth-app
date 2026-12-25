import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Image as ImageIcon, Plus, Trash2 } from "lucide-react-native";
import { PET_RECORDS_MAX, PET_RECORD_KINDS, PET_RECORD_KIND_LABEL, PET_RECORD_TITLE_MAX, type PetRecordKind } from "@petwealth/domain";
import { DocumentField, OpenDocument, type ChosenDocument } from "@/components/document-field";
import { Button, ErrorBanner, Field, T } from "@/components/ui";
import { Chip } from "@/components/v2/ui";
import { errorMessage, keys, useApi, type PetRecord } from "@/lib/api";
import { colors } from "@/lib/theme";

const added = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

/** The pet's paperwork, as on the portal: certifications, shot records and anything else worth keeping. */
export function PetRecords({ petId, petName }: { petId: string; petName: string }) {
  const api = useApi();
  const qc = useQueryClient();
  const records = useQuery({ queryKey: keys.petRecords(petId), queryFn: () => api.get<PetRecord[]>(`pets/${petId}/records`) });
  const [adding, setAdding] = useState(false);

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`pet-records/${id}`),
    // The log links to a shot's paperwork, so it refreshes too.
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: keys.petRecords(petId) }), qc.invalidateQueries({ queryKey: ["v2", "plan"] })]),
  });
  const confirmRemove = (r: PetRecord) =>
    Alert.alert(`Delete ${r.title}?`, `${r.onLog ? "The shot stays on the log. " : ""}This cannot be undone.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => remove.mutate(r.id) },
    ]);

  const list = records.data ?? [];
  return (
    <View style={{ marginTop: 40, paddingTop: 28, borderTopWidth: 1, borderTopColor: colors.zinc200 }}>
      <T weight="semibold" size={22} accessibilityRole="header">
        Records
      </T>
      <T color={colors.zinc500} style={{ marginTop: 4 }}>{`Keep ${petName}'s certifications, shot records and other paperwork in one place. Only you can open them.`}</T>

      {list.length ? (
        <View style={{ marginTop: 16, borderBottomWidth: 1, borderBottomColor: colors.zinc200 }}>
          {list.map((r) => {
            const Icon = r.mimeType === "application/pdf" ? FileText : ImageIcon;
            const kind = PET_RECORD_KIND_LABEL[r.kind];
            return (
              <View key={r.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: colors.zinc200 }}>
                <OpenDocument doc={r} style={{ flex: 1, minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
                  <Icon size={24} color={colors.zinc500} />
                  <View style={{ flex: 1 }}>
                    <T weight="semibold">{r.title}</T>
                    <T size={14} color={colors.zinc500}>{`${r.title === kind ? "" : `${kind} · `}Added ${added.format(new Date(r.createdAt))}`}</T>
                  </View>
                </OpenDocument>
                <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${r.title}`} disabled={remove.isPending} onPress={() => confirmRemove(r)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
                  <Trash2 size={20} color={colors.danger} />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}
      {records.isError || remove.isError ? (
        <View style={{ marginTop: 12 }}>
          <ErrorBanner message={errorMessage(remove.error ?? records.error)} />
        </View>
      ) : null}

      {adding ? (
        <AddRecord petId={petId} onDone={() => setAdding(false)} />
      ) : list.length < PET_RECORDS_MAX ? (
        <Button title="Add a record" variant="outline" icon={<Plus size={20} color={colors.ink} />} onPress={() => setAdding(true)} style={{ marginTop: 20 }} />
      ) : (
        <T size={14} color={colors.zinc500} style={{ marginTop: 16 }}>{`You can keep ${PET_RECORDS_MAX} records per pet. Delete one you no longer need to add another.`}</T>
      )}
    </View>
  );
}

function AddRecord({ petId, onDone }: { petId: string; onDone: () => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [kind, setKind] = useState<PetRecordKind>("certification");
  const [title, setTitle] = useState("");
  const [doc, setDoc] = useState<ChosenDocument | null>(null);
  const save = useMutation({
    mutationFn: () => api.post(`pets/${petId}/records`, { kind, title, document: doc?.dataUrl }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: keys.petRecords(petId) });
      onDone();
    },
  });

  return (
    <View style={{ marginTop: 20, gap: 16 }}>
      <View style={{ gap: 8 }}>
        <T weight="medium" size={15}>
          What is it?
        </T>
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {PET_RECORD_KINDS.map((k) => (
            <Chip key={k} label={PET_RECORD_KIND_LABEL[k]} on={kind === k} onPress={() => setKind(k)} />
          ))}
        </View>
      </View>
      <Field label="Name (optional)" value={title} onChangeText={setTitle} maxLength={PET_RECORD_TITLE_MAX} placeholder="Therapy dog certificate" />
      <DocumentField value={doc} onChange={setDoc} label="Choose a file" />
      {save.isError ? <ErrorBanner message={errorMessage(save.error)} /> : null}
      <Button title={save.isPending ? "Saving…" : "Save record"} variant="lilac" loading={save.isPending} disabled={!doc} onPress={() => save.mutate()} />
      <Button title="Cancel" variant="ghost" size="md" disabled={save.isPending} onPress={onDone} />
    </View>
  );
}
