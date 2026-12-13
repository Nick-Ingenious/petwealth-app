import type { ReactNode } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import type { Panel } from "@petwealth/domain";
import { T } from "@/components/ui";
import { colors } from "@/lib/theme";

/**
 * Illustrated collection steps, copied from the printed booklet (IFU v3) as the portal shows them
 * (apps/portal/src/app/(app)/kits/[code]/instructions.tsx). The booklet in the kit is the source
 * of truth; these mirror it panel by panel.
 */
export const IFU = {
  "fec-avoid-overfill": require("../../../assets/ifu/fec-avoid-overfill.webp"),
  "fec-liquid-stool-swab": require("../../../assets/ifu/fec-liquid-stool-swab.webp"),
  "fec-open-tube": require("../../../assets/ifu/fec-open-tube.webp"),
  "fec-scoop-sample": require("../../../assets/ifu/fec-scoop-sample.webp"),
  "fec-secure-scoop-cap": require("../../../assets/ifu/fec-secure-scoop-cap.webp"),
  "fec-write-date": require("../../../assets/ifu/fec-write-date.webp"),
  "ora-insert-break-swab": require("../../../assets/ifu/ora-insert-break-swab.webp"),
  "ora-lift-lip": require("../../../assets/ifu/ora-lift-lip.webp"),
  "ora-open-swab-pouch": require("../../../assets/ifu/ora-open-swab-pouch.webp"),
  "ora-open-tube": require("../../../assets/ifu/ora-open-tube.webp"),
  "ora-swab-gumline": require("../../../assets/ifu/ora-swab-gumline.webp"),
  "ora-write-date": require("../../../assets/ifu/ora-write-date.webp"),
  "pack-1-tube-clear-bag": require("../../../assets/ifu/pack-1-tube-clear-bag.webp"),
  "pack-2-clear-bag-white-mailer": require("../../../assets/ifu/pack-2-clear-bag-white-mailer.webp"),
  "prep-gloves": require("../../../assets/ifu/prep-gloves.webp"),
  "res-insert-break-swab": require("../../../assets/ifu/res-insert-break-swab.webp"),
  "res-open-mouth": require("../../../assets/ifu/res-open-mouth.webp"),
  "res-open-swab-pouch": require("../../../assets/ifu/res-open-swab-pouch.webp"),
  "res-open-tube": require("../../../assets/ifu/res-open-tube.webp"),
  "res-rub-cheek": require("../../../assets/ifu/res-rub-cheek.webp"),
  "res-swab-nostril": require("../../../assets/ifu/res-swab-nostril.webp"),
  "res-write-date": require("../../../assets/ifu/res-write-date.webp"),
  "seal-specimen-bag": require("../../../assets/ifu/seal-specimen-bag.webp"),
} as const;
type IfuImage = keyof typeof IFU;

export type InstructionRow = {
  image: IfuImage;
  alt: string;
  /** Booklet sub-heading shown above this row (e.g. "Option A: Swab Nostrils"). */
  subhead?: string;
  text: ReactNode;
};

/** Bold run inside an instruction sentence. */
function B({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <T weight="bold" size={16} color={color ?? colors.zinc800}>
      {children}
    </T>
  );
}

const gloves: InstructionRow = {
  image: "prep-gloves",
  alt: "Pulling on a pair of gloves",
  subhead: "Preparation",
  text: "Put on both gloves before handling the collection materials.",
};

const writeDate = (prefix: "fec" | "res" | "ora"): InstructionRow => ({
  image: `${prefix}-write-date`,
  alt: "Writing the date on the tube label",
  text: (
    <>
      Write <B>today&apos;s date</B> on the blank line of the tube label.
    </>
  ),
});

const openSwabPouch = (prefix: "res" | "ora"): InstructionRow => ({
  image: `${prefix}-open-swab-pouch`,
  alt: "Peeling open the swab pouch",
  subhead: "Collecting the sample",
  text: (
    <>
      Open the swab pouch from the end opposite the tip. Hold the handle and <B>never touch the tip</B>.
    </>
  ),
});

const breakSwab = (prefix: "res" | "ora"): InstructionRow => ({
  image: `${prefix}-insert-break-swab`,
  alt: "Breaking the swab shaft at the perforated breakpoint",
  subhead: "Securing the sample",
  text: (
    <>
      Place the swab tip into the tube, then break the swab shaft at the <B>perforated breakpoint</B>. Make sure the tip stays inside, and cap securely.
    </>
  ),
});

const sealSpecimenBag: InstructionRow = {
  image: "seal-specimen-bag",
  alt: "Sealing the collection tube inside the specimen bag",
  text: (
    <>
      Make sure the cap is securely fastened. Place the tube into the provided <B>specimen bag</B> and seal the bag completely.
    </>
  ),
};

