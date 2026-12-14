import { useMemo, useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, ChevronDown, Search, X } from "lucide-react-native";
import { T } from "@/components/ui";
import { STATUS, petStatus, type Pet, type PetStatus } from "./data";
import { Avatar, v2 } from "./ui";

const DOT: Record<PetStatus, string> = { attention: STATUS.detected, pending: STATUS.pending, clear: STATUS.clear, none: "#C9C2B8" };

/** A pet's row in the picker: photo or initial, name, details and where it stands. */
function Row({ pet, on, onPress }: { pet: Pet; on: boolean; onPress: () => void }) {
  const s = petStatus(pet.id);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${pet.name}, ${s.label}`}
      onPress={onPress}
      style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}
    >
      <Avatar pet={pet} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T weight="bold" size={15.5} numberOfLines={1}>
          {pet.name}
        </T>
        <T size={13} color={v2.body} numberOfLines={1}>
          {[pet.breed, pet.age, pet.group].filter(Boolean).join(" · ")}
        </T>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: DOT[s.status] }} />
        <T size={13} color={v2.body}>
          {s.label}
        </T>
      </View>
      {on ? <Check size={16} color={v2.teal} strokeWidth={3} /> : null}
    </Pressable>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: 16 }}>
      <T weight="bold" size={12.5} color={v2.body} style={{ paddingHorizontal: 4, letterSpacing: 1, textTransform: "uppercase" }}>
        {title}
      </T>
      <View style={{ marginTop: 8, borderRadius: 20, backgroundColor: "#FFFFFF", overflow: "hidden" }}>{children}</View>
    </View>
  );
}

const Divider = () => <View style={{ height: 1, backgroundColor: v2.line, marginLeft: 68 }} />;

/**
 * For accounts with many pets: one button in place of the pet chips. It opens a sheet with search,
 * group filters (a breeder's litters), the pets that need a look and those at the lab first, then
 * everyone A to Z. Choosing a row replaces the route with `base?pet=`; `allHref` adds an "All" row.
 */
export function PetPicker({
  pets,
  current,
  base,
  allHref,
  tone = "light",
}: {
  pets: Pet[];
  current?: Pet;
  /** Route under /v2, e.g. "/v2/results". */
  base: string;
  allHref?: string;
  tone?: "light" | "dark" | "hero";
}) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const noun = pets.every((p) => p.species === "dog") ? "dogs" : pets.every((p) => p.species === "cat") ? "cats" : "pets";
  const one = noun.slice(0, -1);
  const groups = useMemo(() => [...new Set(pets.map((p) => p.group).filter((g): g is string => !!g))], [pets]);
  const sorted = useMemo(() => [...pets].sort((a, b) => a.name.localeCompare(b.name)), [pets]);

  const filtered = sorted.filter((p) => (!group || p.group === group) && (!q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase())));
  const browsing = !q.trim() && !group;
  const attention = sorted.filter((p) => petStatus(p.id).status === "attention");
  const pending = sorted.filter((p) => petStatus(p.id).status === "pending");

  const choose = (to: string) => {
    setOpen(false);
    router.replace(to as Href);
  };
  const list = (items: Pet[]) =>
    items.map((p, i) => (
      <View key={p.id}>
        {i ? <Divider /> : null}
        <Row pet={p} on={p.id === current?.id} onPress={() => choose(`${base}?pet=${p.id}`)} />
      </View>
    ));

  const trigger = {
    light: { bg: "#FFFFFF", fg: v2.ink, border: v2.ringLine },
    dark: { bg: "rgba(255,255,255,0.1)", fg: "#FFFFFF", border: "rgba(255,255,255,0.25)" },
    hero: { bg: "rgba(25,36,43,0.35)", fg: "#FFFFFF", border: "rgba(255,255,255,0.45)" },
  }[tone];

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tone === "hero" ? `Switch ${one}` : current ? `${current.name}. Switch ${one}` : `All ${noun}. Choose a ${one}`}
        onPress={() => setOpen(true)}
        style={{
          alignSelf: "flex-start",
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          borderRadius: 999,
          paddingLeft: tone === "hero" ? 16 : 6,
          paddingRight: 16,
          paddingVertical: 4,
          backgroundColor: trigger.bg,
          borderWidth: 1,
          borderColor: trigger.border,
        }}
      >
        {tone === "hero" ? null : current ? (
          <Avatar pet={current} size={32} />
        ) : (
          <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: v2.lilac, alignItems: "center", justifyContent: "center" }}>
            <T weight="bold" size={12}>
              {pets.length}
            </T>
          </View>
        )}
        <T weight="semibold" size={14.5} color={trigger.fg}>
          {tone === "hero" ? "Switch" : current ? current.name : `All ${noun}`}
        </T>
        <ChevronDown size={16} color={trigger.fg} />
      </Pressable>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: v2.canvas }}>
          <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <T weight="bold" size={22}>
                {`Your ${noun} `}
                <T size={22} color={v2.body}>{`(${pets.length})`}</T>
              </T>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={() => setOpen(false)}
                style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
              >
                <X size={20} color={v2.ink} />
              </Pressable>
            </View>
            <View
              style={{
                marginTop: 12,
                height: 48,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                borderRadius: 999,
                backgroundColor: "#FFFFFF",
                borderWidth: 1,
                borderColor: v2.ringLine,
                paddingHorizontal: 16,
              }}
            >
              <Search size={16} color={v2.body} />
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder={`Search ${pets.length} ${noun} by name`}
                placeholderTextColor={v2.body}
                autoCorrect={false}
                clearButtonMode="while-editing"
                style={{ flex: 1, height: "100%", fontSize: 15.5, color: v2.ink }}
              />
            </View>
            {groups.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
                {[null, ...groups].map((g) => {
                  const on = group === g;
                  return (
                    <Pressable
                      key={g ?? "all"}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => setGroup(g)}
                      style={{
                        borderRadius: 999,
                        paddingHorizontal: 14,
                        paddingVertical: 7,
                        backgroundColor: on ? v2.ink : "#FFFFFF",
                        borderWidth: on ? 0 : 1,
                        borderColor: v2.ringLine,
                      }}
                    >
                      <T weight="semibold" size={13.5} color={on ? "#FFFFFF" : v2.ink}>
                        {g ?? "Everyone"}
                      </T>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 32 }}>
            {allHref && browsing ? (
              <View style={{ borderRadius: 20, backgroundColor: "#FFFFFF", overflow: "hidden" }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: !current }}
                  onPress={() => choose(allHref)}
                  style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}
                >
                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: v2.lilac, alignItems: "center", justifyContent: "center" }}>
                    <T weight="bold" size={14}>
                      {pets.length}
                    </T>
                  </View>
                  <T weight="bold" size={15.5} style={{ flex: 1 }}>
                    {`All ${noun}`}
                  </T>
                  {!current ? <Check size={16} color={v2.teal} strokeWidth={3} /> : null}
                </Pressable>
              </View>
            ) : null}
            {browsing ? (
              <>
                {attention.length ? <Group title="Need a look">{list(attention)}</Group> : null}
                {pending.length ? <Group title="At the lab">{list(pending)}</Group> : null}
                <Group title="Everyone, A to Z">{list(sorted)}</Group>
              </>
            ) : filtered.length ? (
              <Group title={`${filtered.length} ${filtered.length === 1 ? one : noun}`}>{list(filtered)}</Group>
            ) : (
              <T size={14.5} color={v2.body} style={{ marginTop: 24, textAlign: "center" }}>
                {`No ${noun} match "${q}".`}
              </T>
            )}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
