"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { Modal } from "@/components/modals/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { startMyApplication } from "@/lib/actions/applications";
import { addCollegeToMyList, searchCollegesToAdd, type AddableCollege } from "@/lib/actions/student-list";
import { APPLICATION_ROUNDS } from "@/lib/constants/applications";

const BLOCKED: Record<Exclude<AddableCollege["state"], "addable">, string> = {
  listed: "On your list",
  removed: "Removed by your counselor",
  pending: "With your counselor",
};

/**
 * "Add college" on My College List: search the catalog in a dialog and add
 * a school without leaving the page. The college joins the list right away
 * with no category; the counselor is told and assigns one.
 */
export function AddCollegeButton() {
  const id = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<AddableCollege[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const [adding, setAdding] = useState<string | null>(null);
  const [, start] = useTransition();
  const query = term.trim();

  // Search shortly after typing stops; an older answer never replaces a newer one.
  useEffect(() => {
    if (!open || query.length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      const found = await searchCollegesToAdd(query);
      if (!current) return;
      setSearching(false);
      if ("error" in found) setError(found.error);
      else { setError(""); setResults(found.results); }
    }, 250);
    return () => { current = false; clearTimeout(timer); };
  }, [open, query]);

  function close() {
    setOpen(false);
    setTerm("");
    setResults(null);
    setError("");
    setAdded([]);
  }
  function add(college: AddableCollege) {
    setAdding(college.id);
    setError("");
    start(async () => {
      const result = await addCollegeToMyList(college.id);
      setAdding(null);
      if ("error" in result) setError(result.error);
      else {
        setAdded((ids) => [...ids, college.id]);
        router.refresh();
      }
    });
  }

  return (
    <>
      <Button icon="add" onClick={() => setOpen(true)}>Add college</Button>
      <Modal open={open} onClose={close} title="Add a college to your list" trapFocus
        description="It joins your list right away. Your counselor is notified and will give it a category.">
        <div className="space-y-4">
          <Input id={id} label="Search colleges" type="search" autoComplete="off" autoFocus
            placeholder="Name or nickname, like BU or Michigan" value={term}
            onChange={(event) => setTerm(event.target.value)} />
          {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
          <div aria-live="polite">
            {query.length < 2 ? (
              <p className="meta">Type at least two letters to search.</p>
            ) : error && !results?.length ? null : results === null || (searching && !results.length) ? (
              <p className="meta">Searching…</p>
            ) : !results.length ? (
              <p className="text-sm text-gray-700">
                No colleges match. Try another spelling, or browse in{" "}
                <Link href="/student-explore" className="link">Explore colleges</Link>.
              </p>
            ) : (
              <ul className="row-list" aria-label="Matching colleges">
                {results.map((college) => {
                  const done = added.includes(college.id);
                  return (
                    <li key={college.id} className="list-row flex items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block font-medium text-ink-900">{college.name}</span>
                        {college.location && <span className="meta block">{college.location}</span>}
                      </span>
                      {done ? (
                        <span role="status" className="shrink-0 text-sm font-medium text-success-700">Added</span>
                      ) : college.state !== "addable" ? (
                        <span className="meta shrink-0">{BLOCKED[college.state]}</span>
                      ) : (
                        <Button size="sm" variant="outline" className="shrink-0" loading={adding === college.id}
                          disabled={adding !== null} aria-label={`Add ${college.name}`} onClick={() => add(college)}>
                          Add
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="flex justify-end">
            <Button variant="outline" onClick={close}>Done</Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

const rounds = APPLICATION_ROUNDS.map(({ value, label }) => ({ value, label }));

/**
 * Sends a college from the list into Applications: the student picks the
 * round and the application is created with that round's estimated
 * deadline. From then on its steps are tracked on Applications.
 */
export function StartApplicationButton({ studentCollegeId, collegeName, round, compact }: {
  studentCollegeId: string;
  collegeName: string;
  /** The round already on the list entry, if any. */
  round: string | null;
  /** A small text button, for a table cell. */
  compact?: boolean;
}) {
  const id = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(round && rounds.some((r) => r.value === round) ? round : "rd");
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  function submit() {
    setError("");
    start(async () => {
      const result = await startMyApplication(studentCollegeId, choice);
      if ("error" in result) setError(result.error);
      else router.push(`/student-applications#application-${result.id}`);
    });
  }

  return (
    <>
      <Button size="sm" variant={compact ? "ghost" : "outline"} icon="applications"
        aria-label={`Start application to ${collegeName}`} onClick={() => setOpen(true)}>
        Start application
      </Button>
      <Modal open={open} onClose={() => !pending && setOpen(false)} title={`Start your application to ${collegeName}`} trapFocus
        description="This moves the college into Applications, where you track its deadline and steps. Your counselor is notified.">
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); submit(); }}>
          <Select id={id} label="Application round" options={rounds} value={choice} disabled={pending}
            onChange={(event) => setChoice(event.target.value)} />
          <p className="meta">The deadline starts as an estimate for this round. Your counselor confirms the exact date.</p>
          {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" loading={pending}>Start application</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/**
 * "Add to my list" on a college card in Explore: one press, no dialog. The
 * same action as the Add college dialog, so the counselor is notified and
 * sets the category. The page refreshes to show the college as listed.
 */
export function AddToMyListButton({ collegeId, collegeName }: { collegeId: string; collegeName: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <div>
      <Button size="sm" icon="add" loading={pending} aria-label={`Add ${collegeName} to my list`} onClick={() => {
        setError("");
        start(async () => {
          const result = await addCollegeToMyList(collegeId);
          if ("error" in result) setError(result.error);
          else router.refresh();
        });
      }}>Add to my list</Button>
      {error && <p role="alert" className="mt-1 text-sm text-danger-700">{error}</p>}
    </div>
  );
}
