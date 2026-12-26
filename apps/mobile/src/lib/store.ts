import { AppState, Linking } from "react-native";
import { CheckoutAppearanceType, ShopifyCheckout } from "@shopify/checkout-kit-react-native";
import type { useApi } from "@/lib/api";

const colors = {
  webViewBackgroundColor: "#FBF8F4",
  headerBackgroundColor: "#FBF8F4",
  headerTitleColor: "#19242B",
  progressIndicatorColor: "#0E4655",
};

/** Shopify's checkout sheet. Its diagnostics stay off: App Privacy doesn't list any. */
const sheet = new ShopifyCheckout({
  title: "Checkout",
  preloading: false,
  telemetry: false,
  appearance: { type: CheckoutAppearanceType.storefront, colors: { ios: colors, android: colors } },
});

/**
 * Checkout in a sheet over the app. `link` is the `/checkout?variant=&plan=&pet=` link the API gives
 * each product; the server turns it into a checkout with the customer's details filled in and the
 * store's ad pixels off. Only that checkout may open in the app, because App Privacy says the app
 * doesn't track. If it can't be made, `link` opens in the phone's browser instead. Links inside
 * checkout (the store, policies) open there too. Resolves once the customer is back in the app.
 */
export async function openCheckout(api: ReturnType<typeof useApi>, link: string) {
  const q = new URL(link).searchParams;
  let url: string;
  try {
    const res = await api.post<{ checkoutUrl: string }>("v2/checkout", { variant: q.get("variant"), plan: q.get("plan"), pet: q.get("pet") });
    url = res.checkoutUrl;
  } catch {
    return openStore(link);
  }
  const outcome = await new Promise<"closed" | "failed">((resolve) => {
    let started = false;
    let failed = false;
    sheet.present(url, {
      linkAction: "handled",
      onLinkClick: ({ url: to }) => void Linking.openURL(to),
      onStart: () => {
        started = true;
      },
      onFail: () => {
        failed = true;
      },
      onDismiss: () => resolve(failed && !started ? "failed" : "closed"),
    });
  });
  // Checkout never loaded: use the browser. Once it has started, don't risk a second order.
  if (outcome === "failed") await openStore(link);
}

/**
 * Opens a petwealth.com page (the store account, or checkout when the sheet can't) in the phone's
 * own browser, never inside the app: those pages run Meta and Google ad pixels. Resolves when the
 * customer comes back to the app, so the caller can refresh.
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
