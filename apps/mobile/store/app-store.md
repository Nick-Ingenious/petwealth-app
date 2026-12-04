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
- Notes:

  > Petwealth is the companion app for our at-home pet health test kits (physical products sold at petwealth.com). The demo account has a dog with a registered kit, a kit on its way to our lab, and a kit with released results, so every screen has data. Kits are registered by scanning the QR code on the sample tube; to try it without a kit, tap Register New Kit and enter a kit ID by hand. No purchases happen in the app.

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
