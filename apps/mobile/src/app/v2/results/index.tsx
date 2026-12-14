import { Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react-native";
import {
  V2_LAB_FOOTNOTE,
  V2_MAX_PET_CHIPS,
  V2_PANEL_NAME,
  V2_STATUS,
  v2Counts,
  v2Date,
  v2Headline,
  v2PetStatus,
  type V2PetStatus,
} from "@petwealth/domain";
import { Display as BaseDisplay, LoadError, T } from "@/components/ui";
import { errorMessage, keys, useApi, type V2Home, type V2Pet, type V2Result } from "@/lib/api";
import { usePullRefresh } from "@/lib/pull-refresh";
import { PetPicker } from "@/components/v2/pet-picker";
import { Avatar, Card, Display, Eyebrow, FindingsBar, Page, PageLoading, PawpCard, ShopCard, StatusDot, go, resultColor, softShadow, v2 } from "@/components/v2/ui";

const EMPTY_ART = require("../../../../assets/home/empty-state-illustration.png");

const DOT: Record<V2PetStatus, string> = { attention: V2_STATUS.detected, pending: V2_STATUS.pending, clear: V2_STATUS.clear, none: V2_STATUS.none };
const LABEL: Record<V2PetStatus, string> = { attention: "Need a look", pending: "At the lab", clear: "All clear", none: "No tests yet" };

/** Where a result card opens: the report when it's ready, the kit while it's at the lab. */
const open = (r: V2Result) => go(r.status === "ready" ? `/results/${encodeURIComponent(r.kitCode)}` : `/kits/${encodeURIComponent(r.kitCode)}`);

export default function V2ResultsScreen() {
  const api = useApi();
  const params = useLocalSearchParams<{ pet?: string }>();
  const home = useQuery({ queryKey: keys.v2Home, queryFn: () => api.get<V2Home>("v2/home") });
  const pull = usePullRefresh(home.refetch);

  if (home.isPending) return <PageLoading />;
  if (home.isError) return <LoadError message={errorMessage(home.error)} onRetry={() => home.refetch()} />;

  const { pets, results } = home.data;
  const current = pets.find((p) => p.id === params.pet);
  const many = pets.length > V2_MAX_PET_CHIPS;
  const shown = results.filter((r) => !current || r.petId === current.id);
  const petOf = (r: V2Result) => pets.find((p) => p.id === r.petId);
  const choose = (id?: string) => router.setParams({ pet: id });

  return (
    <Page tab="results" refreshing={pull.refreshing} onRefresh={pull.onRefresh}>
      <Display size={44}>Results</Display>
      {results.length ? (
        <>
          {many ? (
            <View style={{ marginTop: 20, alignSelf: "flex-start" }}>
              <PetPicker pets={pets} current={current} onSelect={(p) => choose(p.id)} onAll={() => choose(undefined)} />
            </View>
          ) : pets.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 20, marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
              {[{ id: undefined, name: "All pets" }, ...pets].map((p) => {
                const on = current?.id === p.id;
                return (
                  <Pressable
                    key={p.id ?? "all"}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => choose(p.id)}
                    style={{ borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9, backgroundColor: on ? v2.ink : "#FFFFFF", borderWidth: on ? 0 : 1, borderColor: v2.ringLine }}
                  >
                    <T weight="semibold" size={14.5} color={on ? "#FFFFFF" : v2.ink}>
                      {p.name}
                    </T>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {many && !current ? (
            <AllPetsSummary pets={pets} results={results} onPet={(id) => choose(id)} />
          ) : shown.length ? (
            <View style={{ marginTop: 24, gap: 12 }}>
              {shown.map((r) => (
                <ResultCard key={r.kitCode} r={r} pet={petOf(r)} />
              ))}
            </View>
          ) : (
            <Card style={{ marginTop: 24 }}>
              <T size={15} color={v2.body}>
                No results for {current?.name} yet.
              </T>
            </Card>
          )}
        </>
      ) : (
        <Card style={{ marginTop: 24, alignItems: "center", paddingTop: 32, paddingBottom: 24 }}>
          <Image source={EMPTY_ART} style={{ width: "100%", maxWidth: 316, aspectRatio: 317 / 237 }} contentFit="contain" accessibilityLabel="A Petwealth test kit box" />
          <T weight="bold" size={26} style={{ marginTop: 16, textAlign: "center", lineHeight: 31 }}>
            Start with your pet&apos;s first health check
          </T>
          <T size={15} color={v2.body} style={{ marginTop: 8, textAlign: "center", lineHeight: 22 }}>
            Understand what&apos;s happening beneath the surface, before symptoms appear.
          </T>
          <View style={{ marginTop: 24, flexDirection: "row", gap: 12, alignSelf: "stretch" }}>
            <Pressable
              accessibilityRole="link"
              onPress={() => go(current ? `/shop?pet=${current.id}` : "/shop")}
              style={{ flex: 1, minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 999, borderWidth: 1, borderColor: "rgba(25,36,43,0.15)", paddingHorizontal: 12 }}
            >
              <T weight="semibold" size={15}>
                Order a test kit
              </T>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/register")}
              style={{ flex: 1, minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 999, backgroundColor: v2.ink, paddingHorizontal: 12 }}
            >
              <T weight="semibold" size={15} color="#FFFFFF">
                Register a kit
              </T>
              <ArrowRight size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        </Card>
      )}

      <PawpCard style={{ marginTop: 32 }} />
      {results.length ? <ShopCard style={{ marginTop: 24 }} pet={current?.id} /> : null}
    </Page>
  );
}

/** One test as a card: pet, test and date, headline, findings bar and counts. */
function ResultCard({ r, pet }: { r: V2Result; pet?: V2Pet }) {
  return (
    <Card onPress={() => open(r)} label={`${pet?.name ?? ""} ${V2_PANEL_NAME[r.panel]}. ${v2Headline(r)}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {pet ? <Avatar pet={pet} size={36} /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <StatusDot color={resultColor(r)} />
            <Eyebrow style={{ flexShrink: 1 }}>
              {V2_PANEL_NAME[r.panel]} · {v2Date(r.date)}
            </Eyebrow>
          </View>
          <T size={13.5} color={v2.body} numberOfLines={1}>
            {[pet?.name, r.kitName].filter(Boolean).join(" · ")}
          </T>
        </View>
        <ArrowRight size={20} color={v2.body} />
      </View>
      <T weight="bold" size={22} style={{ marginTop: 12, letterSpacing: -0.4, lineHeight: 28 }}>
        {v2Headline(r)}
      </T>
      <FindingsBar result={r} style={{ marginTop: 12 }} />
      <T size={13.5} color={v2.body} style={{ marginTop: 10 }}>
        {v2Counts(r)}
      </T>
      {r.status === "processing" ? (
        <T size={12} color={v2.body} style={{ marginTop: 6 }}>
          {V2_LAB_FOOTNOTE}
        </T>
      ) : null}
    </Card>
  );
}

/**
 * "All pets" for an account with many: counts first, then the pets that need a look as full cards,
 * then everyone else as compact rows (at the lab, all clear, no tests yet), each opening that pet.
 */
function AllPetsSummary({ pets, results, onPet }: { pets: V2Pet[]; results: V2Result[]; onPet: (id: string) => void }) {
  const latest = (p: V2Pet) => v2PetStatus(results, p.id).result;
  const by = (k: V2PetStatus) => pets.filter((p) => p.status === k).sort((a, b) => a.name.localeCompare(b.name));
  const attention = by("attention");
  const noun = pets.every((p) => p.species === "dog") ? "dogs" : pets.every((p) => p.species === "cat") ? "cats" : "pets";
  const rows = [
    ["pending", "At the lab", by("pending")],
    ["clear", "All clear", by("clear")],
    ["none", "No tests yet", by("none")],
  ] as const;
  const tiles = [
    ["Need a look", attention.length, V2_STATUS.detected],
    ["At the lab", rows[0][2].length, V2_STATUS.pending],
    ["All clear", rows[1][2].length, V2_STATUS.clear],
  ] as const;

  return (
    <>
      <View style={{ marginTop: 20, flexDirection: "row", gap: 10 }}>
        {tiles.map(([label, n, c]) => (
          <View key={label} accessible accessibilityLabel={`${n} ${label}`} style={{ flex: 1, borderRadius: 20, backgroundColor: "#FFFFFF", padding: 14, ...softShadow }}>
            <BaseDisplay size={34} style={{ lineHeight: 36 }} accessibilityRole="none">
              {n}
            </BaseDisplay>
            <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 6 }}>
              <StatusDot color={c} />
              <T weight="semibold" size={13} color={v2.body} style={{ flexShrink: 1 }}>
                {label}
              </T>
            </View>
          </View>
        ))}
      </View>
      <T size={13.5} color={v2.body} style={{ marginTop: 12 }}>
        Latest test for each of your {pets.length} {noun}, {results.length} {results.length === 1 ? "result" : "results"} in all.
      </T>

      {attention.length ? (
        <View style={{ marginTop: 28 }}>
          <T weight="bold" size={19} accessibilityRole="header">
            Need a look
          </T>
          <View style={{ marginTop: 12, gap: 12 }}>
            {attention.map((p) => {
              const r = latest(p);
              return r ? <ResultCard key={p.id} r={r} pet={p} /> : null;
            })}
          </View>
        </View>
      ) : null}

      {rows.map(([id, title, list]) =>
        list.length ? (
          <View key={id} style={{ marginTop: 28 }}>
            <T weight="bold" size={19} accessibilityRole="header">
              {title}{" "}
              <T size={19} color={v2.body}>
                ({list.length})
              </T>
            </T>
            <View style={{ marginTop: 12, overflow: "hidden", borderRadius: 24, backgroundColor: "#FFFFFF", ...softShadow }}>
              {list.map((p, i) => {
                const r = latest(p);
                return (
                  <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.name}, ${LABEL[p.status]}`}
                    onPress={() => onPet(p.id)}
                    style={({ pressed }) => ({
                      minHeight: 60,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      paddingHorizontal: 16,
                      paddingVertical: 10,
                      borderTopWidth: i ? 1 : 0,
                      borderTopColor: v2.line,
                      backgroundColor: pressed ? "rgba(25,36,43,0.03)" : "transparent",
                    })}
                  >
                    <Avatar pet={p} size={36} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T weight="bold" size={15} numberOfLines={1}>
                        {p.name}
                      </T>
                      <T size={13} color={v2.body} numberOfLines={1}>
                        {r ? `${V2_PANEL_NAME[r.panel]} · ${v2Date(r.date, false)}` : "No tests yet"}
                      </T>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <StatusDot color={DOT[p.status]} />
                      <T size={13} color={v2.body}>
                        {LABEL[p.status]}
                      </T>
                    </View>
                    <ArrowRight size={16} color={v2.body} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null,
      )}
    </>
  );
}
