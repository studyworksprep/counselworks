import { PageShell } from "@/components/layout/page-shell";
import { PortalSettings } from "@/components/notifications/portal-settings";
import { getMyNotificationPrefs } from "@/lib/actions/notifications";

export default async function PersonalSettingsPage() {
  return (
    <PageShell title="My settings" description="Choose which emails CounselWorks sends you.">
      <PortalSettings surface="student" prefs={await getMyNotificationPrefs()} />
    </PageShell>
  );
}
