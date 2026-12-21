import { Modal, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Lightbulb } from "lucide-react-native";
import { PANEL_LABEL, repeatedPets, type Panel } from "@petwealth/domain";
import { Button, T } from "@/components/ui";
import { colors } from "@/lib/theme";

export interface ConfirmKit {
  code: string;
  panel?: Panel;
  petId: string;
  petName: string;
}

/** Last look before registering: which pet each kit is for. Same words as the portal's confirm step. */
export function ConfirmPets({ kits, onConfirm, onBack }: { kits: ConfirmKit[]; onConfirm: () => void; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const repeated = repeatedPets(kits).map((id) => kits.find((k) => k.petId === id)!.petName);
  const one = kits.length === 1 ? kits[0]! : null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onBack}>
      <View accessibilityViewIsModal style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(25,36,43,0.5)", paddingTop: insets.top + 24 }}>
        <View style={{ maxHeight: "100%", borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.paper, padding: 24, paddingBottom: insets.bottom + 24 }}>
          <T weight="semibold" size={24} accessibilityRole="header">
            {one ? `Is this kit for ${one.petName}?` : "Is each kit for the right pet?"}
          </T>
          <T size={16} color={colors.zinc500} style={{ marginTop: 8 }}>
            Check the ID on each tube. Results go to the pet you choose here.
          </T>
          <ScrollView style={{ marginTop: 20, flexShrink: 1 }} contentContainerStyle={{ gap: 8 }}>
            {kits.map((k) => (
              <View key={k.code} style={{ borderRadius: 16, borderWidth: 1, borderColor: colors.zinc200, paddingHorizontal: 16, paddingVertical: 12 }}>
                <T weight="semibold" size={19}>
                  {k.petName}
                </T>
                <T size={15} color={colors.zinc500}>
                  {k.code}
                  {k.panel ? ` · ${PANEL_LABEL[k.panel]}` : ""}
                </T>
              </View>
            ))}
            {repeated.length ? (
              <View style={{ marginTop: 8, flexDirection: "row", gap: 12, borderRadius: 16, backgroundColor: colors.sun50, padding: 16 }}>
                <Lightbulb size={20} color={colors.amber} style={{ marginTop: 2 }} />
                <T size={15} color={colors.zinc700} style={{ flex: 1 }}>
                  {`${repeated.join(" and ")} ${repeated.length === 1 ? "has" : "each have"} more than one kit for the same test. If one is for another pet, go back and change it.`}
                </T>
              </View>
            ) : null}
          </ScrollView>
          <Button title={one ? "Yes, register kit" : `Yes, register ${kits.length} kits`} onPress={onConfirm} style={{ marginTop: 20 }} />
          <Button title="Go back" variant="outline" onPress={onBack} style={{ marginTop: 12 }} />
        </View>
      </View>
    </Modal>
  );
}
