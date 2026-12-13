import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeftRight, ArrowRight, CalendarClock, Check, Gift, Lock, Package, Plus, ScanLine } from "lucide-react-native";
import { T } from "@/components/ui";
import { LogCard } from "@/components/v2/log-form";
import { ALL_RESULTS, JOURNEY, KIT_WINDOW_DAYS, PENDING_KIT, kitWindow, MAX_PET_CHIPS, PANEL_NAME, PRODUCTS, accountPets, headline, petById, planById, membershipPerks, type Pet } from "@/components/v2/data";
import { PetPicker } from "@/components/v2/pet-picker";
import {
  PawpCard,
  TestPrice,
  ArrowDot,
  Button,
  Avatar,
  Card,
  Eyebrow,
  FindingsBar,
  MockGate,
  Page,
  PetPhoto,
  SectionTitle,
  StatusDot,
  TextLink,
  WORDMARK_WHITE,
  countsLine,
  go,
  href,
  money,
  packshot,
  softShadow,
  v2,
} from "@/components/v2/ui";
import { fonts } from "@/lib/theme";
import { statusBar } from "@/lib/status-bar";

export default function V2Home() {
  const { pet: petId } = useLocalSearchParams<{ pet?: string }>();
  const pet = petById(petId);
  const pets = accountPets(pet.id);
  const other = pets.find((p) => p.id !== pet.id)!;
  const latest = ALL_RESULTS().find((r) => r.petId === pet.id)!;
  const kitWaiting = pet.id === PENDING_KIT.petId;
  const kit = kitWindow();
  const plan = planById("complete");
  /** The first upcoming step of the membership year: the next test and when. */
  const nextTest = JOURNEY.steps.find((s) => s.state === "next")!;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const heroH = Math.max(340, Math.round(height * 0.42));

  return (
    <MockGate>
      <Stack.Screen options={statusBar("light")} />
      <Page tab="home" bleed>
        {/* Hero: the pet is the hero. */}
        <View style={{ height: heroH, backgroundColor: v2.ink, overflow: "hidden" }}>
          {pet.photo ? (
            <PetPhoto pet={pet} focusX="5%" />
          ) : (
            // No photo yet: a deep teal to ink wash, so the white name reads clearly.
            <LinearGradient
              colors={["#2C6A78", v2.teal, v2.ink]}
              locations={[0, 0.45, 1]}
              start={{ x: 1, y: 0 }}
              end={{ x: 0.2, y: 1 }}
              style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
            />
          )}
          <LinearGradient
            colors={["rgba(25,36,43,0.45)", "rgba(25,36,43,0)", "rgba(25,36,43,0.8)"]}
            locations={[0, 0.45, 1]}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          />
          <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: insets.top + 32, paddingBottom: 56 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Image source={WORDMARK_WHITE} style={{ width: 150, height: 24, flexShrink: 1 }} contentFit="contain" accessibilityLabel="Petwealth" />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                {pets.length > MAX_PET_CHIPS ? (
                  <PetPicker pets={pets} current={pet} base="/v2" tone="hero" />
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Switch to ${other.name}`}
                    onPress={() => router.replace(href(`?pet=${other.id}`))}
                    style={{
                      minHeight: 44,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      borderRadius: 999,
                      paddingLeft: 4,
                      paddingRight: 14,
                      paddingVertical: 4,
                      backgroundColor: "rgba(25,36,43,0.35)",
                      borderWidth: 1,
                      borderColor: "rgba(255,255,255,0.45)",
                    }}
                  >
                    <Avatar pet={other} size={34} />
                    <T weight="semibold" size={14.5} color="#FFFFFF">
                      {other.name}
                    </T>
                    <ArrowLeftRight size={16} color="#FFFFFF" />
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add a pet"
                  onPress={() => go("/pets/new")}
                  style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: "rgba(255,255,255,0.45)", alignItems: "center", justifyContent: "center" }}
                >
                  <Plus size={20} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
            <View style={{ marginTop: "auto" }}>
              <T weight="semibold" size={28} color="rgba(255,255,255,0.9)" style={{ alignSelf: "flex-start", lineHeight: 32, letterSpacing: -0.3, transform: [{ skewX: "-12deg" }] }}>
                {/* Sofia Pro ships no italic file, so the slant is drawn here (web synthesizes it). */}
                Long Live
              </T>
              <T accessibilityRole="header" size={72} color="#FFFFFF" style={{ fontFamily: fonts.display, lineHeight: 76, letterSpacing: -2.8 }}>
                {pet.name}
              </T>
              <T size={15.5} color="rgba(255,255,255,0.85)" style={{ marginTop: 4 }}>
                {pet.breed} · {pet.age} · {pet.weight}
              </T>
            </View>
          </View>
        </View>

        {/* Stone sheet over the hero */}
        <View style={{ marginTop: -32, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: v2.canvas, paddingHorizontal: 20, paddingTop: 20 }}>
          {/* Latest result */}
          <Card onPress={() => go(`/results/${latest.id}`)} label={`${PANEL_NAME[latest.panel]} result: ${headline(latest)}`}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <StatusDot result={latest} />
              <Eyebrow style={{ flex: 1 }}>
                {PANEL_NAME[latest.panel]} · {latest.date.replace(/, \d{4}$/, "")}
              </Eyebrow>
              <ArrowDot />
            </View>
            <T weight="bold" size={26} style={{ marginTop: 10, letterSpacing: -0.5, lineHeight: 32 }}>
              {headline(latest)}
            </T>
            <FindingsBar result={latest} style={{ marginTop: 16 }} />
            <T size={14.5} color={v2.body} style={{ marginTop: 12 }}>
              {countsLine(latest)}
            </T>
          </Card>

          {/* A kit waiting at home: nudge to collect it inside its 90-day window */}
          {kitWaiting ? (
            <Card onPress={() => go(`/kits/${PENDING_KIT.code}`)} label={`${pet.name}'s fecal kit is waiting. Collect the sample`} style={{ marginTop: 24 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
                  <Package size={20} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <T weight="bold" size={16}>
                    {`${pet.name}'s ${PANEL_NAME.fecal.toLowerCase()} kit is waiting`}
                  </T>
                  <T size={14} color={v2.body}>
                    {`Collect and send it within ${kit.left} days for the most accurate results.`}
                  </T>
                </View>
                <ArrowRight size={20} color={v2.body} />
              </View>
              <View style={{ marginTop: 16, height: 8, borderRadius: 4, backgroundColor: v2.line, overflow: "hidden" }}>
                <View style={{ width: `${(kit.day / KIT_WINDOW_DAYS) * 100}%`, height: "100%", borderRadius: 4, backgroundColor: v2.teal }} />
              </View>
              <View style={{ marginTop: 8, flexDirection: "row", justifyContent: "space-between" }}>
                <T size={13.5} color={v2.body}>{`Day ${kit.day} of ${KIT_WINDOW_DAYS}`}</T>
                <T weight="semibold" size={13.5}>
                  Collect the sample
                </T>
              </View>
            </Card>
          ) : null}

          {/* Got a kit in hand */}
          <Card onPress={() => go("/register")} label="Register a kit" style={{ marginTop: kitWaiting ? 16 : 24, flexDirection: "row", alignItems: "center", gap: 16 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
              <ScanLine size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <T weight="bold" size={16}>
                Got a kit? Register it
              </T>
              <T size={14} color={v2.body}>
                Scan the QR code on the tube to link it to your pet.
              </T>
            </View>
            <ArrowRight size={20} color={v2.body} />
          </Card>

          {/* Membership year, or the way in for a pet without one */}
          {pet.member ? (
            <Card onPress={() => go("/plan")} label={`Next scheduled test: ${nextTest.title}, ${nextTest.when}`} style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 16 }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "#F1EBFF", alignItems: "center", justifyContent: "center" }}>
                <CalendarClock size={20} color={v2.teal} />
              </View>
              <View style={{ flex: 1 }}>
                <Eyebrow>Next scheduled test</Eyebrow>
                <T weight="bold" size={16} style={{ marginTop: 2 }}>
                  {nextTest.title}
                </T>
                <T size={14} color={v2.body}>{`${nextTest.when} · included in ${pet.name}'s membership`}</T>
              </View>
              <ArrowRight size={20} color={v2.body} />
            </Card>
          ) : (
            <MembershipPreview pet={pet} price={plan.price} save={plan.save} />
          )}

          {/* Log: brushing, poop, gums and the rest */}
          <LogCard pet={pet} style={{ marginTop: 16 }} />

          {/* Refer */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refer a friend. Give $30, get $30. Share your link."
            onPress={() => go("/refer")}
            style={({ pressed }) => ({ marginTop: 16, overflow: "hidden", borderRadius: 28, backgroundColor: v2.lilac, padding: 24, opacity: pressed ? 0.92 : 1, ...softShadow })}
          >
            <View pointerEvents="none" style={{ position: "absolute", right: -16, top: -16, transform: [{ rotate: "12deg" }] }}>
              <Gift size={112} color="rgba(25,36,43,0.07)" strokeWidth={1.5} />
            </View>
            <Eyebrow style={{ color: "rgba(25,36,43,0.7)" }}>Refer a friend</Eyebrow>
            <T size={32} style={{ marginTop: 8, fontFamily: fonts.display, lineHeight: 34, letterSpacing: -0.5 }}>
              Give $30, get $30
            </T>
            <T size={15} color="rgba(25,36,43,0.8)" style={{ marginTop: 8, lineHeight: 22 }}>
              Your friend gets $30 off their first order. You get $30 off your next, for every friend who buys.
            </T>
            <View style={{ marginTop: 20, alignSelf: "flex-start", minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, backgroundColor: v2.ink, paddingHorizontal: 20 }}>
              <T weight="semibold" size={15.5} color="#FFFFFF">
                Share your link
              </T>
              <ArrowRight size={16} color="#FFFFFF" />
            </View>
          </Pressable>

          {/* One-off tests: a reason to buy again without joining */}
          <SectionTitle style={{ marginTop: 36 }} right={<TextLink to={`/shop?pet=${pet.id}`}>Shop all</TextLink>}>
            Test one area anytime
          </SectionTitle>
          {pet.member ? (
            <T size={14} color={v2.body} style={{ marginTop: -6, marginBottom: 10 }}>
              {`20% off every test with ${pet.name}'s membership.`}
            </T>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12, gap: 12 }}>
            {PRODUCTS.map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                onPress={() => go(`/shop/${p.id}?pet=${pet.id}`)}
                style={{ width: 156, borderRadius: 24, backgroundColor: "#FFFFFF", padding: 12, ...softShadow }}
              >
                <View style={{ aspectRatio: 4 / 3, borderRadius: 16, backgroundColor: v2.stone, padding: 8 }}>
                  <Image source={packshot(p.id, pet.species)} style={{ flex: 1 }} contentFit="contain" />
                </View>
                <T weight="bold" size={14.5} style={{ marginTop: 10, lineHeight: 18 }}>
                  {p.id === "complete" ? "Complete Health Kit" : PANEL_NAME[p.id]}
                </T>
                <TestPrice product={p} pet={pet} />
              </Pressable>
            ))}
          </ScrollView>

          {/* 24/7 vet */}
          <PawpCard style={{ marginTop: 32 }} />
        </View>
      </Page>
    </MockGate>
  );
}

