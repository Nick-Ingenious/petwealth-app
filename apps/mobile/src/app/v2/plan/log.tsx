import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { relativeDay } from "@petwealth/domain";
import { LoadError, T } from "@/components/ui";
import { errorMessage, useApi, type V2PetLogHistory } from "@/lib/api";
import { usePullRefresh } from "@/lib/pull-refresh";
import { EntryRow } from "@/components/v2/log-card";
import { Back, Display, Eyebrow, Page, PageLoading, softShadow, v2 } from "@/components/v2/ui";

/**
 * The pet's whole log, behind "See all" on the log card, under a heading per day, so the card on
 * Plan and Home stays short. Mirrors the portal's /v2/plan/log (GET v2/plan/:petId/history).
 */
export default function V2PlanLogScreen() {
  const api = useApi();
  const qc = useQueryClient();
  const { pet = "" } = useLocalSearchParams<{ pet?: string }>();
  const key = ["v2", "plan", "history", pet] as const;
  const log = useQuery({ queryKey: key, queryFn: () => api.get<V2PetLogHistory>(`v2/plan/${encodeURIComponent(pet)}/history`) });
  const pull = usePullRefresh(() => log.refetch());
  const [error, setError] = useState<string | null>(null);

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`v2/plan/logs/${id}`),
    onMutate: (id) => {
      setError(null);
      qc.setQueryData<V2PetLogHistory>(key, (l) => (l ? { ...l, entries: l.entries.filter((e) => e.id !== id), count: l.count - 1 } : l));
    },
    onError: (e) => setError(errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: ["v2", "plan"] }),
  });

  if (log.isPending) return <PageLoading />;
  if (log.isError) return <LoadError message={errorMessage(log.error)} onRetry={() => log.refetch()} />;

  const data = log.data;
  const days: { day: string; items: V2PetLogHistory["entries"] }[] = [];
  for (const e of data.entries) {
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

      <View style={{ borderRadius: 28, padding: 20, backgroundColor: "#FFFFFF", marginTop: 24, ...softShadow }}>
        {error ? (
          <T size={14} color="#B4440F" accessibilityRole="alert" style={{ marginBottom: 12 }}>
            {error}
          </T>
        ) : null}
        {days.length ? (
          days.map((d, n) => (
            <View key={d.day} style={{ marginTop: n ? 20 : 0 }}>
              <Eyebrow>{relativeDay(d.day, data.today)}</Eyebrow>
              <View style={{ marginTop: 4, borderTopWidth: 1, borderTopColor: v2.line }}>
                {d.items.map((l, i) => (
                  <EntryRow key={l.id} entry={l} first={!i} onRemove={() => remove.mutate(l.id)} />
                ))}
              </View>
            </View>
          ))
        ) : (
          <T size={15} color={v2.body}>
            Nothing logged yet. Symptoms and notes you log show up here.
          </T>
        )}
      </View>
    </Page>
  );
}
