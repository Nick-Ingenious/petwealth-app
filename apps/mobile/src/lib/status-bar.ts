import Constants, { ExecutionEnvironment } from "expo-constants";

/**
 * Status bar style for Stack screen options. Expo Go's own Info.plist doesn't set
 * UIViewControllerBasedStatusBarAppearance, so react-native-screens shows a red error on every
 * screen that sets a style there. Development and store builds use our own native config and
 * keep the style; Expo Go just leaves the status bar alone.
 */
const IN_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export function statusBar(style: "light" | "dark"): { statusBarStyle?: "light" | "dark" } {
  return IN_EXPO_GO ? {} : { statusBarStyle: style };
}
