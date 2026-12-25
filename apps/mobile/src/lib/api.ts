import { useCallback, useMemo } from "react";
import { useAuth } from "@/lib/auth";

export { DEV_BYPASS } from "@/lib/auth";
import type { Panel, Species, TestType } from "@petwealth/domain";
import type {
  checkKitCode,
  getAppV2Account,
  getAppV2Home,
  getAppV2Kit,
  getAppV2Notifications,
  getReferralSummary,
  getAppV2Plan,
  getPetLog,
  getPetLogHistory,
  getMyKit,
  getMyPickupDays,
  getMyLabReport,
  myResultNextSteps,
  getMyPet,
  getPortalHome,
  getProfile,
  listMyPetRecords,
  listMyPets,
  myMembershipDetail,
  myMemberships,
  myRenewingMemberships,
  previewBreedAvatar,
  removeMyPetPhoto,
  setMyPetPhoto,
} from "@petwealth/api";

/** app.petwealth.com, or a local/preview portal while developing (EXPO_PUBLIC_API_URL). */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "https://app.petwealth.com").replace(/\/$/, "");

/** What a server type looks like after JSON: dates arrive as ISO strings. */
export type Jsonify<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Jsonify<U>[]
    : T extends object
      ? { [K in keyof T]: Jsonify<T[K]> }
      : T;
type Res<F extends (...args: never[]) => unknown> = Jsonify<Awaited<ReturnType<F>>>;

/** GET home also says which features this customer can see (the v2 app preview, for now). */
export type Home = Res<typeof getPortalHome> & { features?: { appV2: boolean } };
export type HomeKit = Home["activeKits"][number];
/** GET/PUT profile: the customer-facing fields only (see customerProfile in the portal's mobile route). */
export type Profile = Pick<Res<typeof getProfile>, "email" | "firstName" | "lastName" | "phone" | "smsOptIn" | "customerType"> & {
  needsOnboarding: boolean;
  addresses: Pick<Res<typeof getProfile>["addresses"][number], "id" | "line1" | "line2" | "city" | "region" | "postalCode" | "isDefault">[];
};
export type Pet = Res<typeof getMyPet>;
/** A certification or other paperwork on a pet's profile. */
export type PetRecord = Res<typeof listMyPetRecords>[number];
export type PetListItem = Res<typeof listMyPets>[number];
export type Kit = Res<typeof getMyKit> & { hasReport: boolean; printableLabels: boolean; pickups: boolean };
export type PickupDays = Res<typeof getMyPickupDays>;
export type KitCheck = Res<typeof checkKitCode>;
export type LabReport = NonNullable<Res<typeof getMyLabReport>> & {
  /** Next steps for the result screen (a member's recheck points to the month 6 kit). Missing from older servers. */
  nextSteps?: Res<typeof myResultNextSteps>;
};
export type BreedAvatar = Res<typeof previewBreedAvatar>;
export type PhotoResult = Res<typeof setMyPetPhoto> | Res<typeof removeMyPetPhoto>;
/** v2 app preview (behind the APP_V2 flag on the portal). */
export type V2Home = Res<typeof getAppV2Home>;
export type V2Pet = V2Home["pets"][number];
export type V2Result = V2Home["results"][number];
/** v2 Account: the owner, and each pet with its current membership. */
export type V2Account = Res<typeof getAppV2Account>;
export type V2Kit = Res<typeof getAppV2Kit> & { hasReport: boolean; printableLabels: boolean; pickups: boolean };
/** v2 memberships and shop. Checkout links open the portal's /checkout handoff in a browser. */
export type V2Membership = Res<typeof myMemberships>[number];
/** Manage membership: one pet's membership, its kits and the store account link. */
export type V2MembershipDetail = Res<typeof myMembershipDetail>;
/** Delete account: pets whose membership renews, and the store account to cancel it in. */
export type RenewingMemberships = Res<typeof myRenewingMemberships>;
/** v2 Plan: timeline, action plan and the log card for one pet. */
/** The log card on Plan and Home: today's brush and recent entries. */
export type V2Plan = Res<typeof getAppV2Plan>;
export type V2PetLog = Res<typeof getPetLog>;
export type V2PetLogHistory = Res<typeof getPetLogHistory>;
export type V2Notifications = Res<typeof getAppV2Notifications>;
export type V2Referral = Res<typeof getReferralSummary>;
export interface V2PlanCheckout {
  priceCents: number;
  /** Complete: "complete". Essentials: one per first kit. */
  checkoutUrls: Partial<Record<"complete" | Panel, string>>;
}
export interface V2MembershipOffer {
  pet: { id: string; name: string; species: Species };
  current: V2Membership | null;
  complete: V2PlanCheckout | null;
  essentials: V2PlanCheckout | null;
}
export interface V2ShopItem {
  testType: TestType;
  priceCents: number;
  checkoutUrl: string;
}

