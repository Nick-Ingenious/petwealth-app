import { notFound } from "next/navigation";
import { PETS } from "@/components/v2/data";
import { PetForm } from "@/components/v2/pet-form";
import { Back, Display, Eyebrow, MockNote, Shell } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Edit pet (v2 mockup)" };

/** Edit a pet: the same form as Add a pet, filled in, with the photo up top to change. */
export default async function V2EditPet({ params }: { params: Promise<{ id: string }> }) {
  requireMockups();
  const { id } = await params;
  const pet = PETS.find((p) => p.id === id);
  if (!pet) notFound();

  return (
    <Shell tab="profile">
      <Back to="/profile" />
      <Eyebrow className="mt-6">Edit pet</Eyebrow>
      <Display className="mt-1 text-[44px] lg:text-[56px]">{pet.name}</Display>
      <PetForm pet={pet} submit="Save changes" done={`/profile?saved=${pet.id}`} />
      <p className="mt-6 text-center">
        <span className="text-[14px] font-semibold text-[#4A5565] underline underline-offset-2">Remove {pet.name} from your account</span>
      </p>
      <MockNote>Mockup: changes aren&apos;t saved, and a new photo previews but isn&apos;t uploaded. The live pet page already updates details and photos.</MockNote>
    </Shell>
  );
}
