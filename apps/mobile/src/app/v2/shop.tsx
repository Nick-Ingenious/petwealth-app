import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react-native";
import { COMPLETE_KIT_SAVE_CENTS, MEMBERSHIP_PLAN_INFO, dollars, productName, productStat, type Species } from "@petwealth/domain";
import { LoadError, T } from "@/components/ui";
import { errorMessage, keys, useApi, type V2Home, type V2Membership, type V2ShopItem } from "@/lib/api";
import { openCheckout } from "@/lib/store";
import { KIT_IMAGES } from "@/components/v2/kit-images";
import { Avatar, Display, Eyebrow, Page, PageLoading, darkGradient, go, softShadow, v2 } from "@/components/v2/ui";

/** One-off kits (the Complete Health Kit first), checked out on the store. Cards stay short so every buy button fits the first view. */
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
      await openCheckout(api, item.checkoutUrl);
    } finally {
      setOpening(null);
    }
  };
  const chip = (on: boolean) => ({ minHeight: 44, flexDirection: "row" as const, alignItems: "center" as const, gap: 8, borderRadius: 999, paddingVertical: 4, paddingLeft: 4, paddingRight: 16, backgroundColor: on ? v2.teal : "#FFFFFF", ...(on ? {} : softShadow) });

  return (
    <Page tab="shop" refreshing={shop.isRefetching} onRefresh={() => shop.refetch()}>
      <Eyebrow>Shop tests</Eyebrow>
      <Display size={32} style={{ marginTop: 8 }}>
        Test something new
      </Display>
      <T size={15} color={v2.body} style={{ marginTop: 8, lineHeight: 21 }}>
        One kit at a time, no membership needed. Free shipping, with a prepaid return label.
      </T>

      {/* Who it's for: picks the dog or cat kit. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingVertical: 4 }}>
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
        <View style={{ marginTop: 12, gap: 10 }}>
          {shop.data.items.map((it) => {
            const complete = it.testType === "complete";
            const name = productName(species, it.testType);
            const buyButton = (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Buy ${name} for ${dollars(it.priceCents)}`}
                accessibilityState={{ busy: opening === it.testType }}
                disabled={opening !== null}
                onPress={() => void buy(it)}
                style={({ pressed }) => ({ minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 999, paddingHorizontal: 16, backgroundColor: v2.teal, opacity: pressed || opening === it.testType ? 0.85 : 1, ...(complete ? { marginTop: 12 } : {}) })}
              >
                <T weight="semibold" size={complete ? 16 : 15} color="#FFFFFF">{`${complete ? "Buy for" : "Buy"} ${dollars(it.priceCents)}`}</T>
              </Pressable>
            );
            const photo = complete ? 96 : 72;
            return (
              <View key={it.testType} style={{ borderRadius: 24, backgroundColor: "#FFFFFF", padding: 12, ...softShadow }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={{ width: photo, height: photo, borderRadius: 16, backgroundColor: "#EFE7DC" }}>
                    <Image source={KIT_IMAGES[`${species}-${it.testType}`]} style={{ flex: 1, margin: 6 }} contentFit="contain" accessibilityIgnoresInvertColors />
                  </View>
                  <View style={{ flex: 1 }}>
                    {complete ? (
                      <View style={{ alignSelf: "flex-start", marginBottom: 4, borderRadius: 999, backgroundColor: v2.lilac, paddingHorizontal: 10, paddingVertical: 2 }}>
                        <T weight="bold" size={12.5}>{`Save ${dollars(COMPLETE_KIT_SAVE_CENTS)}`}</T>
                      </View>
                    ) : null}
                    <T weight="bold" size={complete ? 17 : 15.5} style={{ lineHeight: complete ? 22 : 20 }}>
                      {name}
                    </T>
                    <T size={13} color={v2.body} style={{ marginTop: 2, lineHeight: 18 }}>
                      {productStat(species, it.testType)}
                    </T>
                  </View>
                  {complete ? null : buyButton}
                </View>
                {complete ? buyButton : null}
              </View>
            );
          })}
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
