import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Lightbulb, Plus, ScanLine, Trash2 } from "lucide-react-native";
import { MAX_KITS_PER_MAILER, PANEL_LABEL, SPECIES_LABEL, kitCodeFromQr, normalizeKitCode, type Panel, type Species } from "@petwealth/domain";
import { Button, ErrorBanner, Header, KitImage, LoadError, Loading, PetAvatar, Screen, T } from "@/components/ui";
import { Scanner } from "@/components/kit/scanner";
import { AddressFields, emptyAddress, type AddressValues } from "@/components/forms/fields";
import { formErrors } from "@/components/forms/errors";
import { errorMessage, keys, useApi, type Home, type KitCheck, type Profile } from "@/lib/api";
import { colors, fonts } from "@/lib/theme";

interface Row {
  code: string;
  state: "empty" | "checking" | "ok" | "error";
  species?: Species;
  panel?: Panel;
  message?: string;
  petId: string;
}

const emptyRow = (): Row => ({ code: "", state: "empty", petId: "" });

/** `?kit=A`, `?kits=A,B` or `?code=A` (repeated or comma separated), deduplicated, at most 10. */
function codesFrom(params: Record<string, string | string[] | undefined>): string[] {
  const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []).flatMap((x) => x.split(","));
  return [...new Set([...list(params.kits), ...list(params.kit), ...list(params.code)])].filter(Boolean).slice(0, 10);
}

/**
 * Kit activation. The tube's QR code can deep-link here as /register?kit=FRES-001-937;
 * ?kits=A,B keeps scanned codes when returning from Add Pet, which appends ?pet=<new id>.
 */
