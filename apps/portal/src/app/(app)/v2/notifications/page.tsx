import { NotificationSettings } from "@/components/v2/notification-settings";
import { Back, Display, Eyebrow, MockNote, Shell } from "@/components/v2/ui";
import { requireMockups } from "@/lib/mockups";

export const metadata = { title: "Notifications (v2 mockup)" };

/** Notification settings, opened from Profile. The lock-screen preview lives at /v2/nudges. */
export default async function V2Notifications() {
  requireMockups();
  return (
    <Shell tab="profile">
      <Back to="/profile" />
      <Eyebrow className="mt-6">Profile</Eyebrow>
      <Display className="mt-1 text-[44px] lg:text-[56px]">Notifications</Display>
      <div className="max-w-[640px]">
        <NotificationSettings />
      </div>
      <MockNote>
        Mockup: settings aren&apos;t saved. The test kits section only shows while a kit is waiting at home; the kit and its dates are sample data.
      </MockNote>
    </Shell>
  );
}
