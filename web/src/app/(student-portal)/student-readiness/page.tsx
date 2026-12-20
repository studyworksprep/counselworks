import { redirect } from "next/navigation";

/** Application readiness is part of My Applications: each row there opens to
 * the deadline, checklist, writing and tasks this page used to list. */
export default function StudentReadinessRedirect() {
  redirect("/student-applications");
}
