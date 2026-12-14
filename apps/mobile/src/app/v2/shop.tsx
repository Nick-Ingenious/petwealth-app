import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react-native";
import { COMPLETE_KIT_SAVE_CENTS, MEMBERSHIP_PLAN_INFO, dollars, productBlurb, productName, productStat, type Species, type TestType } from "@petwealth/domain";
import { LoadError, T } from "@/components/ui";
import { errorMessage, keys, useApi, type V2Home, type V2Membership, type V2ShopItem } from "@/lib/api";
import { Avatar, Back, Display, Eyebrow, Page, PageLoading, darkGradient, go, openCheckout, softShadow, v2 } from "@/components/v2/ui";

const IMAGES: Record<`${Species}-${TestType}`, number> = {
  "dog-fecal": require("../../../assets/kits/dog-fecal.webp"),
  "dog-oral": require("../../../assets/kits/dog-oral.webp"),
  "dog-respiratory": require("../../../assets/kits/dog-respiratory.webp"),
  "dog-complete": require("../../../assets/home/explore-box.png"),
  "cat-fecal": require("../../../assets/kits/cat-fecal.webp"),
  "cat-oral": require("../../../assets/kits/cat-oral.webp"),
  "cat-respiratory": require("../../../assets/kits/cat-respiratory.webp"),
  "cat-complete": require("../../../assets/home/explore-box.png"),
};