type Step = { state: "done" | "now" | "next" | "locked"; title: string; when: string };

const KAIA_YEAR: Step[] = [
  { state: "done", title: "Complete Kit", when: "Dec 2026" },
  { state: "now", title: "Oral test", when: "Jun 2027" },
  { state: "next", title: "Renews", when: "Dec 2027" },
];

/** The membership year as three circles. "locked" is the non-member preview: lilac, with a lock. */
function YearTimeline({ steps = KAIA_YEAR }: { steps?: Step[] }) {
  return (
    <View style={{ flexDirection: "row" }}>
      <View style={{ position: "absolute", left: "16.6%", right: "16.6%", top: 20, height: 1, backgroundColor: "rgba(25,36,43,0.15)" }} />
      {steps.map((s) => (
        <View key={s.title} style={{ flex: 1, alignItems: "center" }}>
          {s.state === "done" ? (
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
              <Check size={20} color="#FFFFFF" strokeWidth={2.5} />
            </View>
          ) : s.state === "now" ? (
            <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 2.5, borderColor: v2.teal, backgroundColor: v2.canvas }} />
          ) : s.state === "locked" ? (
            <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderStyle: "dashed", borderColor: "#9C84E8", backgroundColor: "#F1EBFF", alignItems: "center", justifyContent: "center" }}>
              <Lock size={16} color="#5B3FA8" strokeWidth={2.25} />
            </View>
          ) : (
            <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderStyle: "dashed", borderColor: "rgba(25,36,43,0.3)", backgroundColor: v2.canvas }} />
          )}
          <T weight="semibold" size={15} style={{ marginTop: 8 }}>
            {s.title}
          </T>
          <T size={13.5} color={v2.body}>
            {s.when}
          </T>
        </View>
      ))}
    </View>
  );
}

