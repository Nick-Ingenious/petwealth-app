import { useCallback, useSyncExternalStore } from "react";
import { router, useFocusEffect } from "expo-router";
import { normalizeKitCode } from "@petwealth/domain";

/**
 * A kit scanned with the phone's camera before the customer could see it: signed out, or still
 * finishing account setup. Held here until they're in, then the confirm screen opens.
 * In memory only: sign-in and sign-up both happen inside the app, so it lives long enough.
 */
let pending: string | null = null;
const listeners = new Set<() => void>();

function set(code: string | null) {
  if (pending === code) return;
  pending = code;
  listeners.forEach((l) => l());
}

/** Cleans a kit code from a link (`?kit_id=`, `?kit=`); empty when there's nothing usable. */
export function cleanKitCode(raw: unknown): string {
  return normalizeKitCode(String(raw ?? "")).replace(/[^A-Z0-9-]/g, "").slice(0, 20);
}

export function setPendingKit(code: string) {
  set(cleanKitCode(code) || null);
}

export function usePendingKit(): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => pending,
  );
}

/**
 * On the home screen: once the customer is in, open the kit they scanned. Waits until that screen
 * is in front and `ready`, because a home about to redirect would replace the kit it just opened.
 */
export function useOpenPendingKit(ready = true) {
  const code = usePendingKit();
  useFocusEffect(
    useCallback(() => {
      if (!code || !ready) return;
      set(null);
      router.push({ pathname: "/kits/confirm", params: { code } });
    }, [code, ready]),
  );
}
