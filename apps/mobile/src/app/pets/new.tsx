import { KeyboardAvoidingView, Platform } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { SPECIES, type Species } from "@petwealth/domain";
import { Screen } from "@/components/ui";
import { PageHeader } from "@/components/forms/page-header";
import { PetForm, type PetBody } from "@/components/pets/pet-form";
import { keys, useApi, type Pet } from "@/lib/api";

/** Back to Register a Kit with the new pet preselected; anywhere else (home, Manage Pets) just goes back. */
function returnPath(returnTo: string | undefined, petId: string): Href | null {
  const v = returnTo ?? "";
  if (!v.startsWith("/register")) return null;
  return `${v}${v.includes("?") ? "&" : "?"}pet=${encodeURIComponent(petId)}` as Href;
}

export default function AddPetScreen() {
  const api = useApi();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ species?: string; returnTo?: string }>();
  const species = params.species && (SPECIES as readonly string[]).includes(params.species) ? (params.species as Species) : null;

  async function submit(body: PetBody) {
    const pet = await api.post<Pet>("pets", body);
    await Promise.all([qc.invalidateQueries({ queryKey: keys.pets }), qc.invalidateQueries({ queryKey: keys.home }), qc.invalidateQueries({ queryKey: ["kits"] }), qc.invalidateQueries({ queryKey: ["v2", "kits"] })]);
    const to = returnPath(params.returnTo, pet.id);
    if (to) router.replace(to);
    else if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen header={<PageHeader title="Add Pet" />} contentStyle={{ paddingTop: 24 }}>
        <PetForm lockedSpecies={species} submit={submit} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
