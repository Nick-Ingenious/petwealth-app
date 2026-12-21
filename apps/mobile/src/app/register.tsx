import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Lightbulb, Plus, ScanLine, Trash2 } from "lucide-react-native";
import {
  MAX_KITS_PER_MAILER,
  PANEL_LABEL,
  SPECIES_LABEL,
  clearAutoPicked,
  kitCodeFromQr,
  normalizeKitCode,
  parseRegisterParams,
  petForCheckedKit,
  registerReturnPath,
  type Panel,
  type RegisterDraftRow,
  type Species,
} from "@petwealth/domain";
import { Button, ErrorBanner, Header, KitImage, LoadError, Loading, PetAvatar, Screen, T } from "@/components/ui";
import { ConfirmPets } from "@/components/kit/confirm-pets";
import { Scanner } from "@/components/kit/scanner";
import { AddressFields, emptyAddress, type AddressValues } from "@/components/forms/fields";
import { formErrors } from "@/components/forms/errors";
import { errorMessage, keys, useApi, type Home, type KitCheck, type Profile } from "@/lib/api";
import { colors, fonts } from "@/lib/theme";

interface Row {
  /** Stable for the row's life, so a slow check or a removed row never lands on another kit. */
  key: number;
  code: string;
  state: "empty" | "checking" | "ok" | "error";
  species?: Species;
  panel?: Panel;
  message?: string;
  petId: string;
  /** We picked the pet (the only one that fits), not the customer. */
  autoPicked: boolean;
}

const emptyRow = (key: number): Row => ({ key, code: "", state: "empty", petId: "", autoPicked: false });

/**
 * Kit activation. The tube's QR code can deep-link here as /register?kit=FRES-001-937;
 * ?kits=A:petId,B&for=B keeps each kit and its pet when returning from Add Pet, which appends ?pet=<new id>.
 */
