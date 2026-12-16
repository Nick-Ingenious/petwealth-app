import { getProfile, listMyPets } from "@petwealth/api";
import { parseRegisterParams, registerReturnPath } from "@petwealth/domain";
import { Header, Screen } from "@/components/brand";
import { requireCustomer } from "@/lib/auth";
import { RegisterForm } from "./register-form";

export const metadata = { title: "Activate your kits" };

/**
 * Kit activation. The tube's QR code can deep-link here as /register?kit=FRES-001-937;
 * ?kits=A:petId,B&for=B keeps each kit and its pet when returning from Add Pet, which appends ?pet=<new id>.
 */
export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const sp = await searchParams;
  const { rows: initialRows, newPetId, newPetFor } = parseRegisterParams(sp);
  const ctx = await requireCustomer({ next: registerReturnPath(initialRows, null) });
  const [pets, profile] = await Promise.all([listMyPets(ctx), getProfile(ctx)]);
  return (
    <Screen>
      <Header />
      <p className="mt-6 text-lg text-zinc-500">Step 2 of 2</p>
      <h1 className="mt-3 text-5xl font-light leading-tight tracking-tight">
        Activate your <strong className="font-bold">Health Test Kits</strong>
      </h1>
      <p className="mb-8 mt-4 text-xl text-zinc-500">
        Each tube you scan shows up here. Tell us which pet each kit is for; no tracking number needed, your shipping label is made for you.
      </p>
      <RegisterForm
        pets={pets.map((p) => ({ id: p.id, name: p.name, species: p.species, breed: p.breed, sex: p.sex, weightLbs: p.weightLbs }))}
        initialRows={initialRows}
        newPetId={newPetId}
        newPetFor={newPetFor}
        needsAddress={profile.addresses.length === 0}
      />
    </Screen>
  );
}
