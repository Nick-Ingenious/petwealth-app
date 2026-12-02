import { useRef, useState } from "react";
import { View } from "react-native";
import { BREEDS, type Species } from "@petwealth/domain";
import { Button, ErrorBanner, Field, Segmented, T } from "@/components/ui";
import { SavedNote } from "@/components/forms/fields";
import { formErrors } from "@/components/forms/errors";
import { useApi, type BreedAvatar } from "@/lib/api";
import { colors } from "@/lib/theme";
import { BirthdayField } from "./birthday-field";
import { BreedPicker } from "./breed-picker";
import { PetPhoto } from "./pet-photo";

export interface PetInitial {
  name: string;
  species: Species;
  breed: string | null;
  dateOfBirth: string | null;
  weightLbs: number | null;
  sex: "male" | "female" | "unknown" | null;
  spayedNeutered: boolean | null;
}

/** Existing pet's avatar: its id, current photo URL, and whether the customer chose that photo. */
export interface PetPhotoInitial {
  petId: string;
  photoUrl: string | null;
  custom: boolean;
}

/** What the API's pet schema takes (the portal's form fields). */
export interface PetBody {
  name: string;
  species: Species | "";
  dateOfBirth: string;
  weightLbs: string;
  breed: string;
  sex: string;
  spayedNeutered: string;
  photo?: string;
}

/** Custom photos live under /api/pets/; breed pictures under /api/breed-avatars/. */
export const isCustomPhotoUrl = (url: string | null | undefined) => Boolean(url?.startsWith("/api/pets/"));

/** Breeds from the picker get an AI picture; "Other" (free text) doesn't. */
const hasBreedPicture = (species: Species | "", breed: string) => Boolean(species && breed && breed !== "Other" && BREEDS[species].includes(breed));

/**
 * Add Pet, and Edit Pet when `initial` and `photo` are given. `submit` saves the fields
 * (and a new pet's photo); errors come back as the API's field errors.
 */
