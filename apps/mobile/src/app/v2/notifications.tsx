import { useState, type ReactNode } from "react";
import { Pressable, Switch, View } from "react-native";
import { Bell, Gift, NotebookPen, Package, type LucideIcon } from "lucide-react-native";
import { T } from "@/components/ui";
import { KIT_WINDOW_DAYS, LOG_REMINDERS, PENDING_KIT, PETS, kitWindow, petById, type LogReminder } from "@/components/v2/data";
import { Back, Display, Eyebrow, List, MockGate, MockNote, Page, SectionTitle, go, v2 } from "@/components/v2/ui";

function SettingRow({ Of, title, sub, on, onChange, first }: { Of: LucideIcon; title: string; sub: string; on: boolean; onChange: (v: boolean) => void; first?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 20, paddingVertical: 16, borderTopWidth: first ? 0 : 1, borderTopColor: v2.line }}>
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
      <Switch value={on} onValueChange={onChange} accessibilityLabel={title} trackColor={{ true: v2.teal, false: "rgba(25,36,43,0.15)" }} ios_backgroundColor="rgba(25,36,43,0.15)" />
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: 32 }}>
      <SectionTitle>{title}</SectionTitle>
      <List>{children}</List>
    </View>
  );
}

/**
 * Notification settings, opened from Profile: health log check-ins (how often), a nudge to finish
 * a kit that has arrived but isn't back at the lab yet, and the notifications we already send.
 */
export default function V2Notifications() {
  const [logOn, setLogOn] = useState(true);
  const [often, setOften] = useState<LogReminder>("weekly");
  const [kitOn, setKitOn] = useState(true);
  const [resultsOn, setResultsOn] = useState(true);
  const [referOn, setReferOn] = useState(true);
  const names = PETS.map((p) => p.name).join(" and ");
  const kitPet = petById(PENDING_KIT.petId);
  const { day, left } = kitWindow();
  const [, m, d] = PENDING_KIT.delivered.split("-").map(Number);
  const delivered = `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m! - 1]} ${d}`;

  return (
    <MockGate>
      <Page tab="profile">
        <Back to="/profile" />
        <Eyebrow style={{ marginTop: 24 }}>Profile</Eyebrow>
        <Display size={44} style={{ marginTop: 6 }}>
          Notifications
        </Display>

        <Section title="Health log">
          <SettingRow first Of={NotebookPen} title="Check-in reminders" sub={`A quick nudge to log anything new for ${names}: poop, gums, coughing or brushing.`} on={logOn} onChange={setLogOn} />
          {logOn ? (
            <View style={{ borderTopWidth: 1, borderTopColor: v2.line, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20 }}>
              <T weight="semibold" size={13.5} color={v2.body}>
                How often
              </T>
              <View accessibilityRole="radiogroup" style={{ marginTop: 8, flexDirection: "row", gap: 8 }}>
                {LOG_REMINDERS.map((r) => {
                  const on = often === r.id;
                  return (
                    <Pressable
                      key={r.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      onPress={() => setOften(r.id)}
                      style={{ flex: 1, minHeight: 44, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: on ? v2.ink : "#FFFFFF", borderWidth: on ? 0 : 1, borderColor: v2.ringLine }}
                    >
                      <T weight="semibold" size={14.5} color={on ? "#FFFFFF" : v2.ink}>
                        {r.label}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
              <T size={13.5} color={v2.body} style={{ marginTop: 10 }}>
                {LOG_REMINDERS.find((r) => r.id === often)!.when}
              </T>
            </View>
          ) : null}
        </Section>

        <Section title="Test kits">
          <SettingRow first Of={Package} title="Finish my kit" sub="Reminders to collect and send a kit that's waiting at home, until it's on its way to the lab." on={kitOn} onChange={setKitOn} />
          <View style={{ borderTopWidth: 1, borderTopColor: v2.line, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20 }}>
            <T weight="bold" size={12.5} color={v2.body} style={{ letterSpacing: 1, textTransform: "uppercase" }}>
              Waiting at home
            </T>
            <T weight="bold" size={16} style={{ marginTop: 6 }}>
              {`${kitPet.name}'s ${PENDING_KIT.name}`}
            </T>
            <T size={13.5} color={v2.body}>{`Arrived ${delivered}`}</T>
            <View style={{ marginTop: 12, height: 8, borderRadius: 4, backgroundColor: v2.line, overflow: "hidden" }}>
              <View style={{ width: `${(day / KIT_WINDOW_DAYS) * 100}%`, height: "100%", borderRadius: 4, backgroundColor: v2.teal }} />
            </View>
            <View style={{ marginTop: 8, flexDirection: "row", justifyContent: "space-between" }}>
              <T size={13.5} color={v2.body}>{`Day ${day} of ${KIT_WINDOW_DAYS}`}</T>
              <T weight="semibold" size={13.5}>{`${left} days left`}</T>
            </View>
            <T size={14} color={v2.body} style={{ marginTop: 12, lineHeight: 21 }}>
              {`Your kit is made for results from a sample collected and sent within ${KIT_WINDOW_DAYS} days of it arriving.`}
            </T>
            <Pressable
              accessibilityRole="button"
              onPress={() => go(`/kits/${PENDING_KIT.code}`)}
              style={{ marginTop: 16, alignSelf: "flex-start", minHeight: 44, borderRadius: 999, backgroundColor: v2.ink, paddingHorizontal: 20, justifyContent: "center" }}
            >
              <T weight="semibold" size={14.5} color="#FFFFFF">
                Collect the sample
              </T>
            </Pressable>
          </View>
        </Section>

        <Section title="Everything else">
          <SettingRow first Of={Bell} title="Results are in" sub="As soon as a report is ready to read." on={resultsOn} onChange={setResultsOn} />
          <SettingRow Of={Gift} title="Referral rewards" sub="When a friend joins with your link and $30 off is yours." on={referOn} onChange={setReferOn} />
        </Section>

        <Pressable accessibilityRole="link" onPress={() => go("/nudges")} style={{ marginTop: 20, minHeight: 44, justifyContent: "center" }}>
          <T weight="semibold" size={14.5} color={v2.teal}>
            See what these look like on your phone
          </T>
        </Pressable>

        <MockNote>
          {"Mockup: settings aren't saved. The test kits section only shows while a kit is waiting at home; the kit and its dates are sample data."}
        </MockNote>
      </Page>
    </MockGate>
  );
}
