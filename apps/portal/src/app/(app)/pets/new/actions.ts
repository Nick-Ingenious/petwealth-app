"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { createPet, ensurePetBreedAvatar, previewBreedAvatar, setMyPetPhoto } from "@petwealth/api";
import { runAction, type ActionResult } from "@/lib/action";

/** Only allow returning to our own register/home pages after adding a pet. */
function safeReturn(raw: FormDataEntryValue | null, petId: string): string {
  const v = typeof raw === "string" ? raw : "";
  // A kit page ("Wrong pet?") gets the new pet too, picked but not saved.
  const kitPage = /^\/(v2\/)?kits\/[A-Za-z0-9-]+(\?|$)/.test(v);
  if (!v.startsWith("/register") && !kitPage && v !== "/" && v !== "/pets") return "/";
  const url = new URL(v, "http://x");
  if (url.pathname === "/register" || kitPage) url.searchParams.append("pet", petId);
  return url.pathname + url.search;
}

export async function addPetAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const photo = form.get("photo");
  const result = await runAction(async (ctx) => {
    const pet = await createPet(ctx, {
      name: form.get("name"),
      species: form.get("species"),
      dateOfBirth: form.get("dateOfBirth"),
      weightLbs: form.get("weightLbs"),
      breed: form.get("breed"),
      sex: form.get("sex"),
      spayedNeutered: form.get("spayedNeutered"),
    });
    if (typeof photo !== "string" || !photo) return { ...pet, hasPhoto: false };
    // The pet is saved either way; a photo that won't upload can be added from the pet's page.
    try {
      await setMyPetPhoto(ctx, pet.id, photo);
      return { ...pet, hasPhoto: true };
    } catch (e) {
      console.warn(`[pets] photo for new pet ${pet.id} not saved: ${e instanceof Error ? e.message : String(e)}`);
      return { ...pet, hasPhoto: false };
    }
  });
  if (!result.ok) return result;
  // Usually the form already drew the breed picture; if not, draw it after the response.
  if (!result.data.hasPhoto && !result.data.photoUrl) after(() => ensurePetBreedAvatar(result.data.id));
  redirect(safeReturn(form.get("returnTo"), result.data.id) as never);
}

/** The breed picture for the pet form ("Adding breed image" while it's drawn the first time). */
export async function breedAvatarAction(species: string, breed: string): Promise<ActionResult<{ url: string | null; failed: boolean }>> {
  return runAction((ctx) => previewBreedAvatar(ctx, { species, breed }));
}
