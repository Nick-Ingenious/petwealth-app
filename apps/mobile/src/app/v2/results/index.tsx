import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { ArrowRight } from "lucide-react-native";
import { Fragment } from "react";
import { T } from "@/components/ui";
import { ALL_RESULTS, BREEDER, MAX_PET_CHIPS, PANEL_NAME, PETS, STATUS, accountPets, headline, petStatus, type Pet, type Result } from "@/components/v2/data";
import { PetPicker } from "@/components/v2/pet-picker";
import {
  Avatar,
  Card,
  Chip,
  Display,
  Eyebrow,
  FindingsBar,
  MockGate,
  Page,
  PawpCard,
  StatusDot,
  countsLine,
  go,
  href,
  softShadow,
  v2,
} from "@/components/v2/ui";

const EMPTY_ART = require("../../../../assets/home/empty-state-illustration.png");

export default function V2Results() {
  const { pet: petId, empty, account } = useLocalSearchParams<{ pet?: string; empty?: string; account?: string }>();
  // The account's pets: the household, or the sample breeder (?account=breeder) with 30 dogs.
  const pets = accountPets(petId, account);
  const many = pets.length > MAX_PET_CHIPS;
  const breeder = pets !== PETS;
  const current = pets.find((p) => p.id === petId);
  const pool = ALL_RESULTS().filter((r) => pets.some((p) => p.id === r.petId));
  // ?empty=1 shows a brand-new customer with no tests yet.
  const shown = empty ? [] : pool.filter((r) => !petId || r.petId === petId);

  return (
    <MockGate>
      <Page tab="results">
        {breeder ? <Eyebrow>{BREEDER.name}</Eyebrow> : null}
        <Display size={44}>Results</Display>
        {shown.length && many ? (
          <>
            <View style={{ marginTop: 20 }}>
              <PetPicker pets={pets} current={current} base="/v2/results" allHref={breeder ? "/v2/results?account=breeder" : "/v2/results"} />
            </View>
            {current ? (
              <View style={{ marginTop: 24, gap: 12 }}>
                {shown.map((r) => (
                  <ResultCard key={r.id} r={r} pet={current} />
                ))}
              </View>
            ) : (
              <AllPetsSummary pets={pets} results={shown} />
            )}
          </>
        ) : shown.length ? (
          <>
            <View style={{ marginTop: 20, flexDirection: "row", gap: 8 }}>
              {[{ id: undefined as string | undefined, name: "All pets" }, ...PETS].map((p) => (
                <Chip
                  key={p.name}
                  label={p.name}
                  on={petId === p.id}
                  onPress={() => router.replace(href(p.id ? `/results?pet=${p.id}` : "/results"))}
                />
              ))}
            </View>

            <View style={{ marginTop: 24, gap: 12 }}>
              {shown.map((r) => (
                <ResultCard key={r.id} r={r} pet={PETS.find((p) => p.id === r.petId)!} />
              ))}
            </View>
          </>
        ) : (
          <Card style={{ marginTop: 24, alignItems: "center", paddingTop: 32 }}>
            <Image
              source={EMPTY_ART}
              style={{ width: "100%", maxWidth: 316, aspectRatio: 317 / 237 }}
              contentFit="contain"
              accessibilityLabel="A Petwealth test kit box"
            />
            <T
              weight="bold"
              size={26}
              style={{ marginTop: 16, textAlign: "center", lineHeight: 31, letterSpacing: -0.3 }}
            >
              {"Start with your pet's first health check"}
            </T>
            <T
              size={15}
              color={v2.body}
              style={{ marginTop: 8, textAlign: "center", lineHeight: 22 }}
            >
              {"Understand what's happening beneath the surface, before symptoms appear."}
            </T>
            <View style={{ marginTop: 24, flexDirection: "row", gap: 12, alignSelf: "stretch" }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => go("/shop")}
                style={{
                  flex: 1,
                  minHeight: 52,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: "rgba(25,36,43,0.15)",
                  alignItems: "center",
                  justifyContent: "center",
                  paddingHorizontal: 8,
                }}
              >
                <T weight="semibold" size={15}>
                  Order a test kit
                </T>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => go("/register")}
                style={{
                  flex: 1,
                  minHeight: 52,
                  borderRadius: 999,
                  backgroundColor: v2.ink,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  paddingHorizontal: 8,
                }}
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

        {shown.length ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(href(petId ? `/shop?pet=${petId}` : "/shop"))}
            style={{
              marginTop: 24,
              flexDirection: "row",
              alignItems: "center",
              gap: 16,
              borderRadius: 28,
              borderWidth: 1,
              borderStyle: "dashed",
              borderColor: "rgba(25,36,43,0.2)",
              padding: 20,
            }}
          >
            <View style={{ flex: 1 }}>
              <T weight="bold" size={16}>
                Test something new
              </T>
              <T size={14} color={v2.body}>
                Fecal, oral or respiratory, on its own. No membership needed.
              </T>
            </View>
            <ArrowRight size={20} color={v2.body} />
          </Pressable>
        ) : null}
      </Page>
    </MockGate>
  );
}

