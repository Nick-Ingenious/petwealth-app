import { useEffect, useState, type ReactNode } from "react";
import { Linking, Pressable, Switch, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { Bell, BellOff, NotebookPen, Package, Pill, Syringe, type LucideIcon } from "lucide-react-native";
import { LOG_REMINDER_OPTIONS, type NotificationSettings } from "@petwealth/domain";
import { LoadError, T } from "@/components/ui";
import { errorMessage, keys, useApi, type V2Notifications } from "@/lib/api";
import { registerDevice, usePushStatus } from "@/lib/push";
import { usePullRefresh } from "@/lib/pull-refresh";
import { Back, Display, Eyebrow, Page, PageLoading, SectionTitle, go, softShadow, v2 } from "@/components/v2/ui";

/**
 * v2 Notifications: whether this phone allows notifications at all, then what we send. Mirrors the
 * portal's /v2/notifications and saves to the same settings (PUT v2/notifications), which the push
 * senders read.
 */

const petList = (names: string[]) => (!names.length ? "your pets" : names.length < 2 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

function List({ children }: { children: ReactNode }) {
  return <View style={{ borderRadius: 28, backgroundColor: "#FFFFFF", overflow: "hidden", ...softShadow }}>{children}</View>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: 32 }}>
      <SectionTitle>{title}</SectionTitle>
      <List>{children}</List>
    </View>
  );
}

function SettingRow({ Of, title, sub, on, onChange, disabled }: { Of: LucideIcon; title: string; sub: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 20, paddingVertical: 16 }}>
      <View style={{ marginTop: 2 }}>
        <Of size={20} color={v2.teal} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T weight="semibold" size={15.5}>
          {title}
        </T>
        <T size={13.5} color={v2.body} style={{ marginTop: 2, lineHeight: 20 }}>
          {sub}
        </T>
      </View>
      <Switch
        value={on}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={title}
        trackColor={{ true: v2.teal, false: "rgba(25,36,43,0.15)" }}
        ios_backgroundColor="rgba(25,36,43,0.15)"
      />
    </View>
  );
}

const Divider = () => <View style={{ height: 1, backgroundColor: v2.line }} />;

function DarkPill({ label, onPress, busy }: { label: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => ({ marginTop: 16, alignSelf: "flex-start", minHeight: 44, borderRadius: 999, backgroundColor: v2.ink, paddingHorizontal: 20, justifyContent: "center", opacity: pressed || busy ? 0.8 : 1 })}
    >
      <T weight="semibold" size={14.5} color="#FFFFFF">
        {label}
      </T>
    </Pressable>
  );
}

