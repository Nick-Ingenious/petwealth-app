import { Camera, Lock } from "lucide-react";
import { BREEDS } from "@petwealth/domain";
import { kitByCode, type Species } from "@/components/v2/data";
import { Back, Button, Display, Eyebrow, MockNote, Shell } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Add a pet (v2 mockup)" };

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
 * Add a pet, v2 style. Same fields as the live Add Pet form: photo (or a picture drawn from the
 * breed), name, birthday or unknown, weight, species, breed, sex, spayed or neutered. Opened from
 * a registered kit (?kit=) the species is set by the kit and you go back to finish registering.
 */
export default async function V2AddPet({ searchParams }: { searchParams: Promise<{ kit?: string; species?: string }> }) {
  requireMockups();
  const sp = await searchParams;
  const kit = kitByCode(sp.kit);
  const species: Species | undefined = kit?.species ?? (sp.species === "dog" || sp.species === "cat" ? sp.species : undefined);
  const back = kit ? `/register?kit=${kit.code}` : "";

  return (
    <Shell>
      <Back to={back} />
      <Eyebrow className="mt-6">{kit ? "Before you register" : "Your pets"}</Eyebrow>
      <Display className="mt-1 text-balance text-[44px] lg:text-[56px]">Add a pet</Display>
      <p className="mt-2 text-[15.5px] leading-6 text-[#4A5565]">So we can read results for their species, age and size.</p>

      <form className="mt-7 max-w-[560px] space-y-6">
        <div className="flex items-center gap-4">
          <label className="flex size-24 shrink-0 cursor-pointer flex-col items-center justify-center rounded-full bg-gradient-to-br from-[#E9DFFF] to-[#CAB3FF] text-[#19242B]">
            <Camera className="size-6" />
            <span className="mt-1 text-[12px] font-semibold">Add photo</span>
            <input type="file" accept="image/*" className="sr-only" />
          </label>
          <p className="text-[14px] leading-[21px] text-[#4A5565]">No photo handy? We&apos;ll draw one from the breed. You can change it any time.</p>
        </div>

        <label className="block">
          <span className="mb-2 block text-[14px] font-semibold">Name</span>
          <input name="name" placeholder="What do you call them?" autoComplete="off" className={field} />
        </label>

        <Choice
          name="species"
          legend="Species"
          value={species}
          locked={Boolean(kit)}
          options={[
            { value: "dog", label: "Dog" },
            { value: "cat", label: "Cat" },
          ]}
        />
        {kit ? (
          <p className="-mt-3 flex items-center gap-1.5 text-[13px] text-[#4A5565]">
            <Lock className="size-3.5" /> Set by kit {kit.code}
          </p>
        ) : null}

        <label className="block">
          <span className="mb-2 block text-[14px] font-semibold">Breed</span>
          <input name="breed" list="v2-breeds" placeholder="Start typing, or choose Mixed breed" autoComplete="off" className={field} />
          <datalist id="v2-breeds">
            {(species ? BREEDS[species] : [...BREEDS.dog, ...BREEDS.cat]).map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </label>

        <div className="grid grid-cols-[1fr_8.5rem] gap-3">
          <label className="block">
            <span className="mb-2 block text-[14px] font-semibold">Birthday</span>
            <input type="date" name="dateOfBirth" className={field} />
          </label>
          <label className="block">
            <span className="mb-2 block text-[14px] font-semibold">Weight</span>
            <span className="relative block">
              <input name="weightLbs" inputMode="decimal" placeholder="0" className={`${field} pr-12`} />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[15px] text-[#4A5565]">lbs</span>
            </span>
          </label>
        </div>
        <label className="-mt-3 flex items-center gap-2.5 text-[14.5px] text-[#4A5565]">
          <input type="checkbox" className="size-5 accent-[#0E4655]" /> Not sure of the birthday (rescue or rehomed)
        </label>

        <Choice
          name="sex"
          legend="Sex"
          options={[
            { value: "female", label: "Female" },
            { value: "male", label: "Male" },
          ]}
        />
        <Choice
          name="spayedNeutered"
          legend="Spayed or neutered"
          options={[
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ]}
        />

        <div className="pt-2">
          <Button to={back} arrow>
            {kit ? "Add pet and keep registering" : "Add pet"}
          </Button>
        </div>
      </form>

      <MockNote>
        Mockup: the form isn&apos;t saved, and Add pet goes back {kit ? "to registering" : "home"}. The live Add Pet form already saves all of these fields and draws the
        breed picture.
      </MockNote>
    </Shell>
  );
}