export default function RegisterScreen() {
  const params = useLocalSearchParams<{ kit?: string | string[]; kits?: string | string[]; code?: string | string[]; pet?: string | string[] }>();
  const api = useApi();
  const home = useQuery({ queryKey: keys.home, queryFn: () => api.get<Home>("home") });
  // No address on file means no FedEx label: the form asks for one instead of failing at the end.
  const profile = useQuery({ queryKey: keys.profile, queryFn: () => api.get<Profile>("profile") });
  const newPetId = (Array.isArray(params.pet) ? params.pet.at(-1) : params.pet) ?? null;

  // Coming back from Add Pet: make sure the new pet is in the list.
  const refetchHome = home.refetch;
  useEffect(() => {
    if (newPetId) refetchHome();
  }, [newPetId, refetchHome]);

  if (home.isPending || profile.isPending) return <Loading />;
  if (home.isError) return <LoadError message={errorMessage(home.error)} onRetry={() => home.refetch()} />;
  if (profile.isError) return <LoadError message={errorMessage(profile.error)} onRetry={() => profile.refetch()} />;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen header={<Header />}>
      <T size={17} color={colors.zinc500} style={{ marginTop: 8 }}>
        Step 2 of 2
      </T>
      <T weight="light" size={40} style={{ marginTop: 12, lineHeight: 46, letterSpacing: -0.8 }} accessibilityRole="header">
        Activate your{" "}
        <T weight="bold" size={40}>
          Health Test Kits
        </T>
      </T>
      <T size={19} color={colors.zinc500} style={{ marginTop: 16, marginBottom: 32 }}>
        Each tube you scan shows up here. Tell us which pet each kit is for; no tracking number needed, your shipping label is made for you.
      </T>
      <RegisterForm pets={home.data.pets} initialCodes={codesFrom(params)} newPetId={newPetId} needsAddress={profile.data.addresses.length === 0} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

function RegisterForm({ pets, initialCodes, newPetId, needsAddress }: { pets: Home["pets"]; initialCodes: string[]; newPetId: string | null; needsAddress: boolean }) {
  const api = useApi();
  const qc = useQueryClient();
  const [rows, setRows] = useState<Row[]>(initialCodes.length ? initialCodes.map((code) => ({ ...emptyRow(), code })) : [emptyRow()]);
  const [scanFor, setScanFor] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [address, setAddress] = useState<AddressValues>(emptyAddress);
  const errs = formErrors(error, "Check your address: use a 2-letter state and a 5-digit ZIP.");
  const [pending, setPending] = useState(false);
  // The pets list changes after Add Pet; checks read the latest one.
  const petsRef = useRef(pets);
  petsRef.current = pets;

  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));

  const check = useCallback(
    async (i: number, raw: string) => {
      const code = normalizeKitCode(raw);
      if (!code) return update(i, { state: "empty" });
      update(i, { code, state: "checking" });
      let d: KitCheck;
      try {
        d = await api.post<KitCheck>("kits/check", { code });
      } catch (e) {
        return update(i, { state: "error", message: errorMessage(e) });
      }
      if (!d.ok) return update(i, { state: "error", message: d.message });
      setRows((all) => {
        if (all.some((r, j) => j !== i && r.code === d.code && r.state === "ok")) {
          return all.map((r, j) => (j === i ? { ...r, state: "error", message: "You've already added this kit." } : r));
        }
        const list = petsRef.current;
        return all.map((r, j) => {
          if (j !== i) return r;
          const matching = list.filter((p) => p.species === d.species);
          const keep = list.find((p) => p.id === r.petId)?.species === d.species;
          // A pet just added from this screen wins; otherwise auto-pick when there's only one match.
          const fresh = newPetId ? matching.find((p) => p.id === newPetId) : undefined;
          return {
            ...r,
            code: d.code,
            state: "ok" as const,
            species: d.species,
            panel: d.panel,
            message: undefined,
            petId: keep ? r.petId : fresh ? fresh.id : matching.length === 1 ? matching[0]!.id : "",
          };
        });
      });
    },
    [api, newPetId],
  );

  // Validate codes that arrived via the QR link (?kit=…) or after adding a pet.
  const checkedInitial = useRef(false);
  useEffect(() => {
    if (checkedInitial.current) return;
    checkedInitial.current = true;
    rows.forEach((r, i) => r.code && r.state === "empty" && check(i, r.code));
  }, [rows, check]);

  const ready = rows.filter((r) => r.state === "ok" && r.petId);
  const blocked = rows.some((r) => r.code && (r.state !== "ok" || !r.petId));

  const submit = async () => {
    setError(null);
    setPending(true);
    try {
      const res = await api.post<{ firstCode: string; codes: string[] }>("kits/register", {
        kits: ready.map((r) => ({ kitCode: r.code, petId: r.petId })),
        ...(needsAddress ? { address } : {}),
      });
      await Promise.all([qc.invalidateQueries({ queryKey: keys.home }), qc.invalidateQueries({ queryKey: keys.profile })]);
      router.replace({ pathname: "/kits/[code]", params: { code: res.firstCode, registered: "1" } });
    } catch (e) {
      setError(e);
    } finally {
      setPending(false);
    }
  };

  const addPet = (species?: Species) => {
    const kits = rows.map((r) => r.code).filter(Boolean).join(",");
    const back = `/register${kits ? `?kits=${encodeURIComponent(kits)}` : ""}`;
    router.push({ pathname: "/pets/new", params: { ...(species ? { species } : {}), returnTo: back } });
  };

  return (
    <View style={{ gap: 20 }}>
      {rows.map((row, i) => {
        const choices = row.species ? pets.filter((p) => p.species === row.species) : [];
        return (
          <View key={i} style={{ borderRadius: 24, backgroundColor: colors.paper, padding: 20, shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 }}>
            <View style={{ marginBottom: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <T weight="semibold" size={23} accessibilityRole="header">
                Kit #{i + 1}
              </T>
              {rows.length > 1 ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove kit ${i + 1}`} hitSlop={8} onPress={() => setRows((r) => r.filter((_, j) => j !== i))} style={{ padding: 8 }}>
                  <Trash2 size={20} color="#A1A1AA" />
                </Pressable>
              ) : null}
            </View>

            <View>
              <T size={14} color={colors.zinc500} style={{ position: "absolute", top: -10, left: 16, zIndex: 1, backgroundColor: colors.paper, paddingHorizontal: 4 }}>
                Test Kit ID
                <T size={14} color="#EF4444">
                  *
                </T>
              </T>
              <TextInput
                value={row.code}
                onChangeText={(t) => update(i, { code: t.toUpperCase(), state: "empty", message: undefined })}
                onEndEditing={(e) => check(i, e.nativeEvent.text)}
                onSubmitEditing={(e) => check(i, e.nativeEvent.text)}
                placeholder="FRES-001-937"
                placeholderTextColor={colors.faint}
                autoCapitalize="characters"
                autoComplete="off"
                autoCorrect={false}
                spellCheck={false}
                returnKeyType="done"
                accessibilityLabel={`Test Kit ID for kit ${i + 1}`}
                style={{
                  height: 64,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: row.state === "error" ? "#F87171" : colors.zinc200,
                  backgroundColor: colors.paper,
                  paddingLeft: 20,
                  paddingRight: 116,
                  fontFamily: fonts.medium,
                  fontSize: 20,
                  letterSpacing: 1,
                  color: colors.ink,
                }}
              />
              <View style={{ position: "absolute", right: 12, top: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap: 4 }}>
                {row.state !== "ok" && row.state !== "checking" ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Scan the QR code on the tube"
                    onPress={() => setScanFor(i)}
                    style={{ height: 40, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, backgroundColor: colors.lilac100, paddingHorizontal: 14 }}
                  >
                    <ScanLine size={20} color={colors.ink} />
                    <T weight="semibold" size={16}>
                      Scan
                    </T>
                  </Pressable>
                ) : null}
                {row.state === "checking" ? <ActivityIndicator color="#A1A1AA" /> : null}
                {row.state === "ok" ? (
                  <View accessibilityLabel="Kit ID accepted" style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "#ECFDF5", alignItems: "center", justifyContent: "center" }}>
                    <Check size={20} color="#10B981" />
                  </View>
                ) : null}
              </View>
            </View>
            {row.state === "error" ? (
              <T size={14} color="#DC2626" style={{ marginTop: 8 }} accessibilityRole="alert">
                {row.message}
              </T>
            ) : null}
            {row.state === "ok" && row.species && row.panel ? (
              <>
                <KitImage species={row.species} panel={row.panel} style={{ marginTop: 16, alignSelf: "center", maxWidth: 320 }} />
                <T size={14} color={colors.zinc500} style={{ marginTop: 8 }}>
                  {SPECIES_LABEL[row.species].noun} {PANEL_LABEL[row.panel]} Health Kit
                </T>
              </>
            ) : null}

            {row.state === "ok" ? (
              <View style={{ marginTop: 20 }}>
                <T size={20} style={{ marginBottom: 12 }}>
                  Who is this kit for?
                </T>
                <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Who is this kit for?">
                  {choices.map((p) => {
                    const on = row.petId === p.id;
                    return (
                      <Pressable
                        key={p.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={p.name}
                        onPress={() => update(i, { petId: p.id })}
                        style={{ flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 24, borderWidth: 2, borderColor: on ? "#6366F1" : colors.zinc100, backgroundColor: on ? "rgba(238,242,255,0.6)" : colors.paper, padding: 16 }}
                      >
                        <PetAvatar name={p.name} photoUrl={p.photoUrl} species={p.species} size={56} />
                        <View style={{ flex: 1 }}>
                          <T weight="semibold" size={20}>
                            {p.name}
                          </T>
                          <T size={15} color={colors.zinc500}>
                            {[p.breed, p.sex && p.sex[0]!.toUpperCase() + p.sex.slice(1), p.weightLbs && `${p.weightLbs} lbs`].filter(Boolean).join(" · ")}
                          </T>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
                <Button
                  title={choices.length ? "Add another pet" : "Add Pet to Kit"}
                  variant={choices.length ? "outline" : "lilac"}
                  onPress={() => addPet(row.species)}
                  icon={<Plus size={20} color={colors.ink} />}
                  style={{ marginTop: 12 }}
                />
              </View>
            ) : null}
          </View>
        );
      })}

      <View>
        <T weight="semibold" size={28} style={{ marginBottom: 12 }}>
          Have another test kit?
        </T>
        <Button title="Enter Kit ID" variant="outline" disabled={rows.length >= MAX_KITS_PER_MAILER} onPress={() => setRows((r) => [...r, emptyRow()])} />
      </View>

      <View style={{ flexDirection: "row", gap: 12, borderRadius: 24, backgroundColor: colors.sun50, padding: 20 }}>
        <Lightbulb size={22} color={colors.amber} style={{ marginTop: 3 }} />
        <T size={17} color={colors.zinc700} style={{ flex: 1 }}>
          Kits you register together ship in one mailer with one FedEx code. Up to {MAX_KITS_PER_MAILER} tubes.
        </T>
      </View>

      {needsAddress ? (
        <View style={{ gap: 12, borderRadius: 24, backgroundColor: colors.paper, padding: 20 }}>
          <T accessibilityRole="header" weight="semibold" size={23}>
            Your shipping address
          </T>
          <T size={16} color={colors.zinc500}>
            FedEx needs it for your return label. We&apos;ll save it to your account.
          </T>
          <AddressFields value={address} onChange={setAddress} error={errs.address} labels={{ line1: "Street address", state: "State" }} />
        </View>
      ) : null}

      <ErrorBanner message={error && !errs.address ? errorMessage(error) : null} />
      <Button
        title={pending ? "Registering…" : `Register ${ready.length || ""} kit${ready.length === 1 ? "" : "s"}`.replace("  ", " ")}
        disabled={pending || !ready.length || blocked}
        onPress={submit}
        icon={<ArrowRight size={20} color="#FFFFFF" />}
      />
      <T size={16} color={colors.zinc500} style={{ textAlign: "center" }}>
        You&apos;ll get your FedEx shipping code on the next screen and by email.
      </T>

      <Scanner
        visible={scanFor !== null}
        onClose={() => setScanFor(null)}
        onResult={(value) => {
          const i = scanFor;
          setScanFor(null);
          if (i !== null) check(i, kitCodeFromQr(value));
        }}
      />
    </View>
  );
}
