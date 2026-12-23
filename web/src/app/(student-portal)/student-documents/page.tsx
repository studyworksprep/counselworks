import { redirect } from "next/navigation";
import { PortalDocumentBoard } from "@/components/documents/portal-document-board";
import { PageShell } from "@/components/layout/page-shell";
import { PortalUploadButton } from "@/components/portal/portal-upload-button";
import { resolveUserAndFirm } from "@/lib/auth/resolve";
import {
  getFirmTimezone,
  getFirmTodayIso,
  getStudentDocuments,
  getStudentOpenDocumentRequests,
} from "@/lib/db/queries";
import { toPortalDocuments } from "@/lib/documents/portal-board";

export default async function StudentDocumentsPage() {
  const [ctx, timezone, todayIso, documents, requests] = await Promise.all([
    resolveUserAndFirm(),
    getFirmTimezone(),
    getFirmTodayIso(),
    getStudentDocuments(),
    getStudentOpenDocumentRequests(),
  ]);

  if (!ctx || !timezone) redirect("/sign-in");

  return (
    <PageShell
      title="My Documents"
      description="What your counselor needs from you, and every file you share."
      actions={<PortalUploadButton />}
    >
      <PortalDocumentBoard
        documents={toPortalDocuments(documents, ctx.dbUserId, timezone)}
        requests={requests}
        todayIso={todayIso}
      />
    </PageShell>
  );
}
