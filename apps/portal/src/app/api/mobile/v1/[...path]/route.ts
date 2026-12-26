import { after } from "next/server";
import {
  getAppV2Notifications,
  updateMedicine,
  updateNotificationSettings,
  AppError,
  addMyPetRecord,
  addMedicine,
  addPetLog,
  appCheckoutUrl,
  deleteMyPetRecord,
  deletePetLog,
  giveDose,
  getAppV2Plan,
  getPetLog,
  getPetLogHistory,
  setBrushed,
  stopMedicine,
  setPlanItemChecked,
  canSeeAppV2,
  checkoutPath,
  membershipOffer,
  myMembershipDetail,
  myMemberships,
  myRenewingMemberships,
  myResultNextSteps,
  setMonth6Panel,
  shopOffer,
  storeOptionsFromEnv,
  getReferralSummary,
  type CartForm,
  cancelMyPickup,
  getAppV2Account,
  getAppV2Home,
  getAppV2Kit,
  changeMyKitPet,
  checkKitCode,
  fedexPickupsEnabled,
  getMyPickupDays,
  scheduleMyPickup,
  completeOnboarding,
  createPet,
  deleteMyAccount,
  deleteMyPet,
  ensurePetBreedAvatar,
  getMyKit,
  getMyLabReport,
  getMyPet,
  getPortalHome,
  getProfile,
  listMyPetRecords,
  listMyPets,
  markSampleCollected,
  previewBreedAvatar,
  printableLabelsEnabled,
  registerMyKits,
  removeMyPetPhoto,
  removePushToken,
  savePushToken,
  setMyPetPhoto,
  switchMyMailerToPrintedLabel,
  updateMyPet,
  updateMyProfile,
} from "@petwealth/api";
import { CLERK_ENABLED } from "@/lib/env";
import { createMobileApi, obj, route } from "@/lib/mobile-api";
import { SPECIES, type Species } from "@petwealth/domain";

/** What the app shows on My Information and account setup; internal ids (Clerk, Shopify, old app) stay on the server. */
function customerProfile(p: Awaited<ReturnType<typeof getProfile>>) {
  return {
    email: p.email,
    firstName: p.firstName,
    lastName: p.lastName,
    phone: p.phone,
    smsOptIn: p.smsOptIn,
    customerType: p.customerType,
    needsOnboarding: !p.onboardedAt,
    addresses: p.addresses.map((a) => ({ id: a.id, line1: a.line1, line2: a.line2, city: a.city, region: a.region, postalCode: a.postalCode, isDefault: a.isDefault })),
  };
}

/** The v2 routes answer 404 to anyone the flag doesn't let in, as if they didn't exist. */
async function requireAppV2Api(ctx: Parameters<typeof canSeeAppV2>[0]) {
  if (!(await canSeeAppV2(ctx))) throw new AppError(404, "not_found", "Not found.");
}

/**
 * Petwealth mobile app API. Each route mirrors a portal page or server action and calls the
 * same service, so the app and app.petwealth.com always behave the same way.
 * Binary files (pet photos, breed pictures, FedEx labels, report PDFs) keep their existing
 * /api/... URLs, which accept the same bearer token.
 */
