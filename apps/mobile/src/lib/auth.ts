import { useAuth as useClerkAuth } from "@clerk/expo";

/**
 * Local development only: skip Clerk sign-in and let a local portal answer as its
 * AUTH_DEV_BYPASS_CUSTOMER_EMAIL customer (the portal ignores this outside `next dev`).
 * Never on in a release build (__DEV__ is false there).
 */
export const DEV_BYPASS = __DEV__ && process.env.EXPO_PUBLIC_DEV_BYPASS === "1";

type Auth = Pick<ReturnType<typeof useClerkAuth>, "isLoaded" | "isSignedIn" | "getToken" | "signOut">;

const bypassAuth: Auth = {
  isLoaded: true,
  isSignedIn: true,
  getToken: async () => null,
  signOut: async () => undefined,
} as Auth;

/** Clerk's useAuth, or a signed-in stand-in under the dev bypass (no Clerk keys needed locally). */
export const useAuth: () => Auth = DEV_BYPASS ? () => bypassAuth : useClerkAuth;