/** An error the API sent back, with a message that's safe to show as-is. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fieldErrors?: Record<string, string[] | undefined>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  return "We couldn't reach Petwealth. Check your connection and try again.";
}

/** Absolute URL for a portal path ("/api/pets/…/photo?v=2"). Already-absolute URLs pass through. */
export function absoluteUrl(path: string): string {
  return /^https?:\/\//.test(path) ? path : `${API_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

type Method = "GET" | "POST" | "PUT" | "DELETE";

/**
 * Calls /api/mobile/v1 as the signed-in customer. Every request carries a fresh Clerk session
 * token; the portal checks it exactly like its own pages do.
 */
export function useApi() {
  const { getToken } = useAuth();

  const request = useCallback(
    async <T>(method: Method, path: string, body?: unknown): Promise<T> => {
      const token = await getToken();
      let res: Response;
      try {
        res = await fetch(`${API_URL}/api/mobile/v1/${path.replace(/^\//, "")}`, {
          method,
          headers: {
            Accept: "application/json",
            ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
      } catch {
        throw new ApiError(0, "network", "We couldn't reach Petwealth. Check your connection and try again.");
      }
      const data = (await res.json().catch(() => null)) as
        | (T & { error?: string; code?: string; fieldErrors?: Record<string, string[] | undefined> })
        | null;
      if (!res.ok) {
        throw new ApiError(res.status, data?.code ?? "server_error", data?.error ?? "Something went wrong on our side. Please try again.", data?.fieldErrors);
      }
      return data as T;
    },
    [getToken],
  );

  return useMemo(
    () => ({
      get: <T>(path: string) => request<T>("GET", path),
      post: <T>(path: string, body: unknown = {}) => request<T>("POST", path, body),
      put: <T>(path: string, body: unknown = {}) => request<T>("PUT", path, body),
      del: <T>(path: string) => request<T>("DELETE", path),
      /** Headers for files served by the portal (pet photos, labels, PDFs). */
      authHeaders: async (): Promise<Record<string, string>> => {
        const token = await getToken();
        return token ? { Authorization: `Bearer ${token}` } : {};
      },
    }),
    [request, getToken],
  );
}

/** React Query keys, so a change in one screen refreshes the others. */
export const keys = {
  home: ["home"] as const,
  profile: ["profile"] as const,
  pets: ["pets"] as const,
  pet: (id: string) => ["pets", id] as const,
  petRecords: (id: string) => ["pets", id, "records"] as const,
  kit: (code: string) => ["kits", code] as const,
  report: (code: string) => ["kits", code, "report"] as const,
  v2Home: ["v2", "home"] as const,
  v2Kit: (code: string) => ["v2", "kits", code] as const,
  v2Memberships: ["v2", "memberships"] as const,
  // Under the memberships key, so a new membership refreshes the badges too.
  v2Account: ["v2", "memberships", "account"] as const,
  v2Plan: (petId?: string) => ["v2", "plan", petId ?? ""] as const,
  // Under the plan key, so a change on either screen refreshes both.
  v2PetLog: (petId: string) => ["v2", "plan", "log", petId] as const,
  v2Notifications: ["v2", "notifications"] as const,
  v2Membership: (petId: string) => ["v2", "memberships", petId] as const,
  v2MembershipManage: (petId: string) => ["v2", "memberships", "manage", petId] as const,
  // Under the memberships key, so a cancelled membership refreshes it.
  renewingMemberships: ["v2", "memberships", "renewing"] as const,
  v2Shop: (species: string) => ["v2", "shop", species] as const,
  v2Refer: ["v2", "refer"] as const,
};