export const COLLECT: Record<Panel, { title: string; intro?: string; rows: InstructionRow[] }> = {
  fecal: {
    title: "Fecal Health Test",
    intro: "Use a fresh sample, collected within a few hours.",
    rows: [
      gloves,
      writeDate("fec"),
      {
        image: "fec-open-tube",
        alt: "Twisting the scoop cap off the collection tube",
        text: (
          <>
            Twist off the cap with the <B>scoop attached</B>. Keep the tube upright to avoid spills.
          </>
        ),
      },
      {
        image: "fec-scoop-sample",
        alt: "Scooping a small stool sample",
        subhead: "Collecting the sample",
        text: (
          <>
            <B>Use the built-in scoop to collect about half a scoop of solid or semi-solid stool</B>{" "}
            <T size={16} color={colors.zinc500}>
              (about the size of a pea).
            </T>
          </>
        ),
      },
      {
        image: "fec-liquid-stool-swab",
        alt: "Using the sterile swab for liquid stool",
        subhead: "Tips for collecting liquid stool",
        text: <B>If your pet&apos;s stool is liquid, use the provided sterile swab instead of the scoop.</B>,
      },
      {
        image: "fec-avoid-overfill",
        alt: "Collection tube that is not overfilled",
        text: (
          <>
            <B color="#BE185D">AVOID</B> overfilling the tube, and keep out soil, grass, litter and urine.
          </>
        ),
      },
      {
        image: "fec-secure-scoop-cap",
        alt: "Twisting the scoop cap back into the collection tube",
        subhead: "Securing the sample",
        text: (
          <>
            Right after collecting, put the <B>scoop cap</B> back into the tube and gently twist until it is securely tightened.
          </>
        ),
      },
      sealSpecimenBag,
    ],
  },
  respiratory: {
    title: "Respiratory Health Test",
    intro:
      "Nasal swab collection is recommended when feasible, as it may provide a more representative sample. Collect any nasal discharge on the swab.",
    rows: [
      gloves,
      writeDate("res"),
      { image: "res-open-tube", alt: "Twisting the cap off the collection tube", text: "Twist off the cap. Keep the tube upright to avoid spills." },
      openSwabPouch("res"),
      {
        image: "res-swab-nostril",
        alt: "Swabbing inside a nostril",
        subhead: "Option A: Swab Nostrils",
        text: "Gently insert the swab tip into one nostril for 5 seconds. Stop if you feel any resistance. Rub the inside of the nostril, making contact with the walls.",
      },
      {
        image: "res-open-mouth",
        alt: "Lifting the lip to open the mouth",
        subhead: "Option B: Swab the Cheeks",
        text: "Gently lift your pet's lip and open their mouth. Carefully place the swab inside your pet's cheek.",
      },
      {
        image: "res-rub-cheek",
        alt: "Rubbing the swab along the inside cheek",
        text: (
          <>
            Firmly rub the swab along the inside cheek for about <B>15 seconds</B>, rotating it to collect as much sample as possible.
          </>
        ),
      },
      breakSwab("res"),
      sealSpecimenBag,
    ],
  },
  oral: {
    title: "Oral Health Test",
    intro: "Collect before your pet eats or drinks, if possible.",
    rows: [
      gloves,
      writeDate("ora"),
      { image: "ora-open-tube", alt: "Twisting the cap off the collection tube", text: "Twist off the cap. Keep the tube upright to avoid spills." },
      openSwabPouch("ora"),
      {
        image: "ora-lift-lip",
        alt: "Lifting the lip to show the gum line",
        text: (
          <>
            Lift your pet&apos;s lip to expose the <B>outer gum line</B> (where the teeth and gums meet).
          </>
        ),
      },
      {
        image: "ora-swab-gumline",
        alt: "Swabbing along the outer gum line",
        text: (
          <>
            Place the swab on the outer gum line, <B>not the tongue or inner cheeks</B>. <B>Swab for 10 seconds</B>, moving back and forth while rotating the swab in
            small circles.
          </>
        ),
      },
      breakSwab("ora"),
      sealSpecimenBag,
    ],
  },
};

/** Packing the mailer (booklet p.17). Same artwork for every panel. */
export const PACK: InstructionRow[] = [
  {
    image: "pack-1-tube-clear-bag",
    alt: "Collection tube sealed inside the clear specimen bag",
    text: "Secure the cap tightly, then seal the clear specimen bag.",
  },
  {
    image: "pack-2-clear-bag-white-mailer",
    alt: "Specimen bag going into the white bubble mailer",
    text: (
      <>
        Place the sealed specimen bag inside, then seal the <B>white bubble mailer</B>.
      </>
    ),
  },
];

/** Booklet illustration beside its instruction, with the booklet's sub-heading above when it has one. */
export function Rows({ rows }: { rows: InstructionRow[] }) {
  return (
    <View style={{ gap: 16 }}>
      {rows.map((r) => (
        <View key={r.image} style={{ gap: 8 }}>
          {r.subhead ? (
            <T weight="semibold" size={14} style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>
              {r.subhead}
            </T>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 16 }}>
            <Image
              source={IFU[r.image]}
              accessibilityLabel={r.alt}
              style={{ width: 96, height: 96, borderRadius: 16, borderWidth: 2, borderColor: colors.zinc200, backgroundColor: colors.paper }}
              contentFit="cover"
            />
            <T size={16} color={colors.zinc800} style={{ flex: 1 }}>
              {r.text}
            </T>
          </View>
        </View>
      ))}
    </View>
  );
}
