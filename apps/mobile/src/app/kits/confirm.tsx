import { Pressable, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowRight } from "lucide-react-native";
import { PANEL_LABEL, SPECIES_LABEL } from "@petwealth/domain";
import { Button, Display, KitImage, LoadError, Loading, T } from "@/components/ui";
import { errorMessage, useApi, type KitCheck } from "@/lib/api";
import { cleanKitCode } from "@/lib/pending-kit";
import { colors } from "@/lib/theme";
import { statusBar } from "@/lib/status-bar";

/**
 * "Confirm your test kit": where a kit scanned with the phone's camera lands (see /activate).
 * Confirm goes on to Register with the code filled in, to pick the pet; "This isn't my kit"
 * opens Register empty, to scan or type the right one.
 */
export default function ConfirmKit() {
  const params = useLocalSearchParams<{ code?: string }>();
  const code = cleanKitCode(params.code);
  const api = useApi();
  const insets = useSafeAreaInsets();
  const check = useQuery({
    queryKey: ["kit-check", code],
    queryFn: () => api.post<KitCheck>("kits/check", { code }),
    enabled: Boolean(code),
  });

  const otherKit = () => router.replace("/register");
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

  if (!code) return <Problem message="We couldn't read a kit ID from that code." onOther={otherKit} onClose={close} />;
  if (check.isPending) return <Loading />;
  if (check.isError) return <LoadError message={errorMessage(check.error)} onRetry={() => check.refetch()} />;
  if (!check.data.ok) return <Problem message={check.data.message} onOther={otherKit} onClose={close} />;

  const kit = check.data;
  const name = `${SPECIES_LABEL[kit.species].noun} ${PANEL_LABEL[kit.panel]} Health Kit`;

  return (
    <LinearGradient colors={[colors.ink, colors.teal]} style={{ flex: 1, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 8, paddingHorizontal: 24 }}>
      {/* Light clock and battery over the dark screen. */}
      <Stack.Screen options={statusBar("light")} />
      <T weight="semibold" size={14} color="rgba(255,255,255,0.6)" style={{ letterSpacing: 1.4 }}>
        CONFIRM YOUR TEST KIT
      </T>
      <Display size={34} color="#FFFFFF" style={{ marginTop: 12 }}>
        {name}
      </Display>
      <T size={17} color="rgba(255,255,255,0.75)" style={{ marginTop: 8, letterSpacing: 0.5 }}>
        Kit ID {kit.code}
      </T>

      <View style={{ flex: 1, justifyContent: "center" }}>
        <KitImage species={kit.species} panel={kit.panel} style={{ alignSelf: "center", maxWidth: 360 }} />
      </View>

      <Button
        title="Confirm and continue"
        variant="white"
        icon={<ArrowRight size={20} color={colors.ink} />}
        onPress={() => router.replace({ pathname: "/register", params: { kit: kit.code } })}
      />
      <Pressable accessibilityRole="button" onPress={otherKit} hitSlop={8} style={({ pressed }) => ({ height: 52, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
        <T weight="semibold" size={16} color="#FFFFFF">
          This isn&apos;t my kit
        </T>
      </Pressable>
    </LinearGradient>
  );
}

function Problem({ message, onOther, onClose }: { message: string; onOther: () => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, justifyContent: "center", gap: 16, paddingHorizontal: 24, paddingBottom: insets.bottom + 16, backgroundColor: colors.canvas }}>
      <Display size={30}>We can&apos;t activate this kit</Display>
      <T size={18} color={colors.body}>
        {message}
      </T>
      <Button title="Enter a different kit" onPress={onOther} style={{ marginTop: 8 }} />
      <Button title="Go to my kits" variant="ghost" size="md" onPress={onClose} />
    </View>
  );
}
