import { redirect } from "next/navigation";

/** Application readiness is part of Applications now. */
export default function FamilyReadinessIndex() {
  redirect("/family-applications");
}