export default function RegisterScreen() {
  const params = useLocalSearchParams<{ kit?: string | string[]; kits?: string | string[]; code?: string | string[]; pet?: string | string[]; for?: string | string[] }>();
  const api = useApi();
  const home = useQuery({ queryKey: keys.home, queryFn: () => api.get<Home>("home") });
  // No address on file means no FedEx label: the form asks for one instead of failing at the end.
  const profile = useQuery({ queryKey: keys.profile, queryFn: () => api.get<Profile>("profile") });
  const { rows: initialRows, newPetId, newPetFor } = parseRegisterParams(params);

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
      <RegisterForm pets={home.data.pets} initialRows={initialRows} newPetId={newPetId} newPetFor={newPetFor} needsAddress={profile.data.addresses.length === 0} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

function RegisterForm({
  pets,
  initialRows,
  newPetId,
  newPetFor,
  needsAddress,
}: {
  pets: Home["pets"];
  initialRows: RegisterDraftRow[];
  newPetId: string | null;
  newPetFor: string | null;
  needsAddress: boolean;
}) {
  const api = useApi();
  const qc = useQueryClient();
  const [rows, setRows] = useState<Row[]>(initialRows.length ? initialRows.map((r, i) => ({ ...emptyRow(i), code: r.code, petId: r.petId })) : [emptyRow(0)]);
  const nextKey = useRef(Math.max(initialRows.length, 1));
  const [scanFor, setScanFor] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [address, setAddress] = useState<AddressValues>(emptyAddress);
  const errs = formErrors(error, "Check your address: use a 2-letter state and a 5-digit ZIP.");
  const [pending, setPending] = useState(false);
  // The pets list changes after Add Pet; checks read the latest one.
  const petsRef = useRef(pets);
  petsRef.current = pets;

  // Every change names its row by key and touches that row only.
  const update = (key: number, patch: Partial<Row>) => setRows((r) => r.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const check = useCallback(
    async (key: number, raw: string) => {
      const code = normalizeKitCode(raw);
      if (!code) return update(key, { state: "empty" });
      update(key, { code, state: "checking" });
      let d: KitCheck;
      try {
        d = await api.post<KitCheck>("kits/check", { code });
      } catch (e) {
        return update(key, { state: "error", message: errorMessage(e) });
      }
      if (!d.ok) return update(key, { state: "error", message: d.message });
      setRows((all) => {
        if (all.some((r) => r.key !== key && r.code === d.code && r.state === "ok")) {
          return all.map((r) => (r.key === key ? { ...r, state: "error", message: "You've already added this kit." } : r));
        }
        return all.map((r) => {
          if (r.key !== key) return r;
          const pick = petForCheckedKit({ code: d.code, species: d.species, currentPetId: r.petId, pets: petsRef.current, newPetId, newPetFor, kitCount: all.length });
          return { ...r, code: d.code, state: "ok" as const, species: d.species, panel: d.panel, message: undefined, petId: pick.petId, autoPicked: pick.autoPicked || (r.autoPicked && r.petId === pick.petId) };
        });
      });
    },
    [api, newPetId, newPetFor],
  );

  // Validate codes that arrived via the QR link (?kit=…) or after adding a pet.
  const checkedInitial = useRef(false);
  useEffect(() => {
    if (checkedInitial.current) return;
    checkedInitial.current = true;
    rows.forEach((r) => r.code && r.state === "empty" && check(r.key, r.code));
  }, [rows, check]);

  const [confirming, setConfirming] = useState(false);
  const addKit = () => {
    const key = nextKey.current++;
    setRows((r) => [...clearAutoPicked(r), emptyRow(key)]);
  };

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

  // The way back carries every kit's pet, and which kit the new pet is for.
  const addPet = (forRow: Row) => {
    const back = registerReturnPath(rows, forRow.code);
    router.push({ pathname: "/pets/new", params: { ...(forRow.species ? { species: forRow.species } : {}), returnTo: back } });
  };

  return (
    <View style={{ gap: 20 }}>
      {rows.map((row, i) => {
        const choices = row.species ? pets.filter((p) => p.species === row.species) : [];
        return (
          <View key={row.key} style={{ borderRadius: 24, backgroundColor: colors.paper, padding: 20, shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 }}>
            <View style={{ marginBottom: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <T weight="semibold" size={23} accessibilityRole="header">
                Kit #{i + 1}
              </T>
              {rows.length > 1 ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove kit ${i + 1}`} hitSlop={8} onPress={() => setRows((r) => r.filter((x) => x.key !== row.key))} style={{ padding: 8 }}>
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
                onChangeText={(t) => update(row.key, { code: t.toUpperCase(), state: "empty", message: undefined })}
                onEndEditing={(e) => check(row.key, e.nativeEvent.text)}
                onSubmitEditing={(e) => check(row.key, e.nativeEvent.text)}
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
                    onPress={() => setScanFor(row.key)}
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
                {choices.length && !row.petId ? (
                  <T size={16} color={colors.zinc500} style={{ marginTop: -4, marginBottom: 12 }}>
                    Choose a pet to continue.
                  </T>
                ) : null}
                <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Who is this kit for?">
                  {choices.map((p) => {
                    const on = row.petId === p.id;
                    return (
                      <Pressable
                        key={p.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={p.name}
                        onPress={() => update(row.key, { petId: p.id, autoPicked: false })}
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
                  onPress={() => addPet(row)}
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
        <Button title="Enter Kit ID" variant="outline" disabled={rows.length >= MAX_KITS_PER_MAILER} onPress={() => addKit()} />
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
        onPress={() => setConfirming(true)}
        icon={<ArrowRight size={20} color="#FFFFFF" />}
      />
      <T size={16} color={colors.zinc500} style={{ textAlign: "center" }}>
        You&apos;ll get your FedEx shipping code on the next screen and by email.
      </T>

      {confirming ? (
        <ConfirmPets
          kits={ready.map((r) => ({ code: r.code, panel: r.panel, petId: r.petId, petName: pets.find((p) => p.id === r.petId)?.name ?? "your pet" }))}
          onBack={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            void submit();
          }}
        />
      ) : null}

      <Scanner
        visible={scanFor !== null}
        onClose={() => setScanFor(null)}
        onResult={(value) => {
          const key = scanFor;
          setScanFor(null);
          if (key !== null) check(key, kitCodeFromQr(value));
        }}
      />
    </View>
  );
}
