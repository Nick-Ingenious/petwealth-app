import { AppState, Linking } from "react-native";

/**
 * Opens a petwealth.com store page (checkout, the store account) in the phone's own browser, never
 * inside the app. The store runs Meta and Google ad pixels, and App Privacy says the app doesn't
 * track, so store pages must stay out of in-app browsers. Resolves when the customer comes back to
 * the app, so the caller can refresh.
 */
export async function openStore(url: string) {
  let left = false;
  let done = () => {};
  const back = new Promise<void>((resolve) => {
    done = resolve;
  });
  // Listen before opening: the app can go to the background before openURL resolves.
  const sub = AppState.addEventListener("change", (s) => {
    if (s === "background") left = true;
    else if (s === "active" && left) done();
  });
  try {
    await Linking.openURL(url);
    await back;
  } finally {
    sub.remove();
  }
}