/** One-off kits (the Complete Health Kit first), checked out on the store. */
export default function V2ShopScreen() {
  const api = useApi();
  const params = useLocalSearchParams<{ pet?: string; species?: string }>();
  const home = useQuery({ queryKey: keys.v2Home, queryFn: () => api.get<V2Home>("v2/home") });
  const mine = useQuery({ queryKey: keys.v2Memberships, queryFn: () => api.get<{ memberships: V2Membership[] }>("v2/memberships") });
  const pets = home.data?.pets ?? [];
  const pet = pets.find((p) => p.id === params.pet) ?? (params.species ? undefined : pets[0]);
  const species: Species = pet?.species ?? (params.species === "cat" ? "cat" : "dog");
  const shop = useQuery({ queryKey: keys.v2Shop(species), queryFn: () => api.get<{ items: V2ShopItem[] }>(`v2/shop?species=${species}`), enabled: home.isSuccess });
  const [opening, setOpening] = useState<string | null>(null);

  if (home.isPending || shop.isPending) return <PageLoading />;
  if (home.isError) return <LoadError message={errorMessage(home.error)} onRetry={() => home.refetch()} />;
  if (shop.isError) return <LoadError message={errorMessage(shop.error)} onRetry={() => shop.refetch()} />;

  const member = pet ? (mine.data?.memberships ?? []).some((m) => m.petId === pet.id && m.state === "active") : false;
  const buy = async (item: V2ShopItem) => {
    setOpening(item.testType);
    try {
      await openCheckout(item.checkoutUrl);
    } finally {
      setOpening(null);
    }
  };
  const chip = (on: boolean) => ({ minHeight: 44, flexDirection: "row" as const, alignItems: "center" as const, gap: 8, borderRadius: 999, paddingVertical: 4, paddingLeft: 4, paddingRight: 16, backgroundColor: on ? v2.teal : "#FFFFFF", ...(on ? {} : softShadow) });

  return (
    <Page refreshing={shop.isRefetching} onRefresh={() => shop.refetch()}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Back to={pet ? `?pet=${pet.id}` : ""} />
        <Eyebrow style={{ flex: 1 }}>Shop tests</Eyebrow>
      </View>
      <Display size={40} style={{ marginTop: 24 }}>
        Test something new
      </Display>
      <T size={15.5} color={v2.body} style={{ marginTop: 12, lineHeight: 23 }}>
        One kit at a time, no membership needed. Free shipping, with a prepaid return label.
      </T>

      {/* Who it's for: picks the dog or cat kit. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 24, marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingVertical: 4 }}>
        {pets.length > 0
          ? pets.map((p) => {
              const on = p.id === pet?.id;
              return (
                <Pressable key={p.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => router.setParams({ pet: p.id, species: undefined })} style={chip(on)}>
                  <Avatar pet={p} size={36} />
                  <T weight="semibold" size={15} color={on ? "#FFFFFF" : v2.ink}>
                    {p.name}
                  </T>
                </Pressable>
              );
            })
          : (["dog", "cat"] as const).map((s) => {
              const on = s === species;
              return (
                <Pressable key={s} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => router.setParams({ species: s })} style={[chip(on), { paddingLeft: 20, paddingRight: 20 }]}>
                  <T weight="semibold" size={15} color={on ? "#FFFFFF" : v2.ink}>
                    {s === "dog" ? "Dog" : "Cat"}
                  </T>
                </Pressable>
              );
            })}
      </ScrollView>

      {shop.data.items.length === 0 ? (
        <View style={{ marginTop: 24, borderRadius: 24, backgroundColor: "#FFFFFF", padding: 20 }}>
          <T size={15} color={v2.body}>
            The shop isn&apos;t available right now. Please try again soon.
          </T>
        </View>
      ) : (
        <View style={{ marginTop: 24, gap: 16 }}>
          {shop.data.items.map((it) => (
            <View key={it.testType} style={{ overflow: "hidden", borderRadius: 28, backgroundColor: "#FFFFFF", ...softShadow }}>
              <View style={{ aspectRatio: 4 / 3, backgroundColor: "#EFE7DC" }}>
                <Image source={IMAGES[`${species}-${it.testType}`]} style={{ flex: 1, margin: 16 }} contentFit="contain" accessibilityIgnoresInvertColors />
                {it.testType === "complete" ? (
                  <View style={{ position: "absolute", left: 16, top: 16, borderRadius: 999, backgroundColor: v2.lilac, paddingHorizontal: 12, paddingVertical: 4 }}>
                    <T weight="bold" size={13}>{`Save ${dollars(COMPLETE_KIT_SAVE_CENTS)}`}</T>
                  </View>
                ) : null}
              </View>
              <View style={{ padding: 20 }}>
                <Eyebrow>{productStat(species, it.testType)}</Eyebrow>
                <T weight="bold" size={19} style={{ marginTop: 4 }}>
                  {productName(species, it.testType)}
                </T>
                <T size={14} color={v2.body} style={{ marginTop: 4, lineHeight: 20 }}>
                  {productBlurb(species, it.testType)}
                </T>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ busy: opening === it.testType }}
                  disabled={opening !== null}
                  onPress={() => void buy(it)}
                  style={({ pressed }) => ({ marginTop: 16, minHeight: 56, alignItems: "center", justifyContent: "center", borderRadius: 999, backgroundColor: v2.teal, opacity: pressed || opening === it.testType ? 0.85 : 1 })}
                >
                  <T weight="semibold" size={16} color="#FFFFFF">{`Buy for ${dollars(it.priceCents)}`}</T>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}
      <T size={12.5} color={v2.body} style={{ marginTop: 12, textAlign: "center" }}>
        You&apos;ll check out securely on petwealth.com.
      </T>

      {pet && !member ? (
        <Pressable accessibilityRole="link" onPress={() => go(`/membership?pet=${pet.id}`)} style={{ marginTop: 32, overflow: "hidden", borderRadius: 28 }}>
          <LinearGradient colors={[...darkGradient]} style={{ flexDirection: "row", alignItems: "center", gap: 16, padding: 24 }}>
            <View style={{ flex: 1 }}>
              <Eyebrow light>Membership</Eyebrow>
              <T weight="bold" size={20} color="#FFFFFF" style={{ marginTop: 4, lineHeight: 25 }}>
                {`Test ${pet.name} twice a year and save`}
              </T>
              <T size={14} color="rgba(255,255,255,0.8)" style={{ marginTop: 4, lineHeight: 20 }}>
                {`Complete saves ${dollars(MEMBERSHIP_PLAN_INFO.complete.saveCents)}. Essentials saves ${dollars(MEMBERSHIP_PLAN_INFO.essentials.saveCents)}.`}
              </T>
            </View>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" }}>
              <ArrowRight size={20} color={v2.teal} />
            </View>
          </LinearGradient>
        </Pressable>
      ) : null}
    </Page>
  );
}
