# App Store listing (iOS)

Copy for App Store Connect. Character limits are Apple's; counts are checked. Facts follow
`.claude/skills/petwealth-design/references/copy-and-claims.md`. The requester signs off before submission.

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

## What's New (1.0.5)

```text
- Brushing now goes in your pet's log, with a note or photo if you like
- The button for adding a pet now says "Add Pet"
```

## What's New (1.0.4)

```text
Shots, medicine and paperwork now have a home in the app.

- Log your pet's shots, with the date given, when the next one is due, and a PDF or photo of the paperwork
- Get a reminder a month before the next shot is due
- Log your pet's medicine, once or on a schedule, and get a notification when a dose is due
- Add to the log right from the full log page
- Keep certifications, vet records and other paperwork on your pet's profile, where only you can open them
- Filter the log to see just shots, notes or one symptom
- Shaking is now on the list of symptoms
- Your kit's page now says "At the lab" as soon as your sample arrives
```

## What's New (1.0.3)

```text
Meet the new Petwealth app.

- A new home for each pet, with results and kits up front
- Plan: your pet's health journey, test by test
- A daily log for your pet, now with photos
- Shop for kits and memberships right in the app
- Check which pet a kit is for when you register it, and change it if you need to
```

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
- Home: each pet, its latest result and any kit waiting. The + button (top right) registers a kit.
- Results: every test. Tap one to open the report and save the PDF.
- Plan: the pet's timeline and a daily log (symptoms, shots, medicine, notes, optional photo). Shots and medicine are records the owner types in. The app never suggests a medicine or a dose.
- Shop: test kits and yearly memberships.
- Account: pets, membership, notifications, profile, Sign out, Delete account.
- Register a kit: Home > +, then scan the QR code on a kit tube or type a kit ID. A spare kit ID for review: [SPARE KIT ID].
- Delete account: Account > Delete account, type DELETE, confirm. This deletes the login, the pets and their photos, and removes the name, email and phone number from our records.
New in 1.0.4: owners can log shots and medicine, set a reminder schedule for a medicine, and keep paperwork (a PDF or photo) on a pet's profile. Paperwork is private to the account.
Since 1.0.3, the app sells our physical test kits, one at a time or as a yearly membership (Complete or Essentials). A membership is a set of physical kits mailed to the customer and tested at our lab. Everything sold is a physical good or a service used outside the app (guideline 3.1.3(e)), so checkout is our Shopify store at petwealth.com, shown in a sheet in the app with analytics and ad tracking turned off, not In-App Purchase. No app features or digital content are sold or unlocked. Please do not complete a purchase during review: orders are real and charge the card.
Pet names and photos are private to the account and never shown to other users, so the app has no shared user content to report or block.

4. EXTERNAL SERVICES
- Shopify: checkout for kits and memberships (physical goods)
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
3. Register a kit: scan a real kit's QR code with the camera (or Home > + and type the ID), choose or add a pet, confirm.
4. Open the kit: show the collection steps and the return label code.
5. Sign out (Account > Sign out), then sign in to the demo account.
6. Open a kit with results: scroll the report, open Care & Next Steps, tap the download icon for the PDF.
7. Account: open a pet, then Notifications.
8. Sign out, sign in to the new account from step 2, then Account > Delete account, type DELETE, confirm, and show the app back at the sign-in screen.

## App Privacy (data collected, all linked to the customer, none used for tracking)

| Data type | Used for |
|---|---|
| Name, email address, phone number, physical address | App functionality (account, FedEx return codes, kit updates) |
| Photos (pet photos, log photos and photos of paperwork the customer adds) | App functionality |
| Purchases (kits and memberships bought through the Shop) | App functionality |
| User ID | App functionality |
| Device ID (push notification token) | App functionality (kit updates) |
| Other user content (pet name, species, breed, birthday, log entries, PDF records) | App functionality |

The store's web pages run ad pixels, so they never open inside the app. The one exception is checkout, which the
server creates with tracking off (`appCheckoutUrl`). The store account and any link in checkout open in the browser.

Health data about people is not collected. Pet test results are stored for the service only.

## Screenshots

Required slot: **iPhone with Dynamic Island (medium display)**, 1206 x 2622, from
`screenshots/ios-6.3/`. The optional large-display slot takes the 1320 x 2868 set in
`screenshots/ios-6.9/`. Both sets are RGB with no alpha channel (App Store Connect rejects
transparency). Upload in this order:

1. `01-home.png`: a pet's home, latest test and kit waiting
2. `02-kit-steps.png`: collection steps
3. `03-results.png`: results in plain language
4. `04-plan.png`: the pet's health journey
5. `05-shop.png`: kits in the shop

Taken on the iPhone 17 and iPhone 18 Pro Max simulators with local demo data (status bar set to 9:41). Retake
any screen that changes before submission.

## Header and search results (optional)

`header/header-5244x2950.png` (16:9, PNG, no alpha): Stone background, the logo, "Love, backed by
science." and the three dog kits (real packshots). Upload it under Header and Search Results >
Header, then turn on "Use header asset in search results" so it covers both. Everything sits in
the central area that survives the 21:9 header and 3:2 search crops; check with Preview before
saving. Source: `header/header.html` (render steps in its first comment).
