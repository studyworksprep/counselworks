import { getReviewQueueState } from "@/lib/tasks/review-queue";
import { redirect } from "next/navigation";
import {
  getRecentActivity,
  getUpcomingMeetingsForUser,
  getTodayAgenda,
} from "@/lib/db/queries";
import { resolveUserAndFirm, isFirmWideRole } from "@/lib/auth/resolve";
import { getDb } from "@/lib/db/client";
import {
  getCounselorDashboardStats,
  getFirmDashboardStats,
} from "@/modules/reports/service";
import { DashboardView } from "./dashboard-view";

export default async function DashboardPage() {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return redirect("/sign-in");

  const db = getDb();
  const [activity, meetings, agenda, reviews] = await Promise.all([
    getRecentActivity(),
    getUpcomingMeetingsForUser(),
    getTodayAgenda(),
    getReviewQueueState(),
  ]);
  const shared = {
    activity,
    meetings,
    agenda,
    reviewCount: reviews.available ? reviews.tasks.length : null,
  };

  return isFirmWideRole(ctx.role) ? (
    <DashboardView
      {...shared}
      firmWide
      stats={await getFirmDashboardStats(db, ctx.firmId)}
    />
  ) : (
    <DashboardView
      {...shared}
      firmWide={false}
      stats={await getCounselorDashboardStats(db, ctx.firmId, ctx.dbUserId)}
    />
  );
}
