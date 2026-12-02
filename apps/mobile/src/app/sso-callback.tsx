import { Loading } from "@/components/ui";

/**
 * Where Google sends the customer back after "Continue with Google" (petwealth://sso-callback).
 * The sign-in screen finishes the session; once it's active the root layout moves on to the app.
 */
export default function SsoCallback() {
  return <Loading />;
}
