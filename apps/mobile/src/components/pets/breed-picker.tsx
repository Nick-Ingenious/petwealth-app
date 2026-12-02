import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, ChevronDown, Search, X } from "lucide-react-native";
import { BREEDS, searchBreeds, type Species } from "@petwealth/domain";
import { T } from "@/components/ui";
import { colors, fonts, radius } from "@/lib/theme";

/**
 * Breed field, as in the portal: a select-style row that opens a "Select breed" sheet with a
 * search box and the list (chosen breed: lilac with a check). List only, no free text.
 */
export function BreedPicker({ species, value, onChange, showLabel, error }: { species: Species | ""; value: string; onChange: (breed: string) => void; showLabel?: boolean; error?: string }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const breeds = useMemo(() => (species ? BREEDS[species] : []), [species]);
  const results = useMemo(() => searchBreeds(breeds, query), [breeds, query]);
  const placeholder = species === "cat" ? "Search cat breeds" : "Search dog breeds";

  function choose(b: string) {
    onChange(b);
    setOpen(false);
  }

  return (
    <View style={{ gap: 6 }}>
      {showLabel ? (
        <T size={14} color={colors.zinc500}>
          Breed
        </T>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={value ? `Breed: ${value}. Change breed` : "Select breed"}
        accessibilityState={{ disabled: !species }}
        disabled={!species}
        onPress={() => {
          setQuery("");
          setOpen(true);
        }}
        style={{
          height: 56,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: error ? colors.danger : colors.zinc200,
          backgroundColor: colors.paper,
          paddingHorizontal: 20,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          opacity: species ? 1 : 0.6,
        }}
      >
        <T size={16} color={value ? colors.ink : colors.zinc500} numberOfLines={1} style={{ flex: 1 }}>
          {value || (species ? "Select breed*" : "Choose species first")}
        </T>
        <ChevronDown size={20} color={colors.zinc500} />
      </Pressable>
      {error ? (
        <T size={14} color={colors.danger}>
          {error}
        </T>
      ) : null}

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.paper }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12 }}>
            <T accessibilityRole="header" weight="semibold" size={20}>
              Select breed
            </T>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} onPress={() => setOpen(false)} style={{ padding: 8 }}>
              <X size={20} color={colors.ink} />
            </Pressable>
          </View>
          <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
            <View style={{ height: 48, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.zinc200, flexDirection: "row", alignItems: "center", paddingHorizontal: 14, gap: 10 }}>
              <Search size={20} color={colors.zinc500} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={placeholder}
                accessibilityLabel={placeholder}
                placeholderTextColor={colors.zinc500}
                autoCorrect={false}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={() => results[0] && choose(results[0])}
                style={{ flex: 1, fontFamily: fonts.regular, fontSize: 16, color: colors.ink }}
              />
            </View>
          </View>
          <FlatList
            data={results}
            keyExtractor={(b) => b}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: insets.bottom + 16 }}
            initialScrollIndex={value && results.includes(value) && !query ? Math.max(0, results.indexOf(value) - 4) : undefined}
            getItemLayout={(_, i) => ({ length: 52, offset: 52 * i, index: i })}
            ListEmptyComponent={
              <T color={colors.zinc500} style={{ textAlign: "center", paddingVertical: 24 }}>
                No matching breeds
              </T>
            }
            renderItem={({ item }) => {
              const selected = item === value;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => choose(item)}
                  style={{ height: 52, borderRadius: 12, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: selected ? "#F2ECFF" : "transparent" }}
                >
                  <T weight={selected ? "semibold" : "regular"}>{item}</T>
                  {selected ? <Check size={20} color={colors.violet} /> : null}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </View>
  );
}
