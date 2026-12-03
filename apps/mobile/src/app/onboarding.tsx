import { useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { Image } from "expo-image";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { ArrowRight, Check } from "lucide-react-native";
import type { CustomerType } from "@petwealth/domain";
import { Button, ErrorBanner, Field, LoadError, Loading, Screen, T } from "@/components/ui";
import { AddressFields, Checkbox, emptyAddress, ImageChoice, SMS_CONSENT, type AddressValues } from "@/components/forms/fields";
import { formErrors } from "@/components/forms/errors";
import { errorMessage, keys, useApi, type Profile } from "@/lib/api";
import { colors } from "@/lib/theme";

const ADVANTAGES = [
  "Unlock test results & health insights",
  "Track your pet's health journey",
  "Access to vet consultations",
  "Save thousands in preventative care",
];

/** "Step 1 of 2": new customers set up their account before anything else. */
export default function OnboardingScreen() {
  const api = useApi();
  const profile = useQuery({ queryKey: keys.profile, queryFn: () => api.get<Profile>("profile") });
  if (profile.isPending) return <Loading />;
  if (profile.isError) return <LoadError message={errorMessage(profile.error)} onRetry={() => profile.refetch()} />;
  return <OnboardingForm profile={profile.data} />;
}

function OnboardingForm({ profile }: { profile: Profile }) {
  const api = useApi();
  const qc = useQueryClient();
  const { signOut } = useAuth();
  const needsAddress = profile.addresses.length === 0;
  const [firstName, setFirstName] = useState(profile.firstName ?? "");
  const [lastName, setLastName] = useState(profile.lastName ?? "");
  const [phone, setPhone] = useState(profile.phone?.replace(/^\+1/, "") ?? "");
  const [customerType, setCustomerType] = useState<CustomerType | null>((profile.customerType as CustomerType | null) ?? null);
  // Always starts unticked: carriers reject a pre-selected opt-in.
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [address, setAddress] = useState<AddressValues>(emptyAddress);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const errs = formErrors(error);

  async function submit() {
    setPending(true);
    setError(null);
    try {
      await api.post("onboarding", { firstName, lastName, phone, customerType: customerType ?? "", smsOptIn, ...(needsAddress ? { address } : {}) });
      // The root layout sees the finished profile and opens the app.
      await Promise.all([qc.invalidateQueries({ queryKey: keys.home }), qc.invalidateQueries({ queryKey: keys.profile })]);
    } catch (e) {
      setError(e);
      setPending(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen contentStyle={{ paddingTop: 16 }}>
        <Image source={require("../../assets/brand/logo-dark.svg")} style={{ width: 156, height: 25 }} contentFit="contain" accessibilityLabel="Petwealth" />
        <T size={18} color={colors.zinc500} style={{ marginTop: 24 }}>
          Step 1 of 2
        </T>
        <T accessibilityRole="header" weight="light" size={36} style={{ marginTop: 12, lineHeight: 42, letterSpacing: -0.5 }}>
          Set up your <T weight="bold" size={36} style={{ lineHeight: 42 }}>account</T>
        </T>
        <T size={20} color={colors.zinc500} style={{ marginTop: 16, marginBottom: 32 }}>
          Help us personalize your experience
        </T>

        <View style={{ gap: 16 }}>
          <Field label="Pet Parent First Name" value={firstName} onChangeText={setFirstName} autoComplete="given-name" textContentType="givenName" error={errs.field("firstName")} />
          <Field label="Pet Parent Last Name" value={lastName} onChangeText={setLastName} autoComplete="family-name" textContentType="familyName" error={errs.field("lastName")} />
          <Field label="Phone Number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" error={errs.field("phone")} />

          {needsAddress ? (
            <View style={{ gap: 8, paddingTop: 8 }}>
              <T size={18}>
                Shipping address <T color={colors.danger}>*</T>
              </T>
              <AddressFields value={address} onChange={setAddress} error={errs.address} labels={{ line1: "Street address", state: "ST" }} />
              <T size={14} color={colors.zinc500}>
                Used for your FedEx return code so samples get back to our lab.
              </T>
            </View>
          ) : null}

          <View style={{ paddingTop: 8 }}>
            <ImageChoice
              legend="I am a"
              value={customerType}
              onChange={setCustomerType}
              error={errs.field("customerType")}
              options={[
                { value: "pet_parent", label: "Pet Parent", image: <Image source={require("../../assets/onboarding/pet-parent.webp")} style={{ height: 80, width: 100 }} contentFit="contain" /> },
                { value: "pet_professional", label: "Pet Professional", image: <Image source={require("../../assets/onboarding/pet-professional.webp")} style={{ height: 80, width: 61 }} contentFit="contain" /> },
              ]}
            />
          </View>

          <Checkbox checked={smsOptIn} onChange={setSmsOptIn}>
            <T size={14} color={colors.zinc600}>
              {SMS_CONSENT}
            </T>
          </Checkbox>

          <ErrorBanner message={errs.general} />
          <Button title={pending ? "Saving…" : "Continue"} loading={pending} onPress={submit} icon={<ArrowRight size={20} color="#FFFFFF" />} />
        </View>

        <View style={{ marginTop: 48, paddingHorizontal: 16 }}>
          <Image source={require("../../assets/onboarding/kit-activation.webp")} style={{ width: "80%", aspectRatio: 719 / 558, alignSelf: "center" }} contentFit="contain" />
          <T weight="semibold" size={20} style={{ marginTop: 24 }}>
            The Petwealth Advantage:
          </T>
          <View style={{ marginTop: 16, gap: 12 }}>
            {ADVANTAGES.map((a) => (
              <View key={a} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                <Check size={16} color="#A78BFA" strokeWidth={3} style={{ marginTop: 5 }} />
                <T size={18} style={{ flex: 1 }}>
                  {a}
                </T>
              </View>
            ))}
          </View>
        </View>

        <Button title="Sign out" variant="ghost" size="md" onPress={() => signOut()} style={{ marginTop: 32 }} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