/** For a pet without a membership: the same year, as a preview of what joining adds, then the perks and the way in. */
function MembershipPreview({ pet, price, save }: { pet: Pet; price: number; save: number }) {
  const perks = membershipPerks(pet);
  return (
    <View style={{ marginTop: 28 }}>
      <SectionTitle>{`${pet.name}'s year with membership`}</SectionTitle>
      <YearTimeline
        steps={[
          { state: "locked", title: "Complete Kit", when: "When you join" },
          { state: "locked", title: "Follow-up", when: "Month 6" },
          { state: "locked", title: "Renews", when: "Month 12" },
        ]}
      />
      <Card style={{ marginTop: 20 }}>
        <View style={{ gap: 16 }}>
          {perks.map((p) => (
            <View key={p.title} style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ marginTop: 2, width: 24, height: 24, borderRadius: 12, backgroundColor: v2.lilac, alignItems: "center", justifyContent: "center" }}>
                <Check size={14} color={v2.ink} strokeWidth={3} />
              </View>
              <View style={{ flex: 1 }}>
                <T weight="bold" size={15.5}>
                  {p.title}
                </T>
                <T size={14} color={v2.body} style={{ lineHeight: 21 }}>
                  {p.body}
                </T>
              </View>
            </View>
          ))}
        </View>
        <View style={{ marginTop: 20, borderTopWidth: 1, borderTopColor: v2.line, paddingTop: 16, flexDirection: "row", alignItems: "baseline", flexWrap: "wrap" }}>
          <T weight="bold" size={20}>
            {money(price)}
          </T>
          <T size={15}>{" a year · "}</T>
          <T weight="semibold" size={15} color="#155C36">{`save ${money(save)}`}</T>
        </View>
        <Button arrow style={{ marginTop: 16 }} onPress={() => go(`/membership?pet=${pet.id}`)}>
          {`Add ${pet.name} to membership`}
        </Button>
        <Pressable accessibilityRole="link" onPress={() => go(`/membership?pet=${pet.id}&plan=essentials`)} style={{ marginTop: 12, alignItems: "center", paddingVertical: 6 }}>
          <T weight="semibold" size={14.5} color={v2.teal}>
            Or test twice a year with Essentials
          </T>
        </Pressable>
      </Card>
    </View>
  );
}
