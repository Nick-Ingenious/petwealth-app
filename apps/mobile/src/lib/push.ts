import { useCallback, useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import * as Application from "expo-application";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router, type Href } from "expo-router";
import { useApi } from "./api";

/**
 * Push notifications: kit on its way, at the lab, results ready, mail your sample.
 * The portal decides when to send (same moments as the texts); this registers the
 * device and opens the kit when a notification is tapped.
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let registeredToken: string | null = null;

/** Only paths into the app, never a URL from elsewhere. */
function openPath(data: unknown) {
  const path = (data as { path?: unknown } | null)?.path;
  if (typeof path === "string" && path.startsWith("/") && !path.startsWith("//")) router.push(path as Href);
}

async function getPushToken(): Promise<string | null> {
  if (!Device.isDevice) return null; // simulators can't receive pushes
  if (Platform.OS === "android") {
    // Android 13+ only asks for permission once a channel exists.
    await Notifications.setNotificationChannelAsync("default", { name: "Kit updates", importance: Notifications.AndroidImportance.HIGH, lightColor: "#CAB3FF" });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== "granted") return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    console.warn("[push] no EAS projectId yet; run `eas init` in apps/mobile");
    return null;
  }
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

/** Sends this device's push token to the portal, once per launch. Safe to call again. */
export async function registerDevice(post: (path: string, body: unknown) => Promise<unknown>): Promise<void> {
  if (registeredToken) return;
  try {
    const token = await getPushToken();
    if (!token || registeredToken) return;
    // The version tells the portal this phone has the v2 screens, so v2 pushes (log reminders) can reach it.
    await post("push-tokens", { token, platform: Platform.OS, appVersion: Application.nativeApplicationVersion });
    registeredToken = token;
  } catch (e) {
    console.warn("[push] registration failed", e instanceof Error ? e.message : e);
  }
}

/** "on", "off" (turned off in Settings, the app can't ask again) or "ask" (never asked). */
export type PushStatus = "on" | "off" | "ask";

/** Whether notifications are allowed, checked again each time the app comes back (e.g. from Settings). */
export function usePushStatus() {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const refresh = useCallback(async () => {
    const p = await Notifications.getPermissionsAsync();
    const provisional = p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
    setStatus(p.granted || provisional ? "on" : p.canAskAgain ? "ask" : "off");
  }, []);
  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") refresh();
    });
    return () => sub.remove();
  }, [refresh]);
  return { status, refresh };
}

/** Register this device once the customer is in the app, and handle taps on notifications. */
export function usePushRegistration(enabled: boolean) {
  const api = useApi();

  useEffect(() => {
    if (!enabled) return;
    registerDevice((path, body) => api.post(path, body));
  }, [enabled, api]);

  useEffect(() => {
    if (!enabled) return;
    // Opened from a notification while the app was closed.
    const last = Notifications.getLastNotificationResponse();
    if (last?.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
      openPath(last.notification.request.content.data);
      Notifications.clearLastNotificationResponse();
    }
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) openPath(response.notification.request.content.data);
    });
    return () => sub.remove();
  }, [enabled]);
}

/** Before signing out: stop notifications to this device for this account. */
export async function unregisterPush(post: (path: string, body: unknown) => Promise<unknown>) {
  if (!registeredToken) return;
  await post("push-tokens/remove", { token: registeredToken }).catch(() => undefined);
  registeredToken = null;
}
