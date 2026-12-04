# App Store listing (iOS 1.0)

Copy for App Store Connect. Character limits are Apple's; counts are checked. Facts follow
`.claude/skills/petwealth-design/references/copy-and-claims.md`. Anya signs off before submission.

## App Information

| Field | Value |
|---|---|
| Name (30) | Petwealth |
| Subtitle (30) | At-home pet health testing |
| Primary category | Lifestyle |
| Secondary category | Health & Fitness |
| Privacy Policy URL | https://petwealth.com/policies/privacy-policy |
| Support URL | https://petwealth.com/pages/contact |
| Marketing URL (optional) | https://petwealth.com/ |
| Copyright | 2026 Petwell Inc |

## Version 1.0

### Promotional text (170, can change any time without a new build)

Scan your kit's QR code with your iPhone camera to register it in seconds. Results in 24 to 48 hours once your sample reaches our lab.

### Keywords (100, comma separated, no spaces; words already in the name or subtitle are left out)

dog,cat,fecal,oral,respiratory,vet,lab,results,kit,stool,puppy,kitten,wellness,parvo,giardia,pcr

### Description (4000)

Love, backed by science.

Petwealth brings vet-grade health testing home for your dog or cat. Collect a sample in minutes, send it to our lab with the prepaid return label, and see clear results right here in the app.

REGISTER IN SECONDS
Scan the QR code on your kit with your iPhone camera and the app opens ready to go. Confirm your kit, choose your pet, and you're set.

FOLLOW EVERY STEP
Simple collection guides for fecal, oral and respiratory kits. Your FedEx return code lives in the app, and we'll let you know when it's time to mail your sample, when it reaches our lab, and when results are ready.

RESULTS YOU CAN ACT ON
Results in 24 to 48 hours*, in plain language. See what we tested for and what we found. Download the full PDF report and share it with your vet.

ALL YOUR PETS IN ONE PLACE
A profile for each pet, with every kit and result together.

THE SAME METHOD VETERINARY LABS USE
All of our panels use PCR, the same method used by veterinary reference labs, which makes our tests 99.99% accurate. Every sample is processed in our own lab in Addison, Texas.

Petwealth kits are available at petwealth.com. Sign in with the same account you use on app.petwealth.com.

*Once your sample reaches our lab.

## App Review Information

- Sign-in required: yes. Use the App Store review demo account (credentials go in App Store Connect only, never in this file).
- Attachment: the screen recording (see "Screen recording for App Review" below).
- Notes (Apple asked for all six points after the first review, 2026-12-04). Replace [SPARE KIT ID] with an unregistered kit ID before pasting:

