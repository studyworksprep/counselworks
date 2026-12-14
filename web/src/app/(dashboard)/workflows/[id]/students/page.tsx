import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import {getActivePlanStudents} from "@/lib/db/queries";
import {PageShell} from "@/components/layout/page-shell";
export default async function ActivePlanStudents({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;const plans=await getActivePlanStudents(id);
  return <PageShell title="Students running this plan">
    <LinkButton variant="ghost" size="sm" icon="back" href={`/workflows/${id}`}>Back to template</LinkButton>
    <ul className="row-list mt-4">{plans.map(p=><li key={p.id}><Link className="row-link group" href={`/students/${p.studentId}`}><span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900">{p.name}</span><span className="meta block">{p.plan} · {p.status.replaceAll('_',' ')}</span></span><Icon name="next" className="row-arrow" /></Link></li>)}</ul>
    {!plans.length && <p className="inset mt-4 text-sm text-gray-700">No active plans in your caseload.</p>}
  </PageShell>;
}
