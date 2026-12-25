import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react-native";
import { LoadError, Loading, Screen } from "@/components/ui";
import { PageHeader } from "@/components/forms/page-header";
import { useDeletePet } from "@/components/pets/delete-pet";
import { isCustomPhotoUrl, PetForm, type PetBody } from "@/components/pets/pet-form";
import { PetRecords } from "@/components/pets/pet-records";
import { errorMessage, keys, useApi, type Pet } from "@/lib/api";
import { colors } from "@/lib/theme";

export default function EditPetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const qc = useQueryClient();
  const pet = useQuery({ queryKey: keys.pet(id), queryFn: () => api.get<Pet>(`pets/${id}`) });
  const { confirmDelete, pendingId } = useDeletePet(() => (router.canGoBack() ? router.back() : router.replace("/pets")));

  const refreshLists = () => Promise.all([qc.invalidateQueries({ queryKey: keys.pets }), qc.invalidateQueries({ queryKey: keys.home })]);

  async function submit(body: PetBody) {
    const updated = await api.put<Pet>(`pets/${id}`, body);
    qc.setQueryData(keys.pet(id), updated);
    await refreshLists();
    return "Saved.";
  }

  if (pet.isPending) return <Loading />;
  if (pet.isError) return <LoadError message={errorMessage(pet.error)} onRetry={() => pet.refetch()} />;
  const p = pet.data;
  const hasKits = p.kitCount > 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen
        header={
          <PageHeader
            title="Edit Pet"
            back="/pets"
            right={
              !hasKits ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${p.name}`} disabled={pendingId === p.id} onPress={() => confirmDelete(p)} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
                  {pendingId === p.id ? <ActivityIndicator size="small" color={colors.danger} /> : <Trash2 size={20} color={colors.danger} />}
                </Pressable>
              ) : null
            }
          />
        }
        contentStyle={{ paddingTop: 24 }}
      >
        <PetForm
          lockedSpecies={hasKits ? p.species : null}
          lockedReason="Species cannot be changed after a kit has been assigned to this pet."
          initial={p}
          photo={{ petId: p.id, photoUrl: p.photoUrl, custom: isCustomPhotoUrl(p.photoUrl) }}
          submit={submit}
          submitLabel="Save changes"
          pendingLabel="Saving…"
          onPhotoSaved={() => {
            qc.invalidateQueries({ queryKey: keys.pet(id) });
            refreshLists();
          }}
        />
        <PetRecords petId={p.id} petName={p.name} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