/** One test result as a card: pet, test and date, headline, findings bar and counts. */
function ResultCard({ r, pet }: { r: Result; pet: Pet }) {
  return (
    <Card
        onPress={() => go(`/results/${r.id}`)}
      label={`${pet.name}, ${PANEL_NAME[r.panel]}: ${headline(r)}`}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar pet={pet} size={36} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <StatusDot result={r} />
            <Eyebrow>{`${PANEL_NAME[r.panel]} · ${r.date}`}</Eyebrow>
          </View>
          <T size={13.5} color={v2.body}>
            {pet.name} · {r.kit}
          </T>
        </View>
        <ArrowRight size={20} color={v2.body} />
      </View>
      <T
        weight="bold"
        size={22}
        style={{ marginTop: 12, letterSpacing: -0.4, lineHeight: 28 }}
      >
        {headline(r)}
      </T>
      <FindingsBar result={r} style={{ marginTop: 12 }} />
      <T size={13.5} color={v2.body} style={{ marginTop: 10 }}>
        {countsLine(r)}
      </T>
    </Card>
  );
}

const DOT = { attention: STATUS.detected, pending: STATUS.pending, clear: STATUS.clear, none: "#C9C2B8" } as const;

/**
 * "All dogs" for an account with many pets: counts first, then the pets that need a look as full
 * cards, then everyone else as compact rows (at the lab, then all clear), each opening that pet.
 */
function AllPetsSummary({ pets, results }: { pets: Pet[]; results: Result[] }) {
  const by = (k: "attention" | "pending" | "clear") =>
    pets.filter((p) => petStatus(p.id).status === k).sort((a, b) => a.name.localeCompare(b.name));
  const attention = by("attention");
  const pending = by("pending");
  const clear = by("clear");
  const noun = pets.every((p) => p.species === "dog") ? "dogs" : "pets";
  const tiles = [
    ["Need a look", attention.length, STATUS.detected],
    ["At the lab", pending.length, STATUS.pending],
    ["All clear", clear.length, STATUS.clear],
  ] as const;

  return (
    <>
      <View style={{ marginTop: 20, flexDirection: "row", gap: 10 }}>
        {tiles.map(([label, n, c]) => (
          <View key={label} style={{ flex: 1, borderRadius: 20, backgroundColor: "#FFFFFF", padding: 14, ...softShadow }}>
            <Display size={34}>{String(n)}</Display>
            <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c }} />
              <T weight="semibold" size={13} color={v2.body} style={{ flexShrink: 1 }}>
                {label}
              </T>
            </View>
          </View>
        ))}
      </View>
      <T size={13.5} color={v2.body} style={{ marginTop: 12 }}>
        {`Latest test for each of your ${pets.length} ${noun}, ${results.length} results in all.`}
      </T>

      {attention.length ? (
        <View style={{ marginTop: 28 }}>
          <T weight="bold" size={19} accessibilityRole="header">
            Need a look
          </T>
          <View style={{ marginTop: 12, gap: 12 }}>
            {attention.map((p) => (
              <ResultCard key={p.id} r={petStatus(p.id).result!} pet={p} />
            ))}
          </View>
        </View>
      ) : null}

      {(
        [
          ["At the lab", pending],
          ["All clear", clear],
        ] as const
      ).map(([title, list]) =>
        list.length ? (
          <View key={title} style={{ marginTop: 28 }}>
            <T weight="bold" size={19} accessibilityRole="header">
              {title}
              <T size={19} color={v2.body}>{` (${list.length})`}</T>
            </T>
            <View style={{ marginTop: 12, borderRadius: 24, backgroundColor: "#FFFFFF", overflow: "hidden", ...softShadow }}>
              {list.map((p, i) => {
                const s = petStatus(p.id);
                return (
                  <Fragment key={p.id}>
                    {i ? <View style={{ height: 1, backgroundColor: v2.line, marginLeft: 64 }} /> : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${p.name}, ${s.label}`}
                      onPress={() => go(`/results?pet=${p.id}`)}
                      style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}
                    >
                      <Avatar pet={p} size={36} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <T weight="bold" size={15} numberOfLines={1}>
                          {p.name}
                        </T>
                        <T size={13} color={v2.body} numberOfLines={1}>
                          {(s.result ? `${PANEL_NAME[s.result.panel]} · ${s.result.date.replace(", 2026", "")}` : "No tests yet") + (p.group ? ` · ${p.group}` : "")}
                        </T>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: DOT[s.status] }} />
                        <T size={13} color={v2.body}>
                          {s.label}
                        </T>
                      </View>
                      <ArrowRight size={16} color={v2.body} />
                    </Pressable>
                  </Fragment>
                );
              })}
            </View>
          </View>
        ) : null,
      )}
    </>
  );
}
