import { useState } from "react";
import { Pressable, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { CreditCard, PartyPopper, Repeat, XCircle } from "lucide-react-native";
import { T } from "@/components/ui";
import { PANEL_NAME, PLANS, petById, planById, type Panel } from "@/components/v2/data";
import { Back, Card, CheckCircle, DarkCard, Display, Eyebrow, List, MockGate, MockNote, Page, Row, SectionTitle, money, v2 } from "@/components/v2/ui";

const FOLLOW_UPS: Panel[] = ["fecal", "oral", "respiratory"];

export default function V2MembershipManage() {
  const params = useLocalSearchParams<{ welcome?: string; plan?: string; pet?: string }>();
  const welcome = params.welcome === "1";
  const pet = petById(params.pet);
  const plan = planById(params.plan);
  const other = PLANS.find((p) => p.id !== plan.id)!;
  const [followUp, setFollowUp] = useState<Panel>("oral");

  const items = plan.year.map((s, i) => ({
    ...s,
    state: i === 0 ? (welcome ? "Ships this week" : "Done · Dec 6, 2026") : i === 1 ? `${PANEL_NAME[followUp]} test · Jun 2027` : "Active",
    done: i === 0 && !welcome,
  }));

  return (
    <MockGate>
      <Page>
        <Back to="/profile" />

        {welcome ? (
          <DarkCard style={{ marginTop: 20 }}>
            <PartyPopper size={28} color={v2.lilac} />
            <T weight="bold" size={22} color="#FFFFFF" style={{ marginTop: 10, lineHeight: 28 }}>
              {`Welcome to ${plan.name}. ${pet.name}'s year starts now.`}
            </T>
            <T size={14.5} color={v2.white80} style={{ marginTop: 6, lineHeight: 22 }}>
              {`Your ${items[0]!.title} ships this week. We'll remind you when ${pet.pron} follow-up test is due.`}
            </T>
          </DarkCard>
        ) : null}

        <Eyebrow style={{ marginTop: 24 }}>{`${pet.name}'s membership`}</Eyebrow>
        <Display size={40} style={{ marginTop: 6 }}>
          {plan.name}
        </Display>
        <T size={15} color={v2.body}>
          {`${money(plan.price)} per year · Renews ${welcome ? "Dec 12, 2027" : "Dec 6, 2027"}`}
        </T>

        {/* Year progress */}
        <Card style={{ marginTop: 20 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <T weight="semibold" size={15}>
              Month 1 of 12
            </T>
            <T size={14} color={v2.body}>
              Year 1
            </T>
          </View>
          <View style={{ marginTop: 10, height: 8, borderRadius: 4, backgroundColor: "rgba(25,36,43,0.08)", overflow: "hidden" }}>
            <View style={{ width: `${(1 / 12) * 100}%`, height: 8, borderRadius: 4, backgroundColor: v2.teal }} />
          </View>
        </Card>

        <SectionTitle style={{ marginTop: 28 }}>Included this year</SectionTitle>
        <List>
          {items.map((s, i) => (
            <Row key={s.when} first={i === 0} icon={<CheckCircle done={s.done} />}>
              <Eyebrow>{s.when}</Eyebrow>
              <T weight="semibold" size={15.5}>
                {s.title}
              </T>
              <T size={13.5} color={v2.body}>
                {s.state}
              </T>
            </Row>
          ))}
        </List>

        <SectionTitle style={{ marginTop: 28 }}>Your month 6 test</SectionTitle>
        <T size={14.5} color={v2.body} style={{ marginTop: -4, marginBottom: 12, lineHeight: 21 }}>
          {"Pick the area to recheck. You can change it until it ships in June."}
        </T>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {FOLLOW_UPS.map((p) => {
            const on = p === followUp;
            return (
              <Pressable
                key={p}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => setFollowUp(p)}
                style={{ flex: 1, alignItems: "center", borderRadius: 18, paddingVertical: 14, backgroundColor: on ? v2.teal : "#FFFFFF", borderWidth: on ? 0 : 1, borderColor: v2.ringLine }}
              >
                <T weight="semibold" size={15} color={on ? "#FFFFFF" : v2.ink}>
                  {PANEL_NAME[p]}
                </T>
              </Pressable>
            );
          })}
        </View>

        <SectionTitle style={{ marginTop: 28 }}>Billing</SectionTitle>
        <List>
          <Row first icon={<CreditCard size={20} color={v2.teal} />} right={<T size={13.5} color={v2.teal} weight="semibold">Update</T>}>
            <T weight="semibold" size={15.5}>
              Visa ending 4242
            </T>
            <T size={13.5} color={v2.body}>
              Sample card, nothing is charged
            </T>
          </Row>
          <Row to={`/membership?pet=${pet.id}&plan=${other.id}`} icon={<Repeat size={20} color={v2.teal} />}>
            <T weight="semibold" size={15.5}>
              {`Switch to ${other.name}`}
            </T>
            <T size={13.5} color={v2.body}>
              {`${money(other.price)} per year · ${other.summary.toLowerCase()}`}
            </T>
          </Row>
          <Row icon={<XCircle size={20} color={v2.body} />}>
            <T weight="semibold" size={15.5}>
              Cancel membership
            </T>
          </Row>
        </List>

        <MockNote>Mockup: billing, switching and cancelling aren't wired. The renewal date and card are sample data.</MockNote>
      </Page>
    </MockGate>
  );
}
