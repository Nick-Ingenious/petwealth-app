/**
 * Revenue mockups (refer a friend, subscriptions) are for design review only. Off unless
 * EXPO_PUBLIC_REVENUE_MOCKUPS=1 is set for a local dev run; store builds (eas.json) never set it.
 */
export const REVENUE_MOCKUPS = process.env.EXPO_PUBLIC_REVENUE_MOCKUPS === "1";
