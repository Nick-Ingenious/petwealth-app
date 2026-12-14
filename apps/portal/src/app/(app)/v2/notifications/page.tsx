import { getAppV2Notifications } from "@petwealth/api";
import { NotificationSettingsForm } from "@/components/v2/notification-settings";
import { Back, Display, Eyebrow, Shell } from "@/components/v2/ui";
import { requireAppV2 } from "@/lib/app-v2";

export const metadata = { title: "Notifications" };

/** What the Petwealth app on the customer's phone may send them. Opened from Account. */
export default async function V2Notifications() {
  const ctx = await requireAppV2("/v2/notifications");
  const screen = await getAppV2Notifications(ctx);

  return (
    <Shell tab="account">
      <Back />
      <Eyebrow className="mt-6">Account</Eyebrow>
      <Display className="mt-1.5 text-[44px] lg:text-[56px]">Notifications</Display>
      <p className="mt-3 max-w-[560px] text-[15.5px] leading-[23px] text-[#4A5565]">
        Choose what the Petwealth app on your phone tells you. Kit and result updates always come by email too.
      </p>
      <NotificationSettingsForm {...screen} />
    </Shell>
  );
}
