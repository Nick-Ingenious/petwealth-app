import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, Pressable, TextInput, View } from "react-native";
import * as Notifications from "expo-notifications";
import { Bell, BellOff } from "lucide-react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, ErrorBanner, Field, LoadError, Loading, Screen, T } from "@/components/ui";
import { AddressFields, Checkbox, displayPhone, SavedNote, SMS_CONSENT, type AddressValues } from "@/components/forms/fields";
import { formErrors } from "@/components/forms/errors";
import { PageHeader } from "@/components/forms/page-header";
import { errorMessage, keys, useApi, type Profile } from "@/lib/api";
import { registerDevice, usePushStatus } from "@/lib/push";
import { colors, fonts, radius } from "@/lib/theme";

export default function MyInformationScreen() {
  const api = useApi();
  const profile = useQuery({ queryKey: keys.profile, queryFn: () => api.get<Profile>("profile") });
  if (profile.isPending) return <Loading />;
  if (profile.isError) return <LoadError message={errorMessage(profile.error)} onRetry={() => profile.refetch()} />;
  return <ProfileForm profile={profile.data} />;
}

function ProfileForm({ profile }: { profile: Profile }) {
  const api = useApi();
  const qc = useQueryClient();
  const a = profile.addresses[0];
  const [firstName, setFirstName] = useState(profile.firstName ?? "");
  const [lastName, setLastName] = useState(profile.lastName ?? "");
  const [phone, setPhone] = useState(displayPhone(profile.phone));
  const [smsOptIn, setSmsOptIn] = useState(profile.smsOptIn);
  const [address, setAddress] = useState<AddressValues>({ line1: a?.line1 ?? "", line2: a?.line2 ?? "", city: a?.city ?? "", region: a?.region ?? "", postalCode: a?.postalCode ?? "" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const errs = formErrors(error, "Check your address: use a 2-letter state and a 5-digit ZIP.");

  async function submit() {
    setPending(true);
    setError(null);
    setSaved(null);
    try {
      const updated = await api.put<Profile>("profile", { firstName, lastName, phone, smsOptIn, address });
      qc.setQueryData(keys.profile, updated);
      await qc.invalidateQueries({ queryKey: keys.home });
      setSaved("Saved.");
    } catch (e) {
      setError(e);
    } finally {
      setPending(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen header={<PageHeader title="My Information" />} contentStyle={{ paddingTop: 24 }}>
        <View style={{ gap: 20 }}>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Field label="First Name" value={firstName} onChangeText={setFirstName} autoComplete="given-name" textContentType="givenName" maxLength={80} error={errs.field("firstName")} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Last Name" value={lastName} onChangeText={setLastName} autoComplete="family-name" textContentType="familyName" maxLength={80} error={errs.field("lastName")} />
            </View>
          </View>
          <View style={{ gap: 6 }}>
            <T weight="medium" size={15}>
              Email Address
            </T>
            <TextInput
              value={profile.email}
              editable={false}
              accessibilityLabel="Email Address"
              style={{ height: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.zinc200, backgroundColor: "#F1F5F9", paddingHorizontal: 14, fontFamily: fonts.regular, fontSize: 16, color: colors.zinc500 }}
            />
            <T size={14} color={colors.zinc500}>
              This is the email you sign in with.
            </T>
          </View>
          <Field label="Phone Number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" error={errs.field("phone")} />

          <View style={{ gap: 12 }}>
            <T accessibilityRole="header" weight="semibold" size={18}>
              Shipping Address
            </T>
            <AddressFields value={address} onChange={setAddress} error={errs.address} labels={{ line1: "Street Address", state: "State" }} />
            <T size={14} color={colors.zinc500}>
              We use this for your FedEx return codes. Past orders keep the address they shipped to.
            </T>
          </View>

          <View style={{ gap: 12 }}>
            <T accessibilityRole="header" weight="semibold" size={18}>
              Notifications
            </T>
            <PushRow />
            <Checkbox checked={smsOptIn} onChange={setSmsOptIn}>
              <T size={16} color={colors.zinc700}>
                {SMS_CONSENT}
              </T>
            </Checkbox>
          </View>

          <ErrorBanner message={errs.general} />
          <SavedNote message={saved} />
          <Button title={pending ? "Saving…" : "Save"} variant="lilac" loading={pending} onPress={submit} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

/**
 * Whether this phone gets push notifications. iPhone and Android keep the real switch in the
 * phone's Settings, so this shows the state and takes the customer there. It saves on its own,
 * not with the form.
 */
function PushRow() {
  const api = useApi();
  const { status, refresh } = usePushStatus();
  const [asking, setAsking] = useState(false);

  // Turned on in Settings after saying no at first: send this phone's token now, not next launch.
  useEffect(() => {
    if (status === "on") registerDevice((path, body) => api.post(path, body));
  }, [status, api]);

  async function turnOn() {
    setAsking(true);
    try {
      await Notifications.requestPermissionsAsync();
      await refresh();
    } finally {
      setAsking(false);
    }
  }

  if (!status) return null;
  const on = status === "on";
  const Icon = on ? Bell : BellOff;
  return (
    <View style={{ backgroundColor: colors.paper, borderRadius: radius.lg, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: on ? colors.lilac100 : colors.zinc100, alignItems: "center", justifyContent: "center" }}>
          <Icon size={18} color={on ? colors.violet : colors.zinc500} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <T weight="semibold" size={16}>
            {on ? "Push notifications are on" : "Push notifications are off"}
          </T>
          <T size={15} color={colors.zinc600}>
            {on
              ? "We'll let you know when it's time to mail your sample, when it reaches the lab, and when results are ready."
              : "Turn them on to hear the moment your pet's results are ready."}
          </T>
        </View>
      </View>
      {status === "ask" ? <Button title="Turn on notifications" variant="lilac" size="md" loading={asking} onPress={turnOn} /> : null}
      {status === "off" ? <Button title="Turn on in Settings" variant="lilac" size="md" onPress={() => Linking.openSettings()} /> : null}
      {on ? (
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openSettings()} style={{ alignSelf: "flex-start", marginLeft: 48 }}>
          <T weight="semibold" size={15} color={colors.violet}>
            Change in Settings
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}
