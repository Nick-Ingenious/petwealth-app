import { ActivityIndicator, Pressable, View } from "react-native";
import { Link, router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react-native";
import { LoadError, Loading, PetAvatar, Screen, T } from "@/components/ui";
import { PageHeader } from "@/components/forms/page-header";
import { useDeletePet } from "@/components/pets/delete-pet";
import { errorMessage, keys, useApi, type PetListItem } from "@/lib/api";
import { usePullRefresh } from "@/lib/pull-refresh";
import { colors } from "@/lib/theme";

const SEX = { male: "Male", female: "Female", unknown: null } as const;

export default function ManagePetsScreen() {
  const api = useApi();
  const pets = useQuery({ queryKey: keys.pets, queryFn: () => api.get<PetListItem[]>("pets") });
  const { confirmDelete, pendingId } = useDeletePet();
  const pull = usePullRefresh(pets.refetch);

  if (pets.isPending) return <Loading />;
  if (pets.isError) return <LoadError message={errorMessage(pets.error)} onRetry={() => pets.refetch()} />;

  return (
    <Screen header={<PageHeader title="Manage Pets" />} onRefresh={pull.onRefresh} refreshing={pull.refreshing} contentStyle={{ paddingTop: 24 }}>
      {pets.data.length === 0 ? (
        <T size={18} color={colors.zinc500} style={{ textAlign: "center", paddingVertical: 24 }}>
          No pets yet. Add one to register a kit.
        </T>
      ) : null}
      <View style={{ gap: 12 }}>
        {pets.data.map((p) => (
          <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14, backgroundColor: "#F2ECFF", padding: 12 }}>
            <PetAvatar name={p.name} photoUrl={p.photoUrl} species={p.species} size={44} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T weight="semibold" numberOfLines={1}>
                {p.name || "Unnamed pet"}
              </T>
              <T size={14} color={colors.muted} numberOfLines={1}>
                {[p.breed, p.sex ? SEX[p.sex] : null, p.weightLbs != null ? `${p.weightLbs} lbs` : null].filter(Boolean).join(" · ")}
              </T>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edit ${p.name}`}
              onPress={() => router.push({ pathname: "/pets/[id]", params: { id: p.id } })}
              style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" }}
            >
              <Pencil size={16} color={colors.ink} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${p.name}`}
              disabled={pendingId === p.id}
              onPress={() => confirmDelete(p)}
              style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center", opacity: p.kitCount > 0 ? 0.5 : 1 }}
            >
              {pendingId === p.id ? <ActivityIndicator size="small" color={colors.danger} /> : <Trash2 size={20} color={colors.danger} />}
            </Pressable>
          </View>
        ))}
      </View>
      <Link href={{ pathname: "/pets/new", params: { returnTo: "/pets" } }} asChild>
        <Pressable
          accessibilityRole="button"
          style={{ marginTop: 20, height: 50, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: "#FFFFFF", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}
        >
          <Plus size={20} color={colors.ink} />
          <T weight="semibold">Add New Pet</T>
        </Pressable>
      </Link>
    </Screen>
  );
}
