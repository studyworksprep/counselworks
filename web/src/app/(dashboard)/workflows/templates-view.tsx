import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { ArrowLink } from "@/components/ui/arrow-link";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { IconTile } from "@/components/ui/icon-tile";
import { LinkButton } from "@/components/ui/link-button";
import { StatusChip } from "@/components/ui/status-chip";
import { WORKFLOW_GRADE_LEVELS, WORKFLOW_TYPE_LABELS } from "@/lib/constants/workflows";
import type { WorkflowTemplateRow } from "@/lib/db/queries";
import { humanizeToken } from "@/lib/utils";

/** The sections read as a high-school timeline, then whatever has no known grade. */
const GRADE_GROUPS: { key: string; label: string }[] = [
  ...WORKFLOW_GRADE_LEVELS.map((g) => ({ key: g.value, label: g.heading })),
  { key: "_unsorted", label: "Other" },
];
const GRADES = new Set<string>(WORKFLOW_GRADE_LEVELS.map((g) => g.value));

function gradeKey(template: WorkflowTemplateRow) {
  return template.grade_level && GRADES.has(template.grade_level) ? template.grade_level : "_unsorted";
}

function TemplateCard({ template: t }: { template: WorkflowTemplateRow }) {
  return (
    <li className="surface group relative flex h-full flex-col p-5 transition-shadow hover:shadow-lift">
      <div className="flex items-start gap-3">
        <IconTile icon="workflows" size="sm" />
        <h3 className="subsection-title min-w-0 flex-1 [overflow-wrap:anywhere]">
          <Link
            className="after:absolute after:inset-0 after:rounded-xl group-hover:text-primary-700"
            href={`/workflows/${t.id}`}
          >
            {t.name}
          </Link>
        </h3>
      </div>
      {t.description && <p className="mt-3 line-clamp-3 text-sm text-gray-600">{t.description}</p>}
      <p className="meta mt-3">
        {t.step_count} step{t.step_count === 1 ? "" : "s"} ·{" "}
        {WORKFLOW_TYPE_LABELS[t.workflow_type] ?? humanizeToken(t.workflow_type)}
        {t.category && ` · ${humanizeToken(t.category)}`}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4 empty:hidden">
        {!t.is_active && <StatusChip tone="muted">Archived</StatusChip>}
        {t.is_system_template && <StatusChip tone="neutral">Built in</StatusChip>}
        {t.instantiation_scope === "student_college" && <StatusChip tone="active">Per college</StatusChip>}
        {t.active_workflow_count > 0 && (
          <ArrowLink className="relative" icon="students" href={`/workflows/${t.id}/students`}>
            {t.active_workflow_count} active
          </ArrowLink>
        )}
      </div>
    </li>
  );
}

/** The plan templates, drawn from already-loaded data. */
export function TemplatesView({ templates }: { templates: WorkflowTemplateRow[] }) {
  return (
    <PageShell
      title="Workflows"
      description="Reusable plans you can apply to a student"
      actions={<LinkButton icon="add" href="/workflows/new">New Template</LinkButton>}
    >
      {templates.length === 0 ? (
        <div className="surface">
          <EmptyState
            icon={<Icon name="workflows" className="h-6 w-6" />}
            title="No workflow templates yet"
            description="Create a template to standardize how you guide students through a phase of the process."
          />
        </div>
      ) : (
        <div className="space-y-8">
          <p className="inset text-sm text-gray-700">
            Grade plans cover the dated milestones of each year. Per-college plans are applied from a
            student&apos;s college list and timed to that school&apos;s deadline.
          </p>
          {GRADE_GROUPS.map((group) => {
            const list = templates.filter((t) => gradeKey(t) === group.key);
            if (list.length === 0) return null;
            return (
              <section key={group.key} aria-labelledby={`grade-${group.key}`}>
                <h2 id={`grade-${group.key}`} className="mb-3 text-lg font-bold text-ink-900">
                  {group.label}
                  <span className="ml-2 font-sans text-sm font-semibold text-gray-500">{list.length}</span>
                </h2>
                <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {list.map((t) => <TemplateCard key={t.id} template={t} />)}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}
