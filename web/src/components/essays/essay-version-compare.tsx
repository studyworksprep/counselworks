"use client";
import { PanelHeading } from "@/components/cards/section-card";
import { useId, useState } from "react";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { formatDate } from "@/lib/utils";
import {
  compareSavedDrafts,
  type DraftDifference,
  type SavedEssayVersion,
} from "@/lib/essays/drafting";

/**
 * A removed run and the added run that replaces it usually end with the same
 * line break. Drawn as-is, the replacement text appears to start its own
 * paragraph. Showing the removed run without that shared trailing break keeps
 * the replacement on the line it belongs to. Display only: the comparison
 * itself still preserves exact whitespace.
 */
function tidyForDisplay(chunks: DraftDifference[]): DraftDifference[] {
  return chunks.map((chunk, i) => {
    const next = chunks[i + 1];
    if (chunk.kind !== "removed" || next?.kind !== "added") return chunk;
    const trailing = chunk.text.match(/\s*\n\s*$/)?.[0];
    if (!trailing || !next.text.endsWith(trailing)) return chunk;
    return { ...chunk, text: `${chunk.text.slice(0, -trailing.length)} ` };
  });
}

function versionLabel(v: SavedEssayVersion) {
  return `Version ${v.number}${v.latestSubmitted ? " · Latest submitted" : v.submitted ? " · Submitted" : ""} · ${formatDate(v.createdAt)}`;
}

function VersionDetail({ label, version }: { label: string; version?: SavedEssayVersion }) {
  if (!version) return null;
  return (
    <p className="text-xs leading-5 text-gray-500">
      <span className="font-medium text-gray-700">{label}:</span> saved{" "}
      {formatDate(version.createdAt)} by{" "}
      {version.authorIsViewer ? "you" : version.authorName}
      {version.note && (
        <>
          {" "}
          · <span className="italic">“{version.note}”</span>
        </>
      )}
    </p>
  );
}

export function EssayVersionCompare({
  versions,
  onRestore,
}: {
  versions: SavedEssayVersion[];
  /**
   * Puts a saved version's text back into the editor as unsaved writing. The
   * writer reviews it and saves; nothing in the saved history is changed.
   */
  onRestore?: (version: SavedEssayVersion) => void;
}) {
  const id = useId(),
    ordered = versions.toSorted((a, b) => b.number - a.number);
  const confirm = useConfirm();
  const [chosenFrom, setFrom] = useState(""),
    [chosenTo, setTo] = useState("");
  const from =
      chosenFrom ||
      ordered.find((v) => v.submitted && v.number !== ordered[0]?.number)?.id ||
      // Skip a blank starting version: comparing against it marks everything as added.
      ordered.slice(1).find((v) => v.body.trim())?.id ||
      ordered[1]?.id ||
      ordered[0]?.id ||
      "",
    to = chosenTo || ordered[0]?.id || "";
  const earlier = ordered.find((v) => v.id === from),
    later = ordered.find((v) => v.id === to);
  const beforeText = earlier?.body ?? "",
    afterText = later?.body ?? "";
  const chunks = tidyForDisplay(compareSavedDrafts(beforeText, afterText));
  if (!versions.length) return null;
  const options = ordered.map((v) => ({ value: v.id, label: versionLabel(v) }));
  async function restore(version: SavedEssayVersion) {
    if (
      await confirm({
        title: `Restore version ${version.number}?`,
        body: "Its text replaces what is in the editor now as unsaved writing. Your saved versions stay in the history, and nothing is saved until you choose Save Draft.",
        confirmLabel: "Restore text",
      })
    )
      onRestore?.(version);
  }
  return (
    <section
      className="surface p-5"
      aria-labelledby={`${id}-heading`}
    >
      <PanelHeading
        id={`${id}-heading`}
        title="Compare saved versions"
        icon="due"
        tone="slate"
      />
      <p className="mt-2 text-xs leading-5 text-gray-500">
        Recent saved versions are shown, including the latest submitted version.
        Unsaved writing is separate. Comments retain the version they refer to.
      </p>
      {versions.length < 2 ? (
        <p className="mt-3 text-sm text-gray-500">
          Save another version to compare revisions.
        </p>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Select
              id={`${id}-from`}
              label="Earlier saved version"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              options={options}
            />
            <Select
              id={`${id}-to`}
              label="Later saved version"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              options={options}
            />
          </div>
          <div className="mt-3 space-y-1">
            <VersionDetail label="Earlier" version={earlier} />
            <VersionDetail label="Later" version={later} />
          </div>
          {onRestore && earlier && (
            <div className="mt-3">
              <Button
                size="sm"
                variant="outline"
                icon="undo"
                onClick={() => restore(earlier)}
              >
                Restore version {earlier.number} to the editor
              </Button>
            </div>
          )}
          <p className="mt-3 text-xs text-gray-600">
            <span className="bg-success-50 px-1 text-success-800">
              Added text
            </span>{" "}
            ·{" "}
            <span className="bg-danger-50 px-1 text-danger-800 line-through">
              Removed text
            </span>
          </p>
          {earlier?.body === later?.body ? (
            <p className="mt-3 text-sm text-gray-500">
              No text changes between these saved versions.
            </p>
          ) : (
            // A scrolling region must be reachable by keyboard.
            <div
              role="region"
              tabIndex={0}
              className="mt-3 max-h-96 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-gray-100 p-3 text-sm leading-7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              aria-label="Saved draft changes"
            >
              {chunks.map((chunk, i) =>
                chunk.kind === "added" ? (
                  <ins
                    key={i}
                    className="bg-success-50 text-success-800 no-underline"
                  >
                    <span className="sr-only">Added: </span>
                    {chunk.text}
                  </ins>
                ) : chunk.kind === "removed" ? (
                  <del key={i} className="bg-danger-50 text-danger-800">
                    <span className="sr-only">Removed: </span>
                    {chunk.text}
                  </del>
                ) : (
                  <span key={i}>{chunk.text}</span>
                ),
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