/** Whether this phone lets the app send notifications; the real switch lives in the phone's Settings. */
function DeviceCard() {
  const api = useApi();
  const { status, refresh } = usePushStatus();
  const [asking, setAsking] = useState(false);

  // Turned on in Settings after saying no at first: send this phone's token now, not next launch.
  useEffect(() => {
    if (status === "on") registerDevice((path, body) => api.post(path, body));
  }, [status, api]);

  if (!status) return null;
  const on = status === "on";
  const Icon = on ? Bell : BellOff;
  return (
    <View style={{ marginTop: 24, borderRadius: 28, padding: 20, backgroundColor: on ? "#FFFFFF" : v2.lilacSoft, ...softShadow }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
        <Icon size={20} color={v2.teal} style={{ marginTop: 2 }} />
        <View style={{ flex: 1 }}>
          <T weight="semibold" size={15.5}>
            {on ? "Notifications are on for this phone" : "Notifications are off for this phone"}
          </T>
          <T size={13.5} color={v2.body} style={{ marginTop: 2, lineHeight: 20 }}>
            {on ? "Choose below what we send." : "Nothing below reaches you until they're on. Shot reminders, kit updates and results still come by email."}
          </T>
        </View>
      </View>
      {status === "ask" ? (
        <DarkPill
          label="Turn on notifications"
          busy={asking}
          onPress={async () => {
            setAsking(true);
            try {
              await Notifications.requestPermissionsAsync();
              await refresh();
            } finally {
              setAsking(false);
            }
          }}
        />
      ) : null}
      {status === "off" ? <DarkPill label="Open Settings" onPress={() => Linking.openSettings()} /> : null}
      {on ? (
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openSettings()} style={{ marginTop: 10, marginLeft: 32, alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}>
          <T weight="semibold" size={14.5} color={v2.teal}>
            Change in Settings
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function V2NotificationsScreen() {
  const api = useApi();
  const qc = useQueryClient();
  const screen = useQuery({ queryKey: keys.v2Notifications, queryFn: () => api.get<V2Notifications>("v2/notifications") });
  const pull = usePullRefresh(() => screen.refetch());
  const [error, setError] = useState<string | null>(null);
  const [often, setOften] = useState<"daily" | "weekly">("daily");
  useEffect(() => {
    if (screen.data?.settings.logReminders === "weekly") setOften("weekly");
  }, [screen.data?.settings.logReminders]);

  /** Shows straight away; put back if saving fails. */
  const save = useMutation({
    mutationFn: (change: Partial<NotificationSettings>) => api.put<NotificationSettings>("v2/notifications", change),
    onMutate: (change) => {
      setError(null);
      const before = qc.getQueryData<V2Notifications>(keys.v2Notifications);
      qc.setQueryData<V2Notifications>(keys.v2Notifications, (d) => (d ? { ...d, settings: { ...d.settings, ...change } } : d));
      return { before };
    },
    onError: (e, _change, c) => {
      setError(errorMessage(e));
      if (c?.before) qc.setQueryData(keys.v2Notifications, c.before);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.v2Notifications }),
  });

  if (screen.isPending) return <PageLoading />;
  if (screen.isError) return <LoadError message={errorMessage(screen.error)} onRetry={() => screen.refetch()} />;

  const { settings, petNames, kitAtHome } = screen.data;
  const logOn = settings.logReminders !== "off";
  const when = LOG_REMINDER_OPTIONS.find((o) => o.id === (logOn ? settings.logReminders : often))!.when;

  return (
    <Page tab="account" {...pull}>
      <Back />
      <Eyebrow style={{ marginTop: 24 }}>Account</Eyebrow>
      <Display size={44} style={{ marginTop: 6 }} accessibilityRole="header">
        Notifications
      </Display>

      <DeviceCard />

      <Section title="Health log">
        <SettingRow
          Of={NotebookPen}
          title="Check-in reminders"
          sub={`A quick nudge to log anything new for ${petList(petNames)}: poop, gums, coughing or brushing.`}
          on={logOn}
          onChange={(next) => save.mutate({ logReminders: next ? often : "off" })}
        />
        {logOn ? (
          <>
            <Divider />
            <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20 }}>
              <T weight="semibold" size={13.5} color={v2.body}>
                How often
              </T>
              <View accessibilityRole="radiogroup" style={{ marginTop: 8, flexDirection: "row", gap: 8 }}>
                {LOG_REMINDER_OPTIONS.map((o) => {
                  const on = settings.logReminders === o.id;
                  return (
                    <Pressable
                      key={o.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      onPress={() => {
                        setOften(o.id);
                        if (!on) save.mutate({ logReminders: o.id });
                      }}
                      style={{ flex: 1, minHeight: 44, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: on ? v2.ink : "#FFFFFF", borderWidth: on ? 0 : 1, borderColor: "rgba(25,36,43,0.15)" }}
                    >
                      <T weight="semibold" size={14.5} color={on ? "#FFFFFF" : v2.ink}>
                        {o.label}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
              <T size={13.5} color={v2.body} style={{ marginTop: 10, lineHeight: 20 }}>
                {when}
              </T>
            </View>
          </>
        ) : null}
        <Divider />
        <SettingRow
          Of={Syringe}
          title="Shot reminders"
          sub="A notification and an email a month before the next shot you logged is due."
          on={settings.shotReminders}
          onChange={(next) => save.mutate({ shotReminders: next })}
        />
        <Divider />
        <SettingRow
          Of={Pill}
          title="Medicine reminders"
          sub="A notification when a medicine on a schedule is due, and an email too when doses are a week or more apart."
          on={settings.medicineReminders}
          onChange={(next) => save.mutate({ medicineReminders: next })}
        />
      </Section>

      <Section title="Test kits">
        <SettingRow
          Of={Package}
          title="Finish my kit"
          sub="Reminders to collect and send a kit that's waiting at home, until it's on its way to our lab."
          on={settings.kitReminders}
          onChange={(next) => save.mutate({ kitReminders: next })}
        />
        {kitAtHome ? (
          <>
            <Divider />
            <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20 }}>
              <T weight="bold" size={12.5} color={v2.body} style={{ letterSpacing: 1, textTransform: "uppercase" }}>
                Waiting at home
              </T>
              <T weight="bold" size={16} style={{ marginTop: 6 }}>
                {kitAtHome.petName ? `${kitAtHome.petName}'s ${kitAtHome.kitName}` : kitAtHome.kitName}
              </T>
              <DarkPill
                label={kitAtHome.next === "register" ? "Register the kit" : kitAtHome.next === "ship" ? "Send it to our lab" : "Collect the sample"}
                onPress={() => go(`/kits/${encodeURIComponent(kitAtHome.code)}`)}
              />
            </View>
          </>
        ) : null}
      </Section>

      <Section title="Everything else">
        <SettingRow
          Of={Bell}
          title="Kit and result updates"
          sub="When a sample is on its way, reaches our lab, and when results are ready to read."
          on={settings.kitUpdates}
          onChange={(next) => save.mutate({ kitUpdates: next })}
        />
      </Section>

      <T size={13.5} color={v2.body} style={{ marginTop: 16, lineHeight: 20 }}>
        Kit and result updates always come by email too.
      </T>
      {error ? (
        <T accessibilityRole="alert" size={14} color="#B42318" style={{ marginTop: 12 }}>
          {error}
        </T>
      ) : null}
    </Page>
  );
}
