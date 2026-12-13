import { View } from "react-native";
import { router } from "expo-router";
import { Bell, CircleHelp, Gift, LogOut, Package, ScanLine, ShoppingBag, Sparkles, UserRound, type LucideIcon } from "lucide-react-native";
import { T } from "@/components/ui";
import { PETS, planById } from "@/components/v2/data";
import { Avatar, Display, Eyebrow, List, MockGate, MockNote, Page, Row, SectionTitle, href, money, v2 } from "@/components/v2/ui";

function Icon({ Of }: { Of: LucideIcon }) {
  return (
    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(14,70,85,0.08)", alignItems: "center", justifyContent: "center" }}>
      <Of size={18} color={v2.teal} />
    </View>
  );
}

function Label({ title, sub }: { title: string; sub?: string }) {
  return (
    <>
      <T weight="semibold" size={15.5}>
        {title}
      </T>
      {sub ? (
        <T size={13.5} color={v2.body}>
          {sub}
        </T>
      ) : null}
    </>
  );
}

export default function V2Profile() {
  const plan = planById("complete");
  return (
    <MockGate>
      <Page tab="profile">
        <Eyebrow>Profile</Eyebrow>
        <Display size={44} style={{ marginTop: 6 }}>
          Eddie
        </Display>
        <T size={15} color={v2.body}>
          Member since Dec 2026
        </T>

        <SectionTitle style={{ marginTop: 28 }}>Pets</SectionTitle>
        <List>
          {PETS.map((p, i) => (
            <Row
              key={p.id}
              first={i === 0}
              onPress={() => router.replace(href(`?pet=${p.id}`))}
              icon={<Avatar pet={p} size={44} />}
              right={
                p.member ? (
                  <View style={{ borderRadius: 999, backgroundColor: v2.lilac, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <T weight="bold" size={12} style={{ lineHeight: 16 }}>
                      Member
                    </T>
                  </View>
                ) : (
                  <T weight="semibold" size={13.5} color={v2.teal}>
                    Join
                  </T>
                )
              }
            >
              <Label title={p.name} sub={`${p.breed} · ${p.age}`} />
            </Row>
          ))}
        </List>

        <SectionTitle style={{ marginTop: 28 }}>Account</SectionTitle>
        <List>
          <Row first to="/membership/manage" icon={<Icon Of={Sparkles} />}>
            <Label title="Membership" sub={`Kaia · ${plan.name} · ${money(plan.price)}/year`} />
          </Row>
          <Row icon={<Icon Of={Package} />}>
            <Label title="Orders" sub="Complete Health Kit · Delivered" />
          </Row>
          <Row to="/refer" icon={<Icon Of={Gift} />}>
            <Label title="Give 20%, get 20%" sub="1 reward ready to use" />
          </Row>
          <Row to="/register" icon={<Icon Of={ScanLine} />}>
            <Label title="Register a kit" sub="Scan the tube to link it to your pet" />
          </Row>
          <Row to="/shop" icon={<Icon Of={ShoppingBag} />}>
            <Label title="Shop tests" sub="Fecal, oral, respiratory or all three" />
          </Row>
        </List>

        <SectionTitle style={{ marginTop: 28 }}>Settings</SectionTitle>
        <List>
          <Row first to="/nudges" icon={<Icon Of={Bell} />}>
            <Label title="Notifications" sub="Results, reminders and streaks. Preview them" />
          </Row>
          <Row icon={<Icon Of={UserRound} />}>
            <Label title="My information" />
          </Row>
          <Row icon={<Icon Of={CircleHelp} />}>
            <Label title="Help" />
          </Row>
          <Row icon={<Icon Of={LogOut} />}>
            <Label title="Sign out" />
          </Row>
        </List>

        <MockNote>Mockup: Orders, My information, Help and Sign out aren't wired. Tap a pet to see Home for that pet.</MockNote>
      </Page>
    </MockGate>
  );
}
