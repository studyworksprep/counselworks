import { SectionCard } from "@/components/cards/section-card";
import type { NotificationPrefs } from "@/lib/notifications/prefs";
import { NotificationPrefsCard } from "./prefs-card";

/** The student and family My settings pages. */
export function PortalSettings({ prefs, surface }: { prefs: NotificationPrefs; surface: "student" | "family" }) {
  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
      <div className="min-w-0 xl:col-span-2">
        <NotificationPrefsCard prefs={prefs} surface={surface} />
      </div>
      <div className="min-w-0 space-y-6">
        <SectionCard title="Always on in the app" icon="check" tone="emerald" headingId="in-app-notices">
          <p className="text-sm text-gray-700">
            The bell at the top of every page keeps showing your notifications, even when you turn an email off here.
          </p>
        </SectionCard>
        <SectionCard title="Your sign-in" icon="profile" headingId="sign-in-details">
          <p className="text-sm text-gray-700">
            To update your account details, open your picture at the top of the page and choose Manage account.
          </p>
        </SectionCard>
      </div>
    </div>
  );
}
