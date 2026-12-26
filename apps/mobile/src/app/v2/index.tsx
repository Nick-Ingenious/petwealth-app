import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeftRight, ArrowRight, BadgeCheck, Gift, Package, Plus } from "lucide-react-native";
import { REFERRAL_HEADLINE, REFERRAL_REWARD_CENTS, COMPLETE_KIT_SAVE_CENTS, MEMBERSHIP_PLAN_INFO, PANEL_LABEL, aKit, dollars, longDate, monthYear, V2_LAB_FOOTNOTE, V2_MAX_PET_CHIPS, V2_PANEL_NAME, v2Counts, v2Date, v2Headline, v2PetStatus } from "@petwealth/domain";
import { LoadError, T } from "@/components/ui";
import { errorMessage, keys, useApi, type V2Home, type V2Membership, type V2Pet, type V2PetLog, type V2ShopItem } from "@/lib/api";
import { KIT_IMAGES } from "@/components/v2/kit-images";
import { useOpenPendingKit } from "@/lib/pending-kit";
import { usePullRefresh } from "@/lib/pull-refresh";
import { LogCard } from "@/components/v2/log-card";
import { PetPicker } from "@/components/v2/pet-picker";
import {
  Avatar,
  Card,
  Display,
  Eyebrow,
  FindingsBar,
  HeroBackdrop,
  NextPill,
  Page,
  PageLoading,
  PawpCard,
  RegisterCard,
  RowCard,
  SectionTitle,
  ShopCard,
  StatusDot,
  go,
  resultColor,
  softShadow,
  v2,
} from "@/components/v2/ui";

const WORDMARK = require("../../../assets/home/wordmark-white.png");

