import { useCallback, useState, type ReactNode } from "react";
import { ActivityIndicator, Linking, Pressable, View } from "react-native";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { router, useFocusEffect, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, ChevronRight, CircleHelp, LogOut, Pencil, Plus, ScanLine, ShoppingBag, Sparkles, UserRound, type LucideIcon } from "lucide-react-native";
import { MEMBERSHIP_PLAN_INFO, dollars } from "@petwealth/domain";
import { LoadError, T } from "@/components/ui";
import { errorMessage, keys, useApi, type V2Account } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { registerDevice, unregisterPush, usePushStatus } from "@/lib/push";
import { Avatar, Display, Eyebrow, Page, PageLoading, SectionTitle, go, softShadow, v2 } from "@/components/v2/ui";

const SUPPORT_EMAIL = "support@petwealth.com";
const DANGER = "#BE123C";

/** A white card of rows, split by hairlines. */
function List({ children }: { children: ReactNode }) {
  return <View style={{ borderRadius: 24, backgroundColor: "#FFFFFF", overflow: "hidden", ...softShadow }}>{children}</View>;
}

function Dot({ Icon, color = v2.teal, tint = "rgba(14,70,85,0.08)" }: { Icon: LucideIcon; color?: string; tint?: string }) {
  return (
    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: tint, alignItems: "center", justifyContent: "center" }}>
      <Icon size={18} color={color} />
    </View>
  );
}

function Row({ Icon, title, sub, onPress, first, danger, busy }: { Icon: LucideIcon; title: string; sub?: string; onPress: () => void; first?: boolean; danger?: boolean; busy?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sub ? `${title}. ${sub}` : title}
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 64,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: v2.line,
        backgroundColor: pressed ? "rgba(25,36,43,0.03)" : "transparent",
      })}
    >
      <Dot Icon={Icon} color={danger ? DANGER : v2.teal} tint={danger ? "rgba(190,18,60,0.08)" : undefined} />
      <View style={{ flex: 1 }}>
        <T weight="semibold" size={15.5} color={danger ? DANGER : v2.ink}>
          {title}
        </T>
        {sub ? (
          <T size={13.5} color={v2.body} style={{ lineHeight: 19 }}>
            {sub}
          </T>
        ) : null}
      </View>
      {busy ? <ActivityIndicator color={v2.body} /> : <ChevronRight size={20} color={v2.body} />}
    </Pressable>
  );
}

/**
 * Notifications: the phone's push permission only (there are no per-topic settings yet). Asks the
 * first time; after a no, the switch lives in the phone's Settings.
 */
function NotificationsRow() {
  const api = useApi();
  const { status, refresh } = usePushStatus();
  if (!status) return null;
  const on = status === "on";
  const onPress = async () => {
    if (status !== "ask") return void Linking.openSettings();
    const p = await Notifications.requestPermissionsAsync();
    await refresh();
    if (p.granted) await registerDevice((path, body) => api.post(path, body));
  };
  return <Row first Icon={on ? Bell : BellOff} title="Notifications" sub={on ? "On for kit updates and results" : status === "ask" ? "Off. Tap to turn on" : "Off. Turn on in Settings"} onPress={onPress} />;
}

/**
 * v2 Account: who is signed in, their pets (member badge), membership, kits and shop, and the
 * settings that already exist. Pets open today's pet screens until the v2 pet forms exist. Orders
 * and referrals have no back end yet, so they're left out.
 */
