import { Lock } from "lucide-react";
import { BREEDS } from "@petwealth/domain";
import type { Pet, SampleKit, Species } from "./data";
import { PhotoPicker } from "./photo-picker";
import { Button } from "./ui";

const field = "h-14 w-full rounded-[18px] border border-[#19242B]/10 bg-white px-4 text-[16px] outline-none focus:ring-4 focus:ring-[#CAB3FF]/50";

/** Pill radios that need no script: the label lights up when its hidden radio is checked. */
function Choice({ name, legend, options, value, locked }: { name: string; legend: string; options: { value: string; label: string }[]; value?: string; locked?: boolean }) {
  return (
    <fieldset>
      <legend className="mb-2 text-[14px] font-semibold">{legend}</legend>
      <div className="flex gap-2">
        {options.map((o) => (
          <label key={o.value} className="flex-1">
            <input type="radio" name={name} value={o.value} defaultChecked={value === o.value} disabled={locked && value !== o.value} className="peer sr-only" />
            <span className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-full bg-white text-[15.5px] font-semibold ring-1 ring-[#19242B]/10 peer-checked:bg-[#0E4655] peer-checked:text-white peer-checked:ring-0 peer-disabled:cursor-default peer-disabled:opacity-40 peer-focus-visible:ring-4 peer-focus-visible:ring-[#CAB3FF]/60">
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * The pet form, for adding and editing. Same fields as the live form: photo (or a picture drawn
 * from the breed), name, species, breed, birthday or unknown, weight, sex, spayed or neutered.
 * Species is locked when a kit set it, and on an existing pet (its results depend on it).
 */
export function PetForm({ pet, kit, species: initialSpecies, submit, done }: { pet?: Pet; kit?: SampleKit; species?: Species; submit: string; done: string }) {
  const species = pet?.species ?? kit?.species ?? initialSpecies;
  const lockNote = kit ? `Set by kit ${kit.code}` : pet ? "Results are read for this species, so it can't change. Email us if it's wrong." : null;
  return (
    <form className="mt-7 max-w-[560px] space-y-6">
      <PhotoPicker name={pet?.name} photo={pet?.photo ? `/home/${pet.photo}.jpg` : null} />

      <label className="block">
        <span className="mb-2 block text-[14px] font-semibold">Name</span>
        <input name="name" defaultValue={pet?.name} placeholder="What do you call them?" autoComplete="off" className={field} />
      </label>

      <div>
        <Choice
          name="species"
          legend="Species"
          value={species}
          locked={Boolean(kit || pet)}
          options={[
            { value: "dog", label: "Dog" },
            { value: "cat", label: "Cat" },
          ]}
        />
        {lockNote ? (
          <p className="mt-2 flex items-start gap-1.5 text-[13px] leading-5 text-[#4A5565]">
            <Lock className="mt-0.5 size-3.5 shrink-0" /> {lockNote}
          </p>
        ) : null}
      </div>

      <label className="block">
        <span className="mb-2 block text-[14px] font-semibold">Breed</span>
        <input name="breed" list="v2-breeds" defaultValue={pet?.breed} placeholder="Start typing, or choose Mixed breed" autoComplete="off" className={field} />
        <datalist id="v2-breeds">
          {(species ? BREEDS[species] : [...new Set([...BREEDS.dog, ...BREEDS.cat])]).map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
      </label>

      <div>
        <div className="grid grid-cols-[1fr_8.5rem] gap-3">
          <label className="block">
            <span className="mb-2 block text-[14px] font-semibold">Birthday</span>
            <input type="date" name="dateOfBirth" defaultValue={pet?.birthday} className={field} />
          </label>
          <label className="block">
            <span className="mb-2 block text-[14px] font-semibold">Weight</span>
            <span className="relative block">
              <input name="weightLbs" inputMode="decimal" defaultValue={pet ? pet.weight.replace(/\D+$/, "").trim() : undefined} placeholder="0" className={`${field} pr-12`} />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[15px] text-[#4A5565]">lbs</span>
            </span>
          </label>
        </div>
        <label className="mt-3 flex items-center gap-2.5 text-[14.5px] text-[#4A5565]">
          <input type="checkbox" className="size-5 accent-[#0E4655]" /> Not sure of the birthday (rescue or rehomed)
        </label>
      </div>

      <Choice
        name="sex"
        legend="Sex"
        value={pet?.sex}
        options={[
          { value: "female", label: "Female" },
          { value: "male", label: "Male" },
        ]}
      />
      <Choice
        name="spayedNeutered"
        legend="Spayed or neutered"
        value={pet ? (pet.spayedNeutered ? "yes" : "no") : undefined}
        options={[
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
        ]}
      />

      <div className="pt-2">
        <Button to={done} arrow>
          {submit}
        </Button>
      </div>
    </form>
  );
}