export default function V2HomeScreen() {
  const api = useApi();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const params = useLocalSearchParams<{ pet?: string }>();
  const home = useQuery({ queryKey: keys.v2Home, queryFn: () => api.get<V2Home>("v2/home") });
  const mine = useQuery({ queryKey: keys.v2Memberships, queryFn: () => api.get<{ memberships: V2Membership[] }>("v2/memberships") });
  const pull = usePullRefresh(() => Promise.all([home.refetch(), mine.refetch()]));
  // A kit scanned with the phone's camera (see /activate): confirm it now that they're in.
  useOpenPendingKit();

  if (home.isPending) return <PageLoading />;
  if (home.isError) return <LoadError message={errorMessage(home.error)} onRetry={() => home.refetch()} />;

  const { pets, results, kitsAtHome } = home.data;
  // With no pet chosen, open on the pet with the newest result or a kit waiting.
  const busiest = results[0]?.petId ?? kitsAtHome[0]?.petId;
  const pet = pets.find((p) => p.id === params.pet) ?? pets.find((p) => p.id === busiest) ?? pets[0];

  if (!pet) {
    return (
      <Page tab="home">
        <Display size={44}>Welcome to Petwealth</Display>
        <T size={15.5} color={v2.body} style={{ marginTop: 12, lineHeight: 23 }}>
          Add your pet, then register the kit that came in the mail.
        </T>
        <View style={{ marginTop: 24, gap: 12 }}>
          <NextPill onPress={() => router.push("/pets/new")}>Add your pet</NextPill>
          <RegisterCard />
        </View>
      </Page>
    );
  }

  const i = pets.indexOf(pet);
  const next = pets.length > 1 ? pets[(i + 1) % pets.length]! : null;
  // The result with findings if there is one, so a newer clear test on another panel doesn't hide it.
  const latest = v2PetStatus(results, pet.id).result;
  const waiting = kitsAtHome.find((k) => k.petId === pet.id) ?? null;
  const membership = mine.data?.memberships.find((m) => m.petId === pet.id && m.state === "active") ?? null;
  const show = (id: string) => router.setParams({ pet: id });
  const heroHeight = Math.max(340, Math.round(height * 0.42));

  return (
    <Page tab="home" bleed refreshing={pull.refreshing} onRefresh={pull.onRefresh}>
      {/* Hero: the pet is the hero. */}
      <View style={{ height: heroHeight + insets.top, overflow: "hidden", backgroundColor: v2.ink }}>
        <HeroBackdrop pet={pet} />
        <LinearGradient colors={["rgba(25,36,43,0.45)", "rgba(25,36,43,0)", "rgba(25,36,43,0.8)"]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
        <View style={{ flex: 1, paddingTop: insets.top + 36, paddingHorizontal: 20, paddingBottom: 56 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
            <Image source={WORDMARK} style={{ width: 132, height: 22, marginTop: 11, flexShrink: 1 }} contentFit="contain" accessibilityLabel="Petwealth" />
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              {pets.length > V2_MAX_PET_CHIPS ? (
                <PetPicker pets={pets} current={pet} onSelect={(p) => show(p.id)} tone="hero" />
              ) : next ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Switch to ${next.name}`}
                  onPress={() => show(next.id)}
                  style={{ minHeight: 44, maxWidth: 160, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, backgroundColor: "rgba(25,36,43,0.35)", borderWidth: 1, borderColor: "rgba(255,255,255,0.45)", paddingVertical: 4, paddingLeft: 4, paddingRight: 14 }}
                >
                  <Avatar pet={next} size={34} />
                  <T weight="semibold" size={14.5} color="#FFFFFF" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {next.name}
                  </T>
                  <ArrowLeftRight size={16} color="#FFFFFF" />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add Pet"
                onPress={() => router.push("/pets/new")}
                style={{ alignItems: "center", gap: 4 }}
              >
                <View style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: "rgba(255,255,255,0.45)", alignItems: "center", justifyContent: "center" }}>
                  <Plus size={20} color="#FFFFFF" />
                </View>
                <T weight="semibold" size={12.5} color="#FFFFFF" numberOfLines={1}>
                  Add Pet
                </T>
              </Pressable>
            </View>
          </View>
          <View style={{ marginTop: "auto" }}>
            <T weight="semibold" size={28} color="rgba(255,255,255,0.9)" style={{ fontStyle: "italic", lineHeight: 32 }}>
              Long Live
            </T>
            <Display size={pet.name.length > 9 ? 52 : 68} color="#FFFFFF" style={{ letterSpacing: -2.4 }} adjustsFontSizeToFit numberOfLines={2}>
              {pet.name}
            </Display>
            {pet.details ? (
              <T size={15.5} color="rgba(255,255,255,0.85)" style={{ marginTop: 8 }}>
                {pet.details}
              </T>
            ) : null}
            {membership ? (
              <View style={{ marginTop: 12, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, backgroundColor: v2.lilac, paddingHorizontal: 12, paddingVertical: 4 }}>
                <BadgeCheck size={16} color={v2.ink} />
                <T weight="bold" size={13}>{`${MEMBERSHIP_PLAN_INFO[membership.plan].name} member`}</T>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      <View style={{ marginTop: -32, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: v2.canvas, paddingHorizontal: 20, paddingTop: 20, gap: 16 }}>
        {/* Latest result */}
        {latest ? (
          <Card onPress={() => go(latest.status === "ready" ? `/results/${encodeURIComponent(latest.kitCode)}` : `/kits/${encodeURIComponent(latest.kitCode)}`)} label={`${V2_PANEL_NAME[latest.panel]} result. ${v2Headline(latest)}`}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <StatusDot color={resultColor(latest)} />
              <Eyebrow style={{ flex: 1 }}>
                {V2_PANEL_NAME[latest.panel]} · {v2Date(latest.date, false)}
              </Eyebrow>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
                <ArrowRight size={16} color="#FFFFFF" />
              </View>
            </View>
            <T weight="bold" size={26} style={{ marginTop: 12, letterSpacing: -0.5, lineHeight: 32 }}>
              {v2Headline(latest)}
            </T>
            <FindingsBar result={latest} style={{ marginTop: 16 }} />
            <T size={14.5} color={v2.body} style={{ marginTop: 12 }}>
              {v2Counts(latest)}
            </T>
            {latest.status === "processing" ? (
              <T size={12.5} color={v2.body} style={{ marginTop: 8 }}>
                {V2_LAB_FOOTNOTE}
              </T>
            ) : null}
          </Card>
        ) : (
          <Card>
            <Eyebrow>No results yet</Eyebrow>
            <T weight="bold" size={22} style={{ marginTop: 8, lineHeight: 28 }}>
              {pet.name}&apos;s first results will show up here
            </T>
            <T size={14.5} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
              Results usually take 24 to 48 hours.*
            </T>
            <T size={12.5} color={v2.body} style={{ marginTop: 12 }}>
              {V2_LAB_FOOTNOTE}
            </T>
          </Card>
        )}

        {waiting ? (
          <RowCard
            Icon={Package}
            title={`${pet.name}'s ${V2_PANEL_NAME[waiting.panel].toLowerCase()} kit is waiting`}
            body={waiting.next === "ship" ? "Pack the mailer and ship it to the lab." : waiting.next === "register" ? "Finish registering it to see the steps." : "Collect the sample when you're ready."}
            onPress={() => go(`/kits/${encodeURIComponent(waiting.code)}`)}
          />
        ) : null}
        <HomeLog petId={pet.id} petName={pet.name} />
        {membership ? (
          <Card onPress={() => go(`/membership/manage?pet=${pet.id}`)} label={`Manage ${pet.name}'s membership`}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Eyebrow>{`${MEMBERSHIP_PLAN_INFO[membership.plan].name} membership`}</Eyebrow>
                <T weight="bold" size={17} style={{ marginTop: 8, lineHeight: 23 }}>
                  {membership.month6Sent ? `${pet.name}'s month 6 ${membership.month6Panel} kit is on its way` : `Next: ${aKit(membership.month6Panel)} in ${monthYear(membership.month6At)}`}
                </T>
                <T size={14} color={v2.body} style={{ marginTop: 4 }}>{`Renews ${longDate(membership.renewsAt)}`}</T>
              </View>
              <ArrowRight size={20} color={v2.body} />
            </View>
          </Card>
        ) : mine.isSuccess ? (
          <RowCard Icon={BadgeCheck} title="Make it a membership" body={`Test ${pet.name} twice a year and save up to ${dollars(MEMBERSHIP_PLAN_INFO.complete.saveCents)}.`} onPress={() => go(`/membership?pet=${pet.id}`)} />
        ) : null}
        <RegisterCard />
        <HomeShop pet={pet} />
        <View style={{ marginTop: 8 }}>
          <RowCard Icon={Gift} title={REFERRAL_HEADLINE} body={`Share your code. You get ${dollars(REFERRAL_REWARD_CENTS)} when a friend's first order ships.`} onPress={() => go("/refer")} />
        </View>
        <PawpCard style={{ marginTop: 8 }} />
      </View>
    </Page>
  );
}

/**
 * "Test one area anytime": the one-off kits for this pet's species as a row of cards, each opening
 * the Shop. Like the log, it waits for its own read; until then (or if the shop is down) it's the
 * plain "Test something new" card.
 */
function HomeShop({ pet }: { pet: Pick<V2Pet, "id" | "species"> }) {
  const api = useApi();
  const shop = useQuery({ queryKey: keys.v2Shop(pet.species), queryFn: () => api.get<{ items: V2ShopItem[] }>(`v2/shop?species=${pet.species}`) });
  const items = shop.data?.items ?? [];
  if (!items.length) return <ShopCard pet={pet.id} />;
  return (
    <View style={{ marginTop: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
        <SectionTitle>Test one area anytime</SectionTitle>
        <Pressable accessibilityRole="link" hitSlop={12} onPress={() => go(`/shop?pet=${pet.id}`)}>
          <T weight="semibold" size={14} color={v2.teal}>
            Shop all
          </T>
        </Pressable>
      </View>
      <T size={14} color={v2.body} style={{ marginTop: -6, marginBottom: 12 }}>
        One kit at a time, no membership needed.
      </T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12, gap: 12 }}>
        {items.map((it) => {
          const name = it.testType === "complete" ? "Complete Health Kit" : `${PANEL_LABEL[it.testType]} Health Kit`;
          return (
            <Pressable
              key={it.testType}
              accessibilityRole="link"
              accessibilityLabel={`${name}, ${dollars(it.priceCents)}`}
              onPress={() => go(`/shop?pet=${pet.id}`)}
              style={{ width: 156, borderRadius: 24, backgroundColor: "#FFFFFF", padding: 12, ...softShadow }}
            >
              <View style={{ aspectRatio: 4 / 3, borderRadius: 16, backgroundColor: "#EFE7DC", padding: 8 }}>
                <Image source={KIT_IMAGES[`${pet.species}-${it.testType}`]} style={{ flex: 1 }} contentFit="contain" accessibilityIgnoresInvertColors />
              </View>
              <T weight="bold" size={14.5} style={{ marginTop: 10, lineHeight: 18 }}>
                {name}
              </T>
              <T size={14} color={v2.body} style={{ marginTop: 2 }}>
                {dollars(it.priceCents)}
              </T>
              {it.testType === "complete" ? (
                <T weight="semibold" size={12.5} color={v2.teal} style={{ marginTop: 2 }}>{`Save ${dollars(COMPLETE_KIT_SAVE_CENTS)}`}</T>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** "Log for Kaia", the same card as on Plan. It waits quietly for its own read; Home never blocks on it. */
function HomeLog({ petId, petName }: { petId: string; petName: string }) {
  const api = useApi();
  const log = useQuery({ queryKey: keys.v2PetLog(petId), queryFn: () => api.get<V2PetLog>(`v2/plan/${petId}/log`) });
  return log.data ? <LogCard log={log.data} petName={petName} /> : null;
}
