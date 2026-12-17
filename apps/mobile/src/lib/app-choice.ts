import { useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";

/**
 * Whether this person switched back to the current app from the new one. The new app opens by
 * default for anyone the portal's APP_V2 flag lets in; "Switch back" stores the choice on the
 * device, and "Try the new app" clears it.
 */
const KEY = "app_choice";
let classic: boolean | undefined;
const listeners = new Set<(v: boolean) => void>();

/** undefined while the stored choice loads (once per launch). */
export function useChoseClassic(): boolean | undefined {
  const [value, setValue] = useState(classic);
  useEffect(() => {
    listeners.add(setValue);
    if (classic === undefined) {
      SecureStore.getItemAsync(KEY)
        .then((v) => setChoseClassic(v === "classic", false))
        .catch(() => setChoseClassic(false, false));
    }
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return value;
}

export function setChoseClassic(v: boolean, save = true) {
  classic = v;
  for (const l of listeners) l(v);
  if (save) (v ? SecureStore.setItemAsync(KEY, "classic") : SecureStore.deleteItemAsync(KEY)).catch(() => {});
}
