import type { Species, TestType } from "@petwealth/domain";

/** Kit packshots for the shop: one per species and test (the Complete Health Kit shares the explore box). */
export const KIT_IMAGES: Record<`${Species}-${TestType}`, number> = {
  "dog-fecal": require("../../../assets/kits/dog-fecal.webp"),
  "dog-oral": require("../../../assets/kits/dog-oral.webp"),
  "dog-respiratory": require("../../../assets/kits/dog-respiratory.webp"),
  "dog-complete": require("../../../assets/home/explore-box.png"),
  "cat-fecal": require("../../../assets/kits/cat-fecal.webp"),
  "cat-oral": require("../../../assets/kits/cat-oral.webp"),
  "cat-respiratory": require("../../../assets/kits/cat-respiratory.webp"),
  "cat-complete": require("../../../assets/home/explore-box.png"),
};
