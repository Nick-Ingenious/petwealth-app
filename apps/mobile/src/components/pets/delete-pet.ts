import { useState } from "react";
import { Alert } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { errorMessage, keys, useApi } from "@/lib/api";

/**
 * Trash button behaviour on a pet. Pets with kits keep their profile, so the button only
 * explains why; otherwise it asks before deleting.
 */
export function useDeletePet(onDeleted?: () => void) {
  const api = useApi();
  const qc = useQueryClient();
  const [pendingId, setPendingId] = useState<string | null>(null);

  function confirmDelete(pet: { id: string; name: string; kitCount: number }) {
    if (pet.kitCount > 0) {
      Alert.alert(pet.name, `${pet.name} has test kits, so the profile is kept with their results.`);
      return;
    }
    Alert.alert(`Delete ${pet.name}?`, "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setPendingId(pet.id);
          try {
            await api.del(`pets/${pet.id}`);
            await Promise.all([qc.invalidateQueries({ queryKey: keys.pets }), qc.invalidateQueries({ queryKey: keys.home })]);
            onDeleted?.();
          } catch (e) {
            Alert.alert("Couldn't delete", errorMessage(e));
          } finally {
            setPendingId(null);
          }
        },
      },
    ]);
  }

  return { confirmDelete, pendingId };
}