const handler = createMobileApi([
  // Home: profile, pets, kits in progress and finished kits (the dashboard).
  // features.appV2: whether this customer gets the v2 screens (APP_V2 flag). Older builds ignore it.
  route("GET", "home", async (ctx) => ({ ...(await getPortalHome(ctx)), features: { appV2: await canSeeAppV2(ctx) } }), { allowOnboarding: true }),

  // v2 app (Home, Results, Kits), only for customers the APP_V2 flag lets in.
  route("GET", "v2/home", async (ctx) => {
    await requireAppV2Api(ctx);
    return getAppV2Home(ctx);
  }),
  route("GET", "v2/kits/:code", async (ctx, { params }) => {
    await requireAppV2Api(ctx);
    const kit = await getAppV2Kit(ctx, params.code!);
    const hasReport = kit.status === "completed" && (await getMyLabReport(ctx, kit.code)) !== null;
    return { ...kit, hasReport, printableLabels: printableLabelsEnabled(), pickups: fedexPickupsEnabled() };
  }),

  // v2 Account: the owner, and each pet with its current membership.
  route("GET", "v2/account", async (ctx) => {
    await requireAppV2Api(ctx);
    return getAppV2Account(ctx);
  }),

  // v2 memberships and the one-off shop. Checkout links open the portal's /checkout handoff,
  // which posts the cart form to the store (the app can't post a form itself).
  route("GET", "v2/memberships", async (ctx) => {
    await requireAppV2Api(ctx);
    return { memberships: await myMemberships(ctx) };
  }),
  route("GET", "v2/membership/:petId", async (ctx, { params, origin }) => {
    await requireAppV2Api(ctx);
    const offer = await membershipOffer(ctx, params.petId!, storeOptionsFromEnv());
    const urls = (forms: Partial<Record<string, CartForm>>) => Object.fromEntries(Object.entries(forms).map(([k, f]) => [k, `${origin}${checkoutPath(f!)}`]));
    const plan = (p: typeof offer.complete) => (p ? { priceCents: p.priceCents, checkoutUrls: urls(p.forms) } : null);
    return { pet: offer.pet, current: offer.current, complete: plan(offer.complete), essentials: plan(offer.essentials) };
  }),
  // Manage membership: plan, year, kits and the month 6 pick. Billing opens the store account.
  route("GET", "v2/membership/:petId/manage", async (ctx, { params }) => {
    await requireAppV2Api(ctx);
    return myMembershipDetail(ctx, params.petId!, storeOptionsFromEnv());
  }),
  route("POST", "v2/membership/:petId/month6", async (ctx, { params, body }) => {
    await requireAppV2Api(ctx);
    return setMonth6Panel(ctx, { petId: params.petId, panel: obj(body).panel });
  }),
  route("GET", "v2/shop", async (ctx, { search, origin }) => {
    await requireAppV2Api(ctx);
    const species = search.get("species");
    const items = await shopOffer(SPECIES.includes(species as Species) ? (species as Species) : "dog", storeOptionsFromEnv());
    return { items: items.map((i) => ({ testType: i.testType, priceCents: i.priceCents, checkoutUrl: `${origin}${checkoutPath(i.form)}` })) };
  }),

  // Checkout inside the app: prefilled, and with the store's ad pixels off. Takes the same variant,
  // plan and pet as the /checkout links, which older builds (and the fallback) open in Safari.
  route("POST", "v2/checkout", async (ctx, { body }) => {
    await requireAppV2Api(ctx);
    const { variant, plan, pet } = obj(body);
    return { checkoutUrl: await appCheckoutUrl(ctx, storeOptionsFromEnv(), { variant, plan, pet }) };
  }),

  // v2 Refer a friend: the customer's code (made on first visit), friends and rewards.
  route("GET", "v2/refer", async (ctx) => {
    await requireAppV2Api(ctx);
    return getReferralSummary(ctx, storeOptionsFromEnv());
  }),

  // v2 Plan: timeline, action plan checklist and the pet's log (also Home's log card), per pet.
  route("GET", "v2/plan", async (ctx, { search }) => {
    await requireAppV2Api(ctx);
    return getAppV2Plan(ctx, search.get("pet"));
  }),
  route("GET", "v2/plan/:petId/log", async (ctx, { params }) => {
    await requireAppV2Api(ctx);
    return getPetLog(ctx, params.petId);
  }),
  route("GET", "v2/plan/:petId/history", async (ctx, { params }) => {
    await requireAppV2Api(ctx);
    return getPetLogHistory(ctx, params.petId);
  }),
  route("POST", "v2/plan/:petId/items", async (ctx, { params, body }) => {
    await requireAppV2Api(ctx);
    const b = obj(body);
    return setPlanItemChecked(ctx, { petId: params.petId, itemKey: b.itemKey, checked: b.checked });
  }),
  route("POST", "v2/plan/:petId/brush", async (ctx, { params, body }) => {
    await requireAppV2Api(ctx);
    const b = obj(body);
    return setBrushed(ctx, { petId: params.petId, day: b.day, brushed: b.brushed });
  }),
  route("POST", "v2/plan/:petId/logs", async (ctx, { params, body }) => {
    await requireAppV2Api(ctx);
    const b = obj(body);
    return addPetLog(ctx, { petId: params.petId, kind: b.kind, symptom: b.symptom, note: b.note, day: b.day, photo: b.photo, shotType: b.shotType, shotName: b.shotName, nextDueOn: b.nextDueOn, document: b.document, medicineName: b.medicineName, dose: b.dose });
  }),
  // Medicines on a schedule. Marking a dose as given puts it on the log.
  route("POST", "v2/plan/:petId/medicines", async (ctx, { params, body }) => {
    await requireAppV2Api(ctx);
    return addMedicine(ctx, params.petId, obj(body));
  }),
  route("PUT", "v2/medicines/:id", async (ctx, { params, body }) => {
    await requireAppV2Api(ctx);
    return updateMedicine(ctx, params.id, obj(body));
  }),
  route("POST", "v2/medicines/:id/stop", async (ctx, { params }) => {
    await requireAppV2Api(ctx);
    return stopMedicine(ctx, params.id);
  }),
  route("POST", "v2/medicines/:id/given", async (ctx, { params, body }) => {
    await requireAppV2Api(ctx);
    const b = obj(body);
    return giveDose(ctx, params.id, { day: b.day, time: b.time });
  }),
  route("DELETE", "v2/plan/logs/:id", async (ctx, { params }) => {
    await requireAppV2Api(ctx);
    return deletePetLog(ctx, params.id);
  }),

  // v2 Notifications: what the app may send this customer (push senders read the same settings).
  route("GET", "v2/notifications", async (ctx) => {
    await requireAppV2Api(ctx);
    return getAppV2Notifications(ctx);
  }),
  route("PUT", "v2/notifications", async (ctx, { body }) => {
    await requireAppV2Api(ctx);
    return updateNotificationSettings(ctx, body);
  }),

  // Account setup ("Step 1 of 2") for new customers.
  route("GET", "profile", async (ctx) => customerProfile(await getProfile(ctx)), { allowOnboarding: true }),
  route(
    "POST",
    "onboarding",
    async (ctx, { body }) => {
      await completeOnboarding(ctx, obj(body));
      return customerProfile(await getProfile(ctx));
    },
    { allowOnboarding: true },
  ),
  route("PUT", "profile", async (ctx, { body }) => {
    await updateMyProfile(ctx, obj(body));
    return customerProfile(await getProfile(ctx));
  }),

  // Pets.
  route("GET", "pets", (ctx) => listMyPets(ctx)),
  route("POST", "pets", async (ctx, { body }) => {
    const { photo, ...fields } = obj(body);
    const pet = await createPet(ctx, fields);
    let hasPhoto = false;
    if (typeof photo === "string" && photo) {
      // The pet is saved either way; a photo that won't upload can be added from the pet's page.
      try {
        await setMyPetPhoto(ctx, pet.id, photo);
        hasPhoto = true;
      } catch (e) {
        console.warn(`[mobile pets] photo for new pet ${pet.id} not saved: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (!hasPhoto && !pet.photoUrl) after(() => ensurePetBreedAvatar(pet.id));
    return getMyPet(ctx, pet.id);
  }),
  route("GET", "pets/:id", (ctx, { params }) => getMyPet(ctx, params.id!)),
  route("PUT", "pets/:id", async (ctx, { params, body }) => {
    const pet = await updateMyPet(ctx, params.id!, obj(body));
    if (!pet.photoUrl) after(() => ensurePetBreedAvatar(pet.id));
    return getMyPet(ctx, pet.id);
  }),
  route("DELETE", "pets/:id", async (ctx, { params }) => {
    await deleteMyPet(ctx, params.id!);
    return { ok: true };
  }),
  route("PUT", "pets/:id/photo", (ctx, { params, body }) => setMyPetPhoto(ctx, params.id!, obj(body).dataUrl)),
  // Certifications, shot records and other paperwork. The files are at /api/pet-records/:id/file.
  route("GET", "pets/:id/records", (ctx, { params }) => listMyPetRecords(ctx, params.id)),
  route("POST", "pets/:id/records", (ctx, { params, body }) => addMyPetRecord(ctx, params.id, obj(body))),
  route("DELETE", "pet-records/:id", (ctx, { params }) => deleteMyPetRecord(ctx, params.id)),
  route("DELETE", "pets/:id/photo", (ctx, { params }) => removeMyPetPhoto(ctx, params.id!)),
  route("POST", "breed-avatar", (ctx, { body }) => previewBreedAvatar(ctx, obj(body))),

  // Kits: register, follow the steps, results.
  route("POST", "kits/check", (ctx, { body }) => checkKitCode(ctx, String(obj(body).code ?? ""))),
  route("POST", "kits/register", async (ctx, { body }) => {
    const res = await registerMyKits(ctx, obj(body));
    return { firstCode: res.kits[0]!.code, codes: res.kits.map((k) => k.code) };
  }),
  route("GET", "kits/:code", async (ctx, { params }) => {
    const kit = await getMyKit(ctx, params.code!);
    const hasReport = kit.status === "completed" && (await getMyLabReport(ctx, kit.code)) !== null;
    return { ...kit, hasReport, printableLabels: printableLabelsEnabled(), pickups: fedexPickupsEnabled() };
  }),
  route("POST", "kits/:code/collected", async (ctx, { params }) => {
    await markSampleCollected(ctx, params.code!);
    return { ok: true };
  }),
  // "Wrong pet?": allowed until the lab has the sample.
  route("POST", "kits/:code/pet", (ctx, { params, body }) => changeMyKitPet(ctx, params.code!, obj(body).petId)),
  route("GET", "kits/:code/report", async (ctx, { params }) => {
    const report = await getMyLabReport(ctx, params.code!);
    if (!report) throw new AppError(404, "not_found", "Results not found.");
    // A member's recheck step points to the included month 6 kit. Older app builds ignore it.
    return { ...report, nextSteps: await myResultNextSteps(ctx, report.kitCode, report.panel, report.detected.length) };
  }),
  route("POST", "mailers/:id/printed-label", async (ctx, { params }) => {
    await switchMyMailerToPrintedLabel(ctx, params.id!);
    return { ok: true };
  }),
  // FedEx pickup from the customer's door (same services as the portal's kit page).
  route("GET", "mailers/:id/pickup-days", (ctx, { params }) => getMyPickupDays(ctx, params.id!)),
  route("POST", "mailers/:id/pickup", (ctx, { params, body }) => scheduleMyPickup(ctx, params.id!, obj(body))),
  route("POST", "mailers/:id/pickup/cancel", (ctx, { params }) => cancelMyPickup(ctx, params.id!)),

  // Push notifications: the app registers this device after sign-in and removes it on sign-out.
  route("POST", "push-tokens", (ctx, { body }) => savePushToken(ctx, obj(body))),
  route("POST", "push-tokens/remove", (ctx, { body }) => removePushToken(ctx, obj(body).token), { allowOnboarding: true }),

  // Delete account (App Store rule: accounts made in the app can be deleted in the app).
  // Before deleting: pets whose membership renews, and where to cancel it.
  route("GET", "account/memberships", (ctx) => myRenewingMemberships(ctx, storeOptionsFromEnv()), { allowOnboarding: true }),
  route(
    "POST",
    "account/delete",
    async (ctx, { body }) => {
      const result = await deleteMyAccount(ctx, { confirm: String(obj(body).confirm ?? "").trim() });
      // Remove the login too, so the old session can't come back.
      if (CLERK_ENABLED && result.clerkUserId) {
        try {
          const { clerkClient } = await import("@clerk/nextjs/server");
          await (await clerkClient()).users.deleteUser(result.clerkUserId);
        } catch (e) {
          console.error("[mobile delete-account] Clerk user deletion failed", e instanceof Error ? e.message : e);
        }
      }
      return { ok: true };
    },
    { allowOnboarding: true },
  ),
]);

export { handler as GET, handler as POST, handler as PUT, handler as DELETE };
