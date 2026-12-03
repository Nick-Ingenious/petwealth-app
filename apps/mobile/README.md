# Petwealth mobile app

The customer app for iOS and Android: everything app.petwealth.com does (home, register a kit
by scanning its QR code, kit steps and FedEx codes, results and the PDF report, pets, my
information, delete account), plus push notifications.

Built with Expo (SDK 58) and Expo Router. Sign-in is the same Clerk login as the website. The app
never talks to the database: it calls the portal's JSON API at `/api/mobile/v1`
(`apps/portal/src/app/api/mobile/v1/[...path]/route.ts`), which runs the same services as the
website's pages, with the Clerk session token as a bearer token.

## Run it locally

1. Portal: start `portal-alt-port` from `.claude/launch.json` (port 3012) with the root `.env`.
2. `cp apps/mobile/.env.example apps/mobile/.env.local` and fill it in. With
   `EXPO_PUBLIC_DEV_BYPASS=1` the app skips sign-in and uses the portal's
   `AUTH_DEV_BYPASS_CUSTOMER_EMAIL` customer; no Clerk key is needed then. To try the real
   sign-in screens, set the Clerk development publishable key and leave the bypass off.
3. `pnpm --filter @petwealth/mobile ios` (builds the native app and opens the iOS Simulator; needs
   Xcode with an iOS Simulator runtime and CocoaPods: `xcodebuild -downloadPlatform iOS`,
   `brew install cocoapods`; run `pod install` with `LANG=en_US.UTF-8`) or
   `pnpm --filter @petwealth/mobile android`. Start Metro with `mobile-metro` in `.claude/launch.json`.

Checks: `pnpm --filter @petwealth/mobile typecheck` and `pnpm --filter @petwealth/mobile doctor`.

## Push notifications

The portal queues a push next to each kit email (on the way, at the lab, results ready, mail
your sample), only for customers who have the app on a device. The admin notifications cron
sends them through Expo's push service (`packages/api/src/services/push.ts`). Only Vercel
production sends to real phones; elsewhere a test sender logs instead (`PUSH_SEND=1` overrides).
Tapping a notification opens the kit (or its results).

## Releasing to the App Store and Google Play

One-time setup:

1. `npm i -g eas-cli`, `eas login` (Petwealth's Expo account), then in `apps/mobile`: `eas init`.
   This writes the EAS project id into `app.json` (`extra.eas.projectId`), which push needs.
2. Clerk dashboard (production instance): turn on **Native applications**, and add the iOS app
   (Team ID + `com.petwealth.app`) and the Android app (`com.petwealth.app` + SHA-256 from
   `eas credentials`).
3. EAS environment variables for `production` and `preview`:
   `eas env:create --name EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY --value pk_live_... --environment production --visibility plaintext`
4. Apple: create the app in App Store Connect with bundle id `com.petwealth.app`. EAS creates
   the certificates, provisioning profile and the push key on the first build.
5. Google Play: create the app with package `com.petwealth.app`, upload the first build by hand
   (Play requires that), and add a service account key for `eas submit`.
6. Universal links (QR codes on kits open the app): the portal serves
   `/.well-known/apple-app-site-association` (Team ID 5XDN9783NA) and `/.well-known/assetlinks.json`.
   For Android, set `ANDROID_APP_CERT_SHA256` on the portal's Vercel project to the app signing
   certificate's SHA-256 from Play Console (App integrity).

A kit QR link (`/activate?kit_id=…`, or the `/register?kit=…` the web redirects to) opens
"Confirm your test kit" (`kits/confirm`). Signed out, the kit waits through sign-up or sign-in
(and account setup), then that screen opens. Try it locally with
`xcrun simctl openurl booted "petwealth://activate?kit_id=FRES-001-937"`.

Each release:

```bash
cd apps/mobile
eas build --platform all --profile production
eas submit --platform ios --latest
eas submit --platform android --latest
```

The App Store listing copy and screenshots live in `store/` (`store/app-store.md`).

Store listing needs: screenshots (6.9" iPhone and a phone for Play), privacy policy URL, support
URL, and the App Privacy / Data safety answers (email, name, phone, address, pet details, photos
the customer adds; used for the service only, not tracking). A reviewer account with a
registered kit and released results helps App Review.
