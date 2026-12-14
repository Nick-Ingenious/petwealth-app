import { useMemo, useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, ChevronDown, Search, X } from "lucide-react-native";
import { V2_STATUS, type V2PetStatus } from "@petwealth/domain";
import { T } from "@/components/ui";
import { fonts } from "@/lib/theme";
import type { V2Pet } from "@/lib/api";
import { Avatar, StatusDot, v2 } from "./ui";

const STATUS_LABEL: Record<V2PetStatus, string> = { attention: "Need a look", pending: "At the lab", clear: "All clear", none: "No tests yet" };
const statusColor = (s: V2PetStatus) => V2_STATUS[s === "attention" ? "detected" : s];

/** A pet's row in the picker: photo or initial, name, details and where it stands. */
function Row({ pet, on, onPress }: { pet: V2Pet; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${pet.name}, ${STATUS_LABEL[pet.status]}`}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? "rgba(25,36,43,0.03)" : "transparent" })}
    >
      <Avatar pet={pet} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T weight="bold" size={15.5} numberOfLines={1}>
          {pet.name}
        </T>
        {pet.details ? (
          <T size={13} color={v2.body} numberOfLines={1}>
            {pet.details}
          </T>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <StatusDot color={statusColor(pet.status)} />
        <T size={13} color={v2.body}>
          {STATUS_LABEL[pet.status]}
        </T>
      </View>
      {on ? <Check size={16} strokeWidth={3} color={v2.teal} /> : null}
    </Pressable>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: 16 }}>
      <T weight="bold" size={12.5} color={v2.body} style={{ paddingHorizontal: 4, letterSpacing: 1, textTransform: "uppercase" }}>
        {title}
      </T>
      <View style={{ marginTop: 8, overflow: "hidden", borderRadius: 20, backgroundColor: "#FFFFFF" }}>{children}</View>
    </View>
  );
}

/**
 * For accounts with many pets: one button in place of the pet chips. It opens a sheet with search,
 * the pets that need a look and those at the lab first, then everyone A to Z. `onAll` adds an
 * "All" row.
 */
export function PetPicker({
  pets,
  current,
  onSelect,
  onAll,
  tone = "light",
}: {
  pets: V2Pet[];
  current?: V2Pet;
  onSelect: (pet: V2Pet) => void;
  onAll?: () => void;
  tone?: "light" | "hero";
}) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const noun = pets.every((p) => p.species === "dog") ? "dogs" : pets.every((p) => p.species === "cat") ? "cats" : "pets";
  const one = noun.slice(0, -1);
  const sorted = useMemo(() => [...pets].sort((a, b) => a.name.localeCompare(b.name)), [pets]);
  const term = q.trim().toLowerCase();
  const filtered = sorted.filter((p) => !term || p.name.toLowerCase().includes(term));
  const pick = (fn: () => void) => () => {
    setOpen(false);
    setQ("");
    fn();
  };
  const rows = (list: V2Pet[]) => list.map((p) => <Row key={p.id} pet={p} on={p.id === current?.id} onPress={pick(() => onSelect(p))} />);
  const hero = tone === "hero";

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hero ? `Switch ${one}` : current ? `${current.name}. Choose a ${one}` : `All ${noun}. Choose a ${one}`}
        onPress={() => setOpen(true)}
        style={{
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          borderRadius: 999,
          paddingVertical: 4,
          paddingLeft: hero ? 16 : 6,
          paddingRight: 16,
          backgroundColor: hero ? "rgba(25,36,43,0.35)" : "#FFFFFF",
          borderWidth: 1,
          borderColor: hero ? "rgba(255,255,255,0.45)" : v2.ringLine,
        }}
      >
        {hero ? null : current ? (
          <Avatar pet={current} size={32} />
        ) : (
          <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: v2.lilac, alignItems: "center", justifyContent: "center" }}>
            <T weight="bold" size={12}>
              {pets.length}
            </T>
          </View>
        )}
        <T weight="semibold" size={14.5} color={hero ? "#FFFFFF" : v2.ink}>
          {hero ? "Switch" : current ? current.name : `All ${noun}`}
        </T>
        <ChevronDown size={16} color={hero ? "#FFFFFF" : v2.ink} />
      </Pressable>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: v2.canvas }}>
          <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <T weight="bold" size={22} accessibilityRole="header">
                Your {noun}{" "}
                <T size={22} color={v2.body}>
                  ({pets.length})
                </T>
              </T>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => setOpen(false)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
                <X size={20} color={v2.ink} />
              </Pressable>
            </View>
            <View style={{ marginTop: 12, height: 48, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: v2.ringLine, paddingHorizontal: 16 }}>
              <Search size={16} color={v2.body} />
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder={`Search ${pets.length} ${noun} by name`}
                placeholderTextColor={v2.body}
                accessibilityLabel={`Search ${noun} by name`}
                autoCorrect={false}
                style={{ flex: 1, height: "100%", fontFamily: fonts.regular, fontSize: 15.5, color: v2.ink }}
              />
            </View>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
            {onAll && !term ? (
              <View style={{ overflow: "hidden", borderRadius: 20, backgroundColor: "#FFFFFF" }}>
                <Pressable accessibilityRole="button" accessibilityState={{ selected: !current }} onPress={pick(onAll)} style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: v2.lilac, alignItems: "center", justifyContent: "center" }}>
                    <T weight="bold" size={14}>
                      {pets.length}
                    </T>
                  </View>
                  <T weight="bold" size={15.5} style={{ flex: 1 }}>
                    All {noun}
                  </T>
                  {!current ? <Check size={16} strokeWidth={3} color={v2.teal} /> : null}
                </Pressable>
              </View>
            ) : null}
            {!term ? (
              <>
                {sorted.some((p) => p.status === "attention") ? <Group title="Need a look">{rows(sorted.filter((p) => p.status === "attention"))}</Group> : null}
                {sorted.some((p) => p.status === "pending") ? <Group title="At the lab">{rows(sorted.filter((p) => p.status === "pending"))}</Group> : null}
                <Group title="Everyone, A to Z">{rows(sorted)}</Group>
              </>
            ) : filtered.length ? (
              <Group title={`${filtered.length} ${filtered.length === 1 ? one : noun}`}>{rows(filtered)}</Group>
            ) : (
              <T size={14.5} color={v2.body} style={{ marginTop: 24, textAlign: "center" }}>
                No {noun} match &ldquo;{q}&rdquo;.
              </T>
            )}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
