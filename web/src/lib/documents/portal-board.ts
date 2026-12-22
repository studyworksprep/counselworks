import { DOCUMENT_CATEGORIES, SYSTEM_DOCUMENT_CATEGORIES } from "../constants/documents";
import { firmTodayIso } from "../tasks/recurrence";
import { humanizeToken } from "../utils";

/**
 * The portal Documents pages (student and family), drawn by
 * components/documents/portal-document-board.tsx. Pure functions over rows
 * getStudentDocuments / getParentDocuments already scoped to the viewer;
 * nothing here widens what they may see, and the storage key stays behind.
 */

type PersonName = { first_name: string; last_name: string };
type Embedded = PersonName | PersonName[] | null;

export interface PortalDocumentSource {
  id: string;
  title: string;
  category: string;
  mime_type: string;
  file_size_bytes: number | null;
  created_at: string;
  uploaded_by_user_id: string;
  uploader?: Embedded;
  /** Parent rows only: whose document it is (null for the household's own). */
  student_id?: string | null;
  students?: Embedded;
}

export interface PortalDocument {
  id: string;
  title: string;
  /** Short file kind for the row's tile, e.g. "PDF". */
  kind: string;
  /** "240 KB"; null when the size was never recorded. */
  size: string | null;
  /** Day it was added, on the firm's calendar (YYYY-MM-DD). */
  day: string;
  isMine: boolean;
  uploaderName: string | null;
  studentId: string | null;
  studentName: string | null;
}

export interface PortalDocumentGroup {
  category: string;
  label: string;
  documents: PortalDocument[];
}

/** Group headings, in the order the groups are listed. */
const GROUP_LABELS: Record<string, string> = {
  transcript: "Transcripts",
  test_score: "Test scores",
  recommendation: "Recommendations",
  essay: "Essays",
  financial: "Financial",
  agreement: "Agreements",
  invoice: "Invoices",
  other: "Other",
};
const GROUP_ORDER = Object.keys(GROUP_LABELS);

/** Every known category needs a heading; checked by the unit test. */
export const KNOWN_CATEGORIES = [...DOCUMENT_CATEGORIES, ...SYSTEM_DOCUMENT_CATEGORIES].map((c) => c.value);

export function documentGroupLabel(category: string): string {
  return GROUP_LABELS[category] ?? humanizeToken(category);
}

export function formatFileSize(bytes: number | null): string | null {
  if (!bytes) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function fileKind(mimeType: string): string {
  const mime = mimeType.toLowerCase();
  if (mime === "application/pdf") return "PDF";
  if (mime.startsWith("image/")) return "Image";
  if (mime.includes("spreadsheet") || mime.includes("ms-excel") || mime === "text/csv") return "Sheet";
  if (mime.includes("presentation") || mime.includes("powerpoint")) return "Slides";
  if (mime.includes("word") || mime.includes("opendocument.text")) return "Doc";
  if (mime.startsWith("text/")) return "Text";
  return "File";
}

function fullName(value: Embedded | undefined): string | null {
  const person = Array.isArray(value) ? value[0] : value;
  return person ? `${person.first_name} ${person.last_name}`.trim() || null : null;
}

/** Rows arrive newest first and keep that order. */
export function toPortalDocuments(
  rows: PortalDocumentSource[],
  viewerUserId: string,
  timezone: string
): (PortalDocument & { category: string })[] {
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    category: row.category,
    kind: fileKind(row.mime_type),
    size: formatFileSize(row.file_size_bytes),
    day: firmTodayIso(Date.parse(row.created_at), timezone),
    isMine: row.uploaded_by_user_id === viewerUserId,
    uploaderName: fullName(row.uploader),
    studentId: row.student_id ?? null,
    studentName: fullName(row.students),
  }));
}

export function groupDocuments(
  documents: (PortalDocument & { category: string })[]
): PortalDocumentGroup[] {
  const groups = new Map<string, PortalDocument[]>();
  for (const document of documents) {
    groups.set(document.category, [...(groups.get(document.category) ?? []), document]);
  }
  const rank = (category: string) => {
    const index = GROUP_ORDER.indexOf(category);
    return index === -1 ? GROUP_ORDER.length : index;
  };
  return [...groups]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([category, rows]) => ({ category, label: documentGroupLabel(category), documents: rows }));
}

/** Open requests, soonest due first; undated ones keep their order at the end. */
export function sortRequestsByDue<T extends { due_at: string | null }>(requests: T[]): T[] {
  return [...requests].sort((a, b) => {
    if (!a.due_at || !b.due_at) return a.due_at ? -1 : b.due_at ? 1 : 0;
    return a.due_at.localeCompare(b.due_at);
  });
}
