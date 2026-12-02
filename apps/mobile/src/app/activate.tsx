import { Redirect, useLocalSearchParams } from "expo-router";
import { normalizeKitCode } from "@petwealth/domain";

/**
 * Kit tube QR codes open https://app.petwealth.com/activate?kit_id=CFEC-500-000 (the path the
 * old app printed on the tubes still in circulation). With the app installed that link opens
 * here: go to Register with the code filled in, like the portal's /activate redirect.
 */
export default function Activate() {
  const { kit_id } = useLocalSearchParams<{ kit_id?: string }>();
  const code = normalizeKitCode(String(kit_id ?? "")).replace(/[^A-Z0-9-]/g, "").slice(0, 20);
  return <Redirect href={code ? { pathname: "/register", params: { kit: code } } : "/register"} />;
}