export function PetForm({
  lockedSpecies,
  lockedReason,
  initial,
  photo,
  submit,
  submitLabel = "Add Pet",
  pendingLabel = "Adding…",
  onPhotoSaved,
}: {
  lockedSpecies: Species | null;
  lockedReason?: string;
  initial?: PetInitial;
  photo?: PetPhotoInitial;
  submit: (body: PetBody) => Promise<string | void>;
  submitLabel?: string;
  pendingLabel?: string;
  onPhotoSaved?: () => void;
}) {
  const api = useApi();
  const [species, setSpecies] = useState<Species | "">(lockedSpecies ?? initial?.species ?? "");
  const [breed, setBreed] = useState(initial?.breed ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [dob, setDob] = useState<string | null>(initial?.dateOfBirth ?? null);
  // Editing a pet saved without a birthday starts ticked.
  const [dobUnknown, setDobUnknown] = useState(Boolean(initial) && !initial?.dateOfBirth);
  const [weight, setWeight] = useState(initial?.weightLbs != null ? String(initial.weightLbs) : "");
  const [sex, setSex] = useState<"male" | "female" | null>(initial?.sex === "male" || initial?.sex === "female" ? initial.sex : null);
  const [spayed, setSpayed] = useState<"yes" | "no" | null>(initial?.spayedNeutered == null ? null : initial.spayedNeutered ? "yes" : "no");
  const [customUrl, setCustomUrl] = useState(photo?.custom ? photo.photoUrl : null);
  const [breedUrl, setBreedUrl] = useState(photo && !photo.custom ? photo.photoUrl : null);
  const [breedPending, setBreedPending] = useState(false);
  const [breedFailed, setBreedFailed] = useState(false);
  /** Add Pet only: the photo the customer picked, saved with the pet. */
  const [newPhoto, setNewPhoto] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const latest = useRef(0);

  /** Draw (or fetch) the breed picture; only the most recent choice wins. */
  function pickBreed(nextSpecies: Species | "", nextBreed: string) {
    const ticket = ++latest.current;
    setBreedFailed(false);
    if (!hasBreedPicture(nextSpecies, nextBreed)) {
      setBreedUrl(null);
      setBreedPending(false);
      return;
    }
    setBreedUrl(null); // show the initial, not the previous breed, while this one loads
    setBreedPending(true);
    api
      .post<BreedAvatar>("breed-avatar", { species: nextSpecies, breed: nextBreed })
      .then((res) => {
        if (ticket !== latest.current) return;
        setBreedUrl(res.url);
        setBreedFailed(res.failed);
      })
      .catch(() => ticket === latest.current && setBreedFailed(true))
      .finally(() => ticket === latest.current && setBreedPending(false));
  }

  async function onSubmit() {
    setPending(true);
    setError(null);
    setSaved(null);
    try {
      const message = await submit({
        name,
        species,
        dateOfBirth: dobUnknown ? "unknown" : (dob ?? ""),
        weightLbs: weight,
        breed,
        sex: sex ?? "",
        spayedNeutered: spayed ?? "",
        ...(newPhoto ? { photo: newPhoto } : {}),
      });
      if (message) setSaved(message);
    } catch (e) {
      setError(e);
    } finally {
      setPending(false);
    }
  }

  const errs = formErrors(error);

  return (
    <View style={{ gap: 20 }}>
      <PetPhoto
        petId={photo?.petId}
        name={name}
        species={species}
        customUrl={customUrl}
        breedUrl={breedUrl}
        breedPending={breedPending}
        breedFailed={breedFailed}
        onCustomChange={setCustomUrl}
        onBreedUrl={setBreedUrl}
        onNewPhoto={photo ? undefined : setNewPhoto}
        onSaved={onPhotoSaved}
      />
      <Field label="Name" value={name} onChangeText={setName} autoComplete="off" autoCorrect={false} maxLength={80} error={errs.field("name")} />
      <BirthdayField value={dob} unknown={dobUnknown} onChange={setDob} onUnknownChange={setDobUnknown} error={errs.field("dateOfBirth")} />
      <Field label="Weight (lbs)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" error={errs.field("weightLbs")} />

      <View style={{ gap: 4, opacity: lockedSpecies ? 0.6 : 1 }} pointerEvents={lockedSpecies ? "none" : "auto"}>
        <Segmented
          label="Species*"
          value={species || null}
          error={errs.field("species")}
          options={[
            { value: "dog", label: "🐶 Dog" },
            { value: "cat", label: "🐱 Cat" },
          ]}
          onChange={(s) => {
            if (s === species) return;
            // A new species clears the breed (and its picture).
            setSpecies(s);
            setBreed("");
            pickBreed(s, "");
          }}
        />
      </View>
      {lockedSpecies ? (
        <T size={14} color={colors.zinc500} style={{ marginTop: -14 }}>
          {lockedReason ?? "Species is set by the kit ID you scanned."}
        </T>
      ) : null}

      <BreedPicker
        species={species}
        value={breed}
        showLabel={Boolean(initial)}
        error={errs.field("breed")}
        onChange={(b) => {
          setBreed(b);
          pickBreed(species, b);
        }}
      />

      <Segmented
        label="Sex*"
        value={sex}
        error={errs.field("sex")}
        onChange={setSex}
        options={[
          { value: "male", label: "♂ Male" },
          { value: "female", label: "♀ Female" },
        ]}
      />
      <Segmented
        label="Spayed/Neutered*"
        value={spayed}
        error={errs.field("spayedNeutered")}
        onChange={setSpayed}
        options={[
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
        ]}
      />

      <ErrorBanner message={errs.general} />
      <SavedNote message={saved} />
      <Button title={pending ? pendingLabel : submitLabel} variant="lilac" loading={pending} onPress={onSubmit} />
    </View>
  );
}
