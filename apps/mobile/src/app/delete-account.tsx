import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react-native";
import { deleteAccountMembershipNotice } from "@petwealth/domain";
import { useAuth } from "@/lib/auth";
import { Button, ErrorBanner, Field, Screen, T } from "@/components/ui";
import { PageHeader } from "@/components/forms/page-header";
import { errorMessage, keys, useApi, type RenewingMemberships } from "@/lib/api";
import { colors } from "@/lib/theme";

/** Delete account (App Store rule: accounts can be deleted in the app). Same copy as the portal. */
export default function DeleteAccountScreen() {
  const api = useApi();
  const qc = useQueryClient();
  const { signOut } = useAuth();
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  const ready = typed.trim() === "DELETE";
  // Pets whose membership renews: the warning is extra, so a failed load just leaves it out.
  const renewing = useQuery({
    queryKey: keys.renewingMemberships,
    queryFn: () => api.get<RenewingMemberships>("account/memberships"),
  });
  const notice = deleteAccountMembershipNotice(renewing.data?.petNames ?? []);
  const accountUrl = renewing.data?.accountUrl;

  async function remove() {
    setPending(true);
    setError(null);
    try {
      await api.post("account/delete", { confirm: typed.trim() });
      setDeleted(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }

  /** The login is gone too: sign out and forget everything cached, which returns to sign-in. */
  async function done() {
    await signOut().catch(() => undefined);
    qc.clear();
  }

  if (deleted) {
    return (
      <Screen contentStyle={{ flexGrow: 1, justifyContent: "center", paddingVertical: 40 }}>
        <T accessibilityRole="header" weight="semibold" size={30} style={{ textAlign: "center", lineHeight: 36 }}>
          Your account is deleted
        </T>
        <T size={18} color={colors.zinc600} style={{ marginTop: 16, textAlign: "center" }}>
          Your account and the personal information tied to it are gone. We kept your kits&apos; test scores and records without your name or any information about your pet.
        </T>
        <Button title="Done" variant="lilac" onPress={done} style={{ marginTop: 32 }} />
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen header={<PageHeader title="Delete account" />} contentStyle={{ paddingTop: 24 }}>
        <T accessibilityRole="header" weight="semibold" size={24}>
          Delete your account
        </T>
        <View style={{ marginTop: 20, borderRadius: 16, backgroundColor: "#FFFFFF", padding: 20 }}>
          <T weight="bold" size={12} color="#5F666B" style={{ letterSpacing: 0.6, textTransform: "uppercase" }}>
            What we delete
          </T>
          <T color={colors.zinc700} style={{ marginTop: 4 }}>
            Your account, your pets and their photos, and your reports.
          </T>
          <T weight="bold" size={12} color="#5F666B" style={{ marginTop: 16, letterSpacing: 0.6, textTransform: "uppercase" }}>
            What we keep
          </T>
          <View style={{ marginTop: 4, gap: 4 }}>
            {["Your kits' test scores and kit records, without your name or any information about your pet.", "Order and payment records are kept and handled by our team."].map((line) => (
              <View key={line} style={{ flexDirection: "row", gap: 8 }}>
                <T color={colors.zinc700}>•</T>
                <T color={colors.zinc700} style={{ flex: 1 }}>
                  {line}
                </T>
              </View>
            ))}
          </View>
        </View>
        {notice && accountUrl ? (
          <View style={{ marginTop: 16, borderRadius: 16, borderWidth: 1, borderColor: "#E8D9B5", backgroundColor: "#FBF6EA", padding: 20 }}>
            <T weight="semibold">{notice.title}</T>
            <T color={colors.zinc700} style={{ marginTop: 4 }}>
              {notice.body}
            </T>
            <Pressable
              accessibilityRole="link"
              accessibilityHint="Opens petwealth.com"
              onPress={() =>
                WebBrowser.openBrowserAsync(accountUrl, {
                  dismissButtonStyle: "close",
                  presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
                })
              }
              style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <T weight="semibold" color="#0E4655" style={{ textDecorationLine: "underline" }}>
                Cancel on petwealth.com
              </T>
              <ExternalLink size={16} color="#0E4655" />
            </Pressable>
          </View>
        ) : null}
        <T color={colors.zinc700} style={{ marginVertical: 20 }}>
          This can&apos;t be undone. We&apos;ll confirm here when it&apos;s done.
        </T>
        <View style={{ gap: 16 }}>
          <Field label="Type DELETE to confirm" value={typed} onChangeText={setTyped} autoComplete="off" autoCorrect={false} autoCapitalize="characters" />
          <ErrorBanner message={error} />
          <Button
            title={pending ? "Deleting…" : "Delete my account"}
            variant="outline"
            loading={pending}
            disabled={!ready}
            style={{ borderColor: "#F0C7C7", height: 48 }}
            onPress={() =>
              Alert.alert("Delete your account?", "This can't be undone.", [
                { text: "Cancel", style: "cancel" },
                { text: "Delete", style: "destructive", onPress: remove },
              ])
            }
          />
          <Button title="Cancel" variant="outline" style={{ height: 48 }} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