export default function V2AccountScreen() {
  const api = useApi();
  const { signOut } = useAuth();
  const queryClient = useQueryClient();
  const account = useQuery({ queryKey: keys.v2Account, queryFn: () => api.get<V2Account>("v2/account") });
  const [signingOut, setSigningOut] = useState(false);
  // Back from today's pet, profile or register screens, which don't know about this one.
  const { refetch } = account;
  useFocusEffect(useCallback(() => void refetch(), [refetch]));

  if (account.isPending) return <PageLoading />;
  if (account.isError) return <LoadError message={errorMessage(account.error)} onRetry={() => account.refetch()} />;

  const { owner, pets } = account.data;
  const name = [owner.firstName, owner.lastName].filter(Boolean).join(" ");
  const open = (to: string) => router.push(to as Href);

  async function onSignOut() {
    setSigningOut(true);
    await unregisterPush(api.post);
    await signOut();
    queryClient.clear();
  }

  return (
    <Page tab="account" refreshing={account.isRefetching} onRefresh={() => account.refetch()}>
      <Eyebrow>Account</Eyebrow>
      <Display size={44} style={{ marginTop: 6 }}>
        {owner.firstName || "Your account"}
      </Display>
      {name && owner.firstName !== name ? (
        <T size={15} color={v2.body} style={{ marginTop: 6 }}>
          {name}
        </T>
      ) : null}
      <T size={15} color={v2.body} style={name && owner.firstName !== name ? undefined : { marginTop: 6 }}>
        {owner.email}
      </T>

      <SectionTitle style={{ marginTop: 28 }}>Your pets</SectionTitle>
      <View style={{ gap: 12 }}>
        {pets.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={`${p.name}${p.membership ? ", member" : ""}. Edit`}
            onPress={() => open(`/pets/${p.id}`)}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 24, backgroundColor: "#FFFFFF", padding: 16, opacity: pressed ? 0.9 : 1, ...softShadow })}
          >
            <Avatar pet={p} size={56} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <T weight="bold" size={17} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {p.name}
                </T>
                {p.membership ? (
                  <View style={{ borderRadius: 999, backgroundColor: v2.lilac, paddingHorizontal: 8, paddingVertical: 2 }}>
                    <T weight="bold" size={11.5} style={{ lineHeight: 15 }}>
                      Member
                    </T>
                  </View>
                ) : null}
              </View>
              {p.details ? (
                <T size={13.5} color={v2.body} numberOfLines={2} style={{ lineHeight: 19 }}>
                  {p.details}
                </T>
              ) : null}
            </View>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(25,36,43,0.05)", alignItems: "center", justifyContent: "center" }}>
              <Pencil size={16} color={v2.teal} />
            </View>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => open("/pets/new")}
          style={({ pressed }) => ({ minHeight: 72, flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 24, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(25,36,43,0.2)", padding: 16, opacity: pressed ? 0.8 : 1 })}
        >
          <Dot Icon={Plus} />
          <T weight="semibold" size={15.5} color={v2.teal}>
            Add a pet
          </T>
        </Pressable>
      </View>

      <SectionTitle style={{ marginTop: 28 }}>Account</SectionTitle>
      <List>
        {pets.map((p, i) =>
          p.membership ? (
            <Row
              key={p.id}
              first={i === 0}
              Icon={Sparkles}
              title="Membership"
              sub={`${p.name} · ${MEMBERSHIP_PLAN_INFO[p.membership.plan].name} · ${dollars(MEMBERSHIP_PLAN_INFO[p.membership.plan].priceCents)}/year`}
              onPress={() => go(`/membership?pet=${p.id}`)}
            />
          ) : (
            <Row key={p.id} first={i === 0} Icon={Sparkles} title={`Add ${p.name} to a membership`} sub="Test twice a year and save" onPress={() => go(`/membership?pet=${p.id}`)} />
          ),
        )}
        <Row first={pets.length === 0} Icon={ScanLine} title="Register a kit" sub="Scan the tube to link it to your pet" onPress={() => open("/register")} />
        <Row Icon={ShoppingBag} title="Shop tests" sub="Fecal, oral, respiratory or all three" onPress={() => go("/shop")} />
      </List>

      <SectionTitle style={{ marginTop: 28 }}>Settings</SectionTitle>
      <List>
        <NotificationsRow />
        <Row first={false} Icon={UserRound} title="My information" sub="Name, email, phone and address" onPress={() => open("/my-information")} />
        <Row Icon={CircleHelp} title="Help" sub={SUPPORT_EMAIL} onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
        <Row Icon={LogOut} title="Sign out" danger busy={signingOut} onPress={onSignOut} />
      </List>
      <Pressable accessibilityRole="button" onPress={() => open("/delete-account")} style={{ marginTop: 16, alignSelf: "flex-start", paddingVertical: 8, paddingHorizontal: 4 }}>
        <T weight="medium" size={14} color={DANGER}>
          Delete account
        </T>
      </Pressable>
      <T size={12} color={v2.body} style={{ marginTop: 16, textAlign: "center" }}>
        Version {Constants.expoConfig?.version ?? "1.0.0"}
      </T>
    </Page>
  );
}
