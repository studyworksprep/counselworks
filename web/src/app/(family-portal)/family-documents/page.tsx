import { redirect } from "next/navigation";
import { PortalDocumentBoard } from "@/components/documents/portal-document-board";
import { PageShell } from "@/components/layout/page-shell";
import { PortalUploadButton } from "@/components/portal/portal-upload-button";
import { resolveUserAndFirm } from "@/lib/auth/resolve";
import {
  getFirmTimezone,
  getFirmTodayIso,
  getParentDocuments,
  getParentOpenDocumentRequests,
  getParentStudentsForSelect,
} from "@/lib/db/queries";
import { toPortalDocuments } from "@/lib/documents/portal-board";

export default async function FamilyDocumentsPage() {
  const [ctx, timezone, todayIso, documents, students, requests] = await Promise.all([
    resolveUserAndFirm(),
    getFirmTimezone(),
    getFirmTodayIso(),
    getParentDocuments(),
    getParentStudentsForSelect(),
    getParentOpenDocumentRequests(),
  ]);

  if (!ctx || !timezone) redirect("/sign-in");

  return (
    <PageShell
      title="Family Documents"
      description="What your counselor needs, and every file your family shares."
      actions={<PortalUploadButton students={students} />}
    >
      <PortalDocumentBoard
        documents={toPortalDocuments(documents, ctx.dbUserId, timezone)}
        requests={requests}
        todayIso={todayIso}
        students={students}
      />
    </PageShell>
  );
}
