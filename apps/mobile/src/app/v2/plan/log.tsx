import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { logEntryType, logFilters, relativeDay } from "@petwealth/domain";
import { LoadError, T } from "@/components/ui";
import { errorMessage, keys, useApi, type V2PetLogHistory } from "@/lib/api";
import { usePullRefresh } from "@/lib/pull-refresh";
import { EntryRow, LogCard } from "@/components/v2/log-card";
import { MedicineSchedules } from "@/components/v2/medicine-form";
import { Back, Chip, Display, Eyebrow, Page, PageLoading, softShadow, v2 } from "@/components/v2/ui";

/**
 * The pet's whole log, behind "See all" on the log card, under a heading per day, so the card on
 * Plan and Home stays short, with a filter by type. Entries can be added here too. Mirrors the portal's /v2/plan/log (GET v2/plan/:petId/history).
 */
export default function V2PlanLogScreen() {
  const api = useApi();
  const qc = useQueryClient();
  const { pet = "" } = useLocalSearchParams<{ pet?: string }>();
  const key = ["v2", "plan", "history", pet] as const;
  const log = useQuery({ queryKey: key, queryFn: () => api.get<V2PetLogHistory>(`v2/plan/${encodeURIComponent(pet)}/history`) });
  const pull = usePullRefresh(() => log.refetch());
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string | null>(null);

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`v2/plan/logs/${id}`),
    onMutate: (id) => {
      setError(null);
      qc.setQueryData<V2PetLogHistory>(key, (l) => (l ? { ...l, entries: l.entries.filter((e) => e.id !== id), count: l.count - 1 } : l));
    },
    onError: (e) => setError(errorMessage(e)),
    // Removing a shot takes its paperwork off the pet's records too.
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: ["v2", "plan"] }), qc.invalidateQueries({ queryKey: keys.petRecords(pet) })]),
  });

  if (log.isPending) return <PageLoading />;
  if (log.isError) return <LoadError message={errorMessage(log.error)} onRetry={() => log.refetch()} />;

  const data = log.data;
  const filters = logFilters(data.entries);
  // Once the last entry of the chosen type is removed, everything shows again.
  const type = filters.some((f) => f.id === filter) ? filter : null;
  const days: { day: string; items: V2PetLogHistory["entries"] }[] = [];
  for (const e of type ? data.entries.filter((x) => logEntryType(x) === type) : data.entries) {
    const last = days.at(-1);
    if (last?.day === e.day) last.items.push(e);
    else days.push({ day: e.day, items: [e] });
  }

  return (
    <Page tab="plan" dark refreshing={pull.refreshing} onRefresh={pull.onRefresh}>
      <Back to={`/plan?pet=${data.petId}`} light label="Back to plan" />
      <Eyebrow light style={{ marginTop: 24 }}>
        {data.count === 1 ? "1 entry" : `${data.count} entries`}
      </Eyebrow>
      <Display size={38} color="#FFFFFF" style={{ marginTop: 8 }} accessibilityRole="header">
        {`${data.petName}'s log`}
      </Display>

      {/* Back to "All" after a save, so the new entry is never hidden by the filter. */}
      <View style={{ marginTop: 8 }}>
        <LogCard log={data} petName={data.petName} onAdded={() => setFilter(null)} />
      </View>
      <MedicineSchedules log={data} petName={data.petName} />
      <View style={{ borderRadius: 28, padding: 20, backgroundColor: "#FFFFFF", marginTop: 16, ...softShadow }}>
        {error ? (
          <T size={14} color="#B4440F" accessibilityRole="alert" style={{ marginBottom: 12 }}>
            {error}
          </T>
        ) : null}
        {filters.length > 1 ? (
          <View accessibilityLabel="Filter by type" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 20 }}>
            {[{ id: null, label: "All", count: data.entries.length }, ...filters].map((f) => (
              <Chip key={f.id ?? "all"} label={f.label} count={f.count} on={type === f.id} onPress={() => setFilter(f.id)} />
            ))}
          </View>
        ) : null}
        {days.length ? (
          days.map((d, n) => (
            <View key={d.day} style={{ marginTop: n ? 20 : 0 }}>
              <Eyebrow>{relativeDay(d.day, data.today)}</Eyebrow>
              <View style={{ marginTop: 4, borderTopWidth: 1, borderTopColor: v2.line }}>
                {d.items.map((l, i) => (
                  <EntryRow key={l.id} entry={l} today={data.today} first={!i} onRemove={() => remove.mutate(l.id)} />
                ))}
              </View>
            </View>
          ))
        ) : (
          <T size={15} color={v2.body}>
            Nothing logged yet. Brushing, shots, medicine, symptoms and notes you log show up here.
          </T>
        )}
      </View>
    </Page>
  );
}
