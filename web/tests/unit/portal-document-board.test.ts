import { describe, expect, it } from "vitest";
import {
  documentGroupLabel,
  fileKind,
  formatFileSize,
  groupDocuments,
  KNOWN_CATEGORIES,
  sortRequestsByDue,
  toPortalDocuments,
  type PortalDocumentSource,
} from "@/lib/documents/portal-board";

const ZONE = "America/New_York";

function doc(id: string, over: Partial<PortalDocumentSource> = {}): PortalDocumentSource {
  return {
    id, title: id, category: "transcript", mime_type: "application/pdf", file_size_bytes: 2048,
    created_at: "2026-12-20T15:00:00Z", uploaded_by_user_id: "counselor",
    uploader: { first_name: "Ann", last_name: "Lee" }, ...over,
  };
}

describe("toPortalDocuments", () => {
  it("reads the day a file was added on the firm's calendar, not in UTC", () => {
    const [row] = toPortalDocuments([doc("evening", { created_at: "2026-12-21T02:00:00Z" })], "me", ZONE);
    expect(row.day).toBe("2026-12-20");
  });

  it("separates the viewer's own uploads and accepts either embed shape", () => {
    const rows = toPortalDocuments([
      doc("mine", { uploaded_by_user_id: "me" }),
      doc("shared", { uploader: [{ first_name: "Ann", last_name: "Lee" }], student_id: "s1", students: [{ first_name: "Sam", last_name: "Fox" }] }),
    ], "me", ZONE);
    expect(rows.map((r) => [r.isMine, r.uploaderName, r.studentId, r.studentName])).toEqual([
      [true, "Ann Lee", null, null],
      [false, "Ann Lee", "s1", "Sam Fox"],
    ]);
  });

  it("never passes the storage key to the browser", () => {
    const source = { ...doc("a"), storage_key: "firm/secret.pdf" };
    expect(JSON.stringify(toPortalDocuments([source], "me", ZONE))).not.toContain("secret");
  });
});

describe("groupDocuments", () => {
  it("lists groups in a fixed order, unknown ones last, and keeps rows newest first", () => {
    const rows = toPortalDocuments([
      doc("i", { category: "invoice" }), doc("x", { category: "travel_form" }),
      doc("t2"), doc("s", { category: "test_score" }), doc("t1"),
    ], "me", ZONE);
    expect(groupDocuments(rows).map((g) => [g.label, g.documents.map((d) => d.id)])).toEqual([
      ["Transcripts", ["t2", "t1"]],
      ["Test scores", ["s"]],
      ["Invoices", ["i"]],
      [documentGroupLabel("travel_form"), ["x"]],
    ]);
  });

  it("places every known category before unknown ones", () => {
    const rows = toPortalDocuments(["zzz", ...KNOWN_CATEGORIES].map((category) => doc(category, { category })), "me", ZONE);
    expect(groupDocuments(rows).at(-1)?.category).toBe("zzz");
  });
});

describe("file labels", () => {
  it("names common file kinds and falls back to File", () => {
    expect([
      "application/pdf", "image/png", "text/csv", "application/octet-stream",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ].map(fileKind)).toEqual(["PDF", "Image", "Sheet", "File", "Doc", "Sheet", "Slides"]);
  });

  it("formats sizes and omits unknown ones", () => {
    expect([null, 0, 900, 245_760, 1_572_864].map(formatFileSize)).toEqual([null, null, "900 B", "240 KB", "1.5 MB"]);
  });
});

describe("sortRequestsByDue", () => {
  it("puts the soonest due first and undated requests last, in their own order", () => {
    const rows = [["u1", null], ["jan", "2027-01-05"], ["u2", null], ["dec", "2026-12-20"]] as const;
    expect(sortRequestsByDue(rows.map(([id, due_at]) => ({ id, due_at }))).map((r) => r.id)).toEqual(["dec", "jan", "u1", "u2"]);
  });
});