```text
1. SCREEN RECORDING
Attached to this submission. Recorded on an iPhone running the latest iOS. It starts at app launch and shows: creating an account, signing in, registering a kit, a kit's collection steps, results, pets, push notification settings, signing out, and deleting an account.

2. PURPOSE AND AUDIENCE
Petwealth is the companion app for Petwealth's at-home pet health test kits. Dog and cat owners buy a physical sample collection kit (fecal, oral or respiratory) at petwealth.com. In the app they register the kit to a pet, follow the collection steps, mail the sample to our lab in Addison, Texas with the prepaid return label, and read the results. It answers whether a pet carries common pathogens without a clinic visit, and gives the owner a clear report to share with their vet. Audience: adult dog and cat owners.

3. HOW TO ACCESS THE MAIN FEATURES
Sign in with the demo account in Sign-In Information (email and password; Sign in with Apple and Google are also offered). The account has a dog (Maple) and a cat (Juniper) with four released results.
- Home: every kit and its status. Tap a kit with results to open the report; the download icon saves the PDF.
- Menu (top right): My Information (profile, notification settings), Manage Pets, Register New Test Kit, Sign out, Delete account.
- Register a kit: Menu > Register New Test Kit, then scan the QR code on a kit tube or type a kit ID. A spare kit ID for review: [SPARE KIT ID].
- Delete account: Menu > Delete account, type DELETE, confirm. This deletes the login, the pets and their photos, and removes the name, email and phone number from our records.
No purchases, subscriptions or paid features exist in the app. Kits are physical goods sold on petwealth.com.
Pet names and photos are private to the account and never shown to other users, so the app has no shared user content to report or block.

4. EXTERNAL SERVICES
- Clerk: sign-in, Sign in with Apple and Google, account deletion
- Petwealth API on Vercel with a Postgres database: kits, pets and results
- Expo push service and Apple Push Notification service: kit status notifications
- FedEx: prepaid return labels and tracking
- Resend (email) and Twilio (text messages): kit status messages
- Anthropic Claude: drafts result summaries that our staff review and edit before any customer sees them
- Vercel AI Gateway image model: a breed illustration used as the avatar for pets without a photo
- Pawp: an optional link to a licensed tele-vet service

5. REGIONAL DIFFERENCES
The app works the same in every region. Kits are sold and shipped in the United States only, so the app is useful only to US customers.

6. REGULATED INDUSTRY
Petwealth tests animal samples only. The app collects no human health data and gives no diagnosis: results tell the owner which pathogens were or were not detected and encourage them to share the report with their veterinarian. Samples are processed in Petwealth's own lab in Addison, Texas. The app contains no protected third-party material.
```

### Screen recording for App Review

Record on a physical iPhone on the latest iOS (Control Center > Screen Recording). Keep it under about 3 minutes. Use a fresh email for the new account, not the demo account.

1. Start on the home screen, tap the Petwealth icon (the recording must begin at launch).
2. Create an account: Create an account, enter the email, password and the code from the email, then the account setup steps.
3. Register a kit: scan a real kit's QR code with the camera (or Menu > Register New Test Kit and type the ID), choose or add a pet, confirm.
4. Open the kit: show the collection steps and the return label code.
5. Sign out (Menu > Sign out), then sign in to the demo account.
6. Open a kit with results: scroll the report, open Care & Next Steps, tap the download icon for the PDF.
7. Menu > Manage Pets: open a pet. Menu > My Information: show the notifications section.
8. Sign out, sign in to the new account from step 2, then Menu > Delete account, type DELETE, confirm, and show the app back at the sign-in screen.

## App Privacy (data collected, all linked to the customer, none used for tracking)

| Data type | Used for |
|---|---|
| Name, email address, phone number, physical address | App functionality (account, FedEx return codes, kit updates) |
| Photos (pet photos the customer adds) | App functionality |
| User ID | App functionality |
| Device ID (push notification token) | App functionality (kit updates) |
| Other user content (pet name, species, breed, birthday) | App functionality |

Health data about people is not collected. Pet test results are stored for the service only.

## Screenshots

Required slot: **iPhone with Dynamic Island (medium display)**, 1206 x 2622, from
`screenshots/ios-6.3/`. The optional large-display slot takes the 1320 x 2868 set in
`screenshots/ios-6.9/`. Both sets are RGB with no alpha channel (App Store Connect rejects
transparency). Upload in this order:

1. `01-home.png`: home with your pets and kits
2. `02-confirm-kit.png`: scan a kit, confirm it
3. `03-kit-steps.png`: collection steps
4. `04-results.png`: results in plain language
5. `05-pathogens.png`: every pathogen we tested for

Taken on the iPhone 18 Pro Max simulator with local demo data (status bar set to 9:41). Retake
any screen that changes before submission.

## Header and search results (optional)

`header/header-5244x2950.png` (16:9, PNG, no alpha): Stone background, the logo, "Love, backed by
science." and the three dog kits (real packshots). Upload it under Header and Search Results >
Header, then turn on "Use header asset in search results" so it covers both. Everything sits in
the central area that survives the 21:9 header and 3:2 search crops; check with Preview before
saving. Source: `header/header.html` (render steps in its first comment).
