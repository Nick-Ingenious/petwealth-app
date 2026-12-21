import { useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react-native";
import { Button, ErrorBanner, T } from "@/components/ui";
import { errorMessage, useApi, type Kit } from "@/lib/api";
import { colors } from "@/lib/theme";

/** "Wrong pet?" on a registered kit, on both kit screens. Shows nothing once only support can change it. */
export function ChangePet({ kit }: { kit: Pick<Kit, "code" | "species" | "pet" | "petChoices"> }) {
  const api = useApi();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (petId: string) => api.post(`kits/${encodeURIComponent(kit.code)}/pet`, { petId }),
    // Pets, kits, home and plans all show which pet a kit belongs to.
    onSuccess: async () => {
      await qc.invalidateQueries();
      setOpen(false);
      setPicked(null);
    },
  });
  const current = kit.pet?.id;
  if (!kit.petChoices || !current) return null;

  if (!open) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={{ marginTop: 8, minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}>
        <T weight="semibold" size={16} style={{ textDecorationLine: "underline" }}>
          Wrong pet? Change it
        </T>
      </Pressable>
    );
  }
  const selected = picked ?? current;
  return (
    <View style={{ marginTop: 16, gap: 12, borderRadius: 24, borderWidth: 1, borderColor: colors.zinc200, backgroundColor: colors.paper, padding: 20 }}>
      <T weight="semibold" size={20} accessibilityRole="header">
        Who is this kit for?
      </T>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Who is this kit for?">
        {kit.petChoices.map((p) => {
          const on = selected === p.id;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={p.name}
              disabled={save.isPending}
              onPress={() => setPicked(p.id)}
              style={{ borderRadius: 16, borderWidth: 2, borderColor: on ? "#6366F1" : colors.zinc100, backgroundColor: on ? "rgba(238,242,255,0.6)" : colors.paper, paddingHorizontal: 16, paddingVertical: 12 }}
            >
              <T weight="semibold" size={18}>
                {p.name}
              </T>
              {p.breed ? (
                <T size={15} color={colors.zinc500}>
                  {p.breed}
                </T>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <Button
        title="Add another pet"
        variant="outline"
        size="md"
        icon={<Plus size={20} color={colors.ink} />}
        disabled={save.isPending}
        onPress={() => router.push({ pathname: "/pets/new", params: { species: kit.species } })}
      />
      <ErrorBanner message={save.error ? errorMessage(save.error) : null} />
      <Button title={save.isPending ? "Saving…" : "Save"} size="md" disabled={save.isPending || selected === current} onPress={() => save.mutate(selected)} />
      <Button
        title="Cancel"
        variant="outline"
        size="md"
        disabled={save.isPending}
        onPress={() => {
          setOpen(false);
          setPicked(null);
          save.reset();
        }}
      />
    </View>
  );
}
