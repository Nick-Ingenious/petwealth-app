import { useEffect } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Loading } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { cleanKitCode, setPendingKit } from "@/lib/pending-kit";

/**
 * Kit tube QR codes open https://app.petwealth.com/activate?kit_id=CFEC-500-000 (the path the
 * old app printed on the tubes still in circulation). With the app installed, the iPhone camera
 * opens that link here. The kit is held until the customer is signed in and set up, then the home
 * screen opens "Confirm your test kit" for it. Signed-out visitors start on Create an account.
 */
export default function Activate() {
  const { kit_id } = useLocalSearchParams<{ kit_id?: string }>();
  const { isLoaded: loaded, isSignedIn } = useAuth();
  const signedIn = Boolean(isSignedIn);

  useEffect(() => {
    if (!loaded) return;
    const code = cleanKitCode(kit_id);
    if (code) setPendingKit(code);
    router.replace(signedIn ? "/" : "/sign-up");
  }, [loaded, signedIn, kit_id]);

  return <Loading />;
}
