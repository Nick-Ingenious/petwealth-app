import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { useAuth } from "@/lib/auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, X } from "lucide-react-native";
import Constants from "expo-constants";
import { Button, Screen, T } from "@/components/ui";
import { keys, useApi, type Home } from "@/lib/api";
import { unregisterPush } from "@/lib/push";
import { colors, fonts } from "@/lib/theme";
import { REVENUE_MOCKUPS } from "@/lib/mockups";

const SUPPORT_EMAIL = "support@petwealth.com";

/** The portal's account drawer, as a sheet: profile, pets, register, help, sign out, delete account. */
export default function AccountScreen() {
  const api = useApi();
  const { signOut } = useAuth();
  const queryClient = useQueryClient();
  const home = useQuery({ queryKey: keys.home, queryFn: () => api.get<Home>("home") });
  const [signingOut, setSigningOut] = useState(false);
  const name = home.data?.profile.firstName ?? null;
  const initial = (name ?? "").trim().slice(0, 1).toUpperCase();

  const go = (href: Href) => {
    router.back();
    router.push(href);
  };

  async function onSignOut() {
    setSigningOut(true);
    await unregisterPush(api.post);
    await signOut();
    queryClient.clear();
  }

  const Row = ({ label, onPress }: { label: string; onPress: () => void }) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ height: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 20, backgroundColor: "rgba(234,224,255,0.5)", paddingHorizontal: 20 }}
    >
      <T weight="semibold" size={16}>
        {label}
      </T>
      <ChevronRight size={20} color={colors.ink} />
    </Pressable>
  );

  return (
    <Screen
      background="#FBF8F4"
      header={
        <View style={{ height: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20 }}>
          <T weight="semibold" size={18}>
            Account
          </T>
          <Pressable accessibilityRole="button" accessibilityLabel="Close menu" hitSlop={10} onPress={() => router.back()} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <X size={24} color={colors.ink} />
          </Pressable>
        </View>
      }
    >
      <LinearGradient
        colors={["#E0E7FF", "#F3E8FF", "#FCE7F3"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ alignSelf: "center", marginTop: 16, width: 140, height: 140, borderRadius: 70, alignItems: "center", justifyContent: "center" }}
      >
        <T style={{ fontFamily: fonts.display, fontSize: 48, lineHeight: 56, color: colors.ink }}>{initial}</T>
      </LinearGradient>
      <T weight="semibold" size={20} style={{ marginTop: 12, textAlign: "center" }}>
        {name ?? "Your account"}
      </T>
      <View style={{ gap: 12, marginTop: 24 }}>
        <Row label="My Information" onPress={() => go("/my-information")} />
        <Row label="Manage Pets" onPress={() => go("/pets")} />
        <Row label="Register New Test Kit" onPress={() => go("/register")} />
        {REVENUE_MOCKUPS ? (
          <>
            <Row label="My Subscription" onPress={() => go("/subscription" as Href)} />
            <Row label="Refer a Friend: give 20%, get 20%" onPress={() => go("/refer" as Href)} />
          </>
        ) : null}
        <Row label="Help center" onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
      </View>
      <Button title="Sign out" variant="danger" onPress={onSignOut} loading={signingOut} style={{ marginTop: 24, borderRadius: 16, height: 48 }} />
      <Pressable accessibilityRole="button" onPress={() => go("/delete-account")} style={{ marginTop: 16, alignSelf: "center", padding: 8 }}>
        <T weight="medium" size={14} color={colors.danger}>
          Delete account
        </T>
      </Pressable>
      <T size={12} color={colors.faint} style={{ marginTop: 24, textAlign: "center" }}>
        Version {Constants.expoConfig?.version ?? "1.0.0"}
      </T>
    </Screen>
  );
}
