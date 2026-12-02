import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { router, type Href } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { T } from "@/components/ui";
import { colors } from "@/lib/theme";

/** The portal's page header: back chevron, big title, a hairline below. */
export function PageHeader({ title, back, right }: { title: string; back?: Href; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.zinc200 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={12}
        style={{ padding: 4 }}
        onPress={() => (router.canGoBack() ? router.back() : router.replace(back ?? "/"))}
      >
        <ChevronLeft size={28} color={colors.ink} />
      </Pressable>
      <T accessibilityRole="header" weight="semibold" size={28} style={{ flex: 1, lineHeight: 34 }} numberOfLines={1}>
        {title}
      </T>
      {right}
    </View>
  );
}
