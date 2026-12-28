"use client";
import { ApplyPlan } from "@/components/workflows/apply-plan";
import {
  TASK_COMPLETION_MODES,
  TASK_VISIBILITY_OPTIONS,
  VISIBILITY_SHORT_LABELS,
} from "@/lib/constants/tasks";
import {
  WORKFLOW_GRADE_LEVEL_LABELS,
  WORKFLOW_STEP_TYPE_LABELS,
  WORKFLOW_STEP_TYPE_OPTIONS,
  WORKFLOW_TYPE_LABELS,
  WORKFLOW_TYPE_OPTIONS,
} from "@/lib/constants/workflows";
import { humanizeToken } from "@/lib/utils";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLink } from "@/components/ui/arrow-link";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { PageShell } from "@/components/layout/page-shell";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatusChip } from "@/components/ui/status-chip";
import { TONE_TILE } from "@/components/ui/area-tones";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Modal } from "@/components/modals/modal";
import {
  addTemplateStep,
  archiveWorkflowTemplate,
  deleteTemplateStep,
  reorderTemplateSteps,
  updateTemplateStep,
  updateWorkflowTemplate,
} from "@/lib/actions/workflows";
import type {
  WorkflowTemplateDetail,
  WorkflowTemplateStepRow,
} from "@/lib/db/queries";

const ROLE_OPTIONS = [
  { value: "counselor", label: "Counselor" },
  { value: "essay_coach", label: "Essay coach" },
  { value: "tutor", label: "Tutor" },
  { value: "student", label: "Student" },
  { value: "parent_guardian", label: "Parent / guardian" },
];

interface Props {
  template: WorkflowTemplateDetail;
  students: { id: string; name: string }[];
}

export function TemplateDetailClient({ template, students }: Props) {
  const router = useRouter();
  const confirmDialog = useConfirm();
  // `steps` runs ahead of the server while a drag or delete saves; each
  // refresh (an added or edited step) brings a new list that replaces it.
  const [steps, setSteps] = useState(template.steps);
  const [loadedSteps, setLoadedSteps] = useState(template.steps);
  if (loadedSteps !== template.steps) {
    setLoadedSteps(template.steps);
    setSteps(template.steps);
  }
  const [error, setError] = useState<string | null>(null);
  const [showEditTemplate, setShowEditTemplate] = useState(false);
  const [showAddStep, setShowAddStep] = useState(false);
  const [showApply, setShowApply] = useState(false);
  const [editingStep, setEditingStep] = useState<WorkflowTemplateStepRow | null>(null);
  const [, startTransition] = useTransition();

  const stepNamesById = useMemo(
    () => Object.fromEntries(steps.map((s) => [s.id, s.name])),
    [steps],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  function handleDragEnd(event: DragEndEvent) {
    if (!template.is_editable) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = steps.findIndex((s) => s.id === active.id);
    const newIndex = steps.findIndex((s) => s.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const next = arrayMove(steps, oldIndex, newIndex);
    setSteps(next);
    setError(null);

    startTransition(async () => {
      const result = await reorderTemplateSteps(
        template.id,
        next.map((s) => s.id),
      );
      if (result.error) {
        // Revert on error
        setSteps(steps);
        setError(result.error);
      } else {
        router.refresh();
      }
    });
  }

  async function handleDeleteStep(stepId: string) {
    if (!(await confirmDialog({ title: "Delete this step?", destructive: true, confirmLabel: "Delete" }))) return;
    startTransition(async () => {
      setError(null);
      const result = await deleteTemplateStep(stepId);
      if (result.error) {
        setError(result.error);
        return;
      }
      setSteps((prev) => prev.filter((s) => s.id !== stepId));
      router.refresh();
    });
  }

  async function handleArchive() {
    if (!(await confirmDialog({ title: "Archive this template?", body: "It can no longer be applied to students.", destructive: true, confirmLabel: "Archive" }))) return;
    const result = await archiveWorkflowTemplate(template.id);
    if (result.error) setError(result.error);
    else router.push("/workflows");
  }

  const perCollege = template.instantiation_scope === "student_college";
  const facts = [
    { label: "Type", value: WORKFLOW_TYPE_LABELS[template.workflow_type] ?? humanizeToken(template.workflow_type) },
    ...(template.grade_level
      ? [{ label: "Grade", value: WORKFLOW_GRADE_LEVEL_LABELS[template.grade_level] ?? humanizeToken(template.grade_level) }]
      : []),
    ...(template.category ? [{ label: "Category", value: humanizeToken(template.category) }] : []),
    { label: "Applies to", value: perCollege ? "One college" : "A student" },
    { label: "Source", value: template.is_system_template ? "Built in" : "Your firm" },
  ];

  return (
    <PageShell
      title={template.name}
      description={template.description ?? "Workflow template"}
      actions={
        <div className="flex flex-wrap gap-2">
          {template.is_editable && (
            <>
              <Button icon="edit"
                variant="outline"
                onClick={() => setShowEditTemplate(true)}
              >
                Edit
              </Button>
              {template.is_active && (
                <Button icon="archive" variant="outline" onClick={handleArchive}>
                  Archive
                </Button>
              )}
            </>
          )}
          {!perCollege && (
            <Button icon="workflows"
              onClick={() => setShowApply(true)}
              disabled={steps.length === 0 || !template.is_active}
            >
              Apply to student
            </Button>
          )}
        </div>
      }
    >
      <ArrowLink back href="/workflows" className="mb-5">All workflows</ArrowLink>
      {error && <Alert className="mb-5">{error}</Alert>}
      {!template.is_active && (
        <p className="callout mb-5">This template is archived. It can no longer be applied to students.</p>
      )}
      {perCollege && (
        <Alert variant="info" className="mb-5">
          Apply this plan to a specific school from the student&apos;s college
          list. It will be named for that school and timed to its application
          deadline.
        </Alert>
      )}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <SectionCard
        title="Steps"
        icon="workflows"
        headingId="template-steps"
        count={steps.length || undefined}
        className="min-w-0"
        action={
          template.is_editable && (
            <Button icon="add" size="sm" onClick={() => setShowAddStep(true)}>
              Add step
            </Button>
          )
        }
      >
        {steps.length === 0 ? (
          <SectionEmpty>
            {template.is_editable
              ? "No steps yet. Add the first one to start using this template."
              : "This template has no steps."}
          </SectionEmpty>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={steps.map((s) => s.id)}
              strategy={verticalListSortingStrategy}
            >
              <ul className="row-list">
                {steps.map((step, idx) => (
                  <StepRow
                    key={step.id}
                    step={step}
                    index={idx}
                    editable={template.is_editable}
                    prereqName={
                      step.depends_on_step_id
                        ? stepNamesById[step.depends_on_step_id]
                        : undefined
                    }
                    onEdit={() => setEditingStep(step)}
                    onDelete={() => handleDeleteStep(step.id)}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
      </SectionCard>

      <div className="min-w-0 space-y-6">
        <SectionCard title="About this template" icon="documents" tone="slate" headingId="template-about">
          <dl className="detail-grid grid-cols-2">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </SectionCard>
        <SectionCard
          title="Active plans"
          icon="students"
          headingId="template-active"
          count={template.active_workflow_count || undefined}
        >
          {template.active_workflow_count === 0 ? (
            <SectionEmpty>No students are running this plan.</SectionEmpty>
          ) : (
            <ArrowLink icon="students" href={`/workflows/${template.id}/students`}>
              See who is running it
            </ArrowLink>
          )}
        </SectionCard>
      </div>
      </div>

      <EditTemplateModal
        open={showEditTemplate}
        onClose={() => setShowEditTemplate(false)}
        template={template}
      />
      <StepFormModal
        open={showAddStep}
        onClose={() => setShowAddStep(false)}
        templateId={template.id}
        nextOrder={steps.length}
        otherSteps={steps}
      />
      <StepFormModal
        open={editingStep !== null}
        onClose={() => setEditingStep(null)}
        templateId={template.id}
        nextOrder={editingStep?.step_order ?? 0}
        otherSteps={steps.filter((s) => s.id !== editingStep?.id)}
        editing={editingStep ?? undefined}
      />
      <ApplyToStudentModal
        open={showApply}
        onClose={() => setShowApply(false)}
        templateId={template.id}
        templateName={template.name}
        students={students}
      />
    </PageShell>
  );
}

// ---------------------------------------------------------------------------
// Step row (sortable)
// ---------------------------------------------------------------------------

function StepRow({
  step,
  index,
  editable,
  prereqName,
  onEdit,
  onDelete,
}: {
  step: WorkflowTemplateStepRow;
  index: number;
  editable: boolean;
  prereqName?: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: step.id, disabled: !editable });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className="list-row items-start bg-white py-3"
    >
      {editable && (
        <button
          type="button"
          aria-label="Drag to reorder"
          className="mt-1.5 cursor-grab touch-none rounded text-gray-500 hover:text-gray-900"
          {...attributes}
          {...listeners}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
            <circle cx="5" cy="3" r="1.5" />
            <circle cx="11" cy="3" r="1.5" />
            <circle cx="5" cy="8" r="1.5" />
            <circle cx="11" cy="8" r="1.5" />
            <circle cx="5" cy="13" r="1.5" />
            <circle cx="11" cy="13" r="1.5" />
          </svg>
        </button>
      )}
      <span className={`step-badge ${TONE_TILE.amber}`} aria-hidden="true">
        {index + 1}
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-gray-900 [overflow-wrap:anywhere]">{step.name}</span>
          {!step.is_required && <StatusChip tone="muted">Optional</StatusChip>}
        </div>
        {step.description && (
          <p className="mt-1 text-sm text-gray-600">{step.description}</p>
        )}
        <p className="meta mt-1">
          {[
            WORKFLOW_STEP_TYPE_LABELS[step.step_type] ?? humanizeToken(step.step_type),
            step.default_assignee_role && `for ${formatRole(step.default_assignee_role)}`,
            step.default_due_offset_days !== null && dueLabel(step.default_due_offset_days),
            prereqName && `after "${prereqName}"`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className="meta">
          Visible to{" "}
          {(VISIBILITY_SHORT_LABELS[step.visibility_scope] ?? humanizeToken(step.visibility_scope)).toLowerCase()}
        </p>
      </div>
      {editable && (
        <div className="flex flex-shrink-0 gap-1">
          <Button type="button" size="sm" variant="ghost" icon="edit" onClick={onEdit}>
            Edit
          </Button>
          <Button type="button" size="sm" variant="ghost" icon="delete" onClick={onDelete}>
            Delete
          </Button>
        </div>
      )}
    </li>
  );
}

function formatRole(role: string): string {
  return (ROLE_OPTIONS.find((o) => o.value === role)?.label ?? humanizeToken(role)).toLowerCase();
}

function dueLabel(offset: number): string {
  if (offset === 0) return "due on the start date";
  const days = Math.abs(offset);
  return `due ${days} day${days === 1 ? "" : "s"} ${offset > 0 ? "after" : "before"} the start`;
}

// ---------------------------------------------------------------------------
// Edit template modal
// ---------------------------------------------------------------------------

function EditTemplateModal({
  open,
  onClose,
  template,
}: {
  open: boolean;
  onClose: () => void;
  template: WorkflowTemplateDetail;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateWorkflowTemplate(template.id, formData);
      if (result.error) setError(result.error);
      else {
        onClose();
        router.refresh();
      }
    });
  }

  return (
    <Modal open={open} onClose={onClose} title="Edit template">
      <form onSubmit={onSubmit} className="space-y-4">
        {error && (
          <Alert>{error}</Alert>
        )}
        <Input
          name="name"
          label="Name"
          required
          defaultValue={template.name}
        />
        <Textarea
          name="description"
          label="Description"
          rows={3}
          defaultValue={template.description ?? ""}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            name="workflow_type"
            label="Type"
            defaultValue={template.workflow_type}
            options={[
              ...WORKFLOW_TYPE_OPTIONS,
              // Keep a value typed before this was a select, so saving
              // other fields never rewrites it.
              ...(WORKFLOW_TYPE_LABELS[template.workflow_type]
                ? []
                : [
                    {
                      value: template.workflow_type,
                      label: humanizeToken(template.workflow_type),
                    },
                  ]),
            ]}
          />
          <Input
            name="category"
            label="Category"
            defaultValue={template.category ?? ""}
          />
        </div>
        <div className="form-actions">
          <Button type="submit" loading={isPending}>
            Save
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Add / edit step modal
// ---------------------------------------------------------------------------

function StepFormModal({
  open,
  onClose,
  templateId,
  nextOrder,
  otherSteps,
  editing,
}: {
  open: boolean;
  onClose: () => void;
  templateId: string;
  nextOrder: number;
  otherSteps: WorkflowTemplateStepRow[];
  editing?: WorkflowTemplateStepRow;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    if (!editing) {
      formData.set("workflow_template_id", templateId);
      formData.set("step_order", String(nextOrder));
    }
    startTransition(async () => {
      const result = editing
        ? await updateTemplateStep(editing.id, formData)
        : await addTemplateStep(formData);
      if (result.error) setError(result.error);
      else {
        onClose();
        router.refresh();
      }
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? "Edit step" : "Add step"}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {error && (
          <Alert>{error}</Alert>
        )}
        <Input
          name="name"
          label="Step name"
          required
          defaultValue={editing?.name}
          placeholder='e.g. "Draft Common App essay"'
        />
        <Textarea
          name="description"
          label="Description"
          rows={2}
          defaultValue={editing?.description ?? ""}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            name="step_type"
            label="Step type"
            defaultValue={editing?.step_type ?? "task"}
            options={[...WORKFLOW_STEP_TYPE_OPTIONS]}
          />
          <Select name="completion_mode" label="Completion requirement" defaultValue={editing?.completion_mode ?? "simple"} options={[...TASK_COMPLETION_MODES]} />
          <Input
            name="task_type"
            label="Task type"
            placeholder="e.g. essay_review"
            defaultValue={editing?.task_type ?? ""}
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            name="default_assignee_role"
            label="Default assignee"
            placeholder="Unassigned"
            defaultValue={editing?.default_assignee_role ?? ""}
            options={ROLE_OPTIONS}
          />
          <Input
            name="default_due_offset_days"
            label="Days from start"
            type="number"
            placeholder="e.g. 14"
            defaultValue={
              editing?.default_due_offset_days === null ||
              editing?.default_due_offset_days === undefined
                ? ""
                : String(editing.default_due_offset_days)
            }
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            name="depends_on_step_id"
            label="Depends on"
            placeholder="No prerequisite"
            defaultValue={editing?.depends_on_step_id ?? ""}
            options={otherSteps.map((s) => ({ value: s.id, label: s.name }))}
          />
          <Select
            name="visibility_scope"
            label="Visibility"
            defaultValue={editing?.visibility_scope ?? "staff"}
            options={[...TASK_VISIBILITY_OPTIONS]}
          />
        </div>
        <label className="check-row">
          <input
            type="checkbox"
            name="is_required"
            value="true"
            defaultChecked={editing?.is_required ?? true}
          />
          Required step
        </label>
        <div className="form-actions">
          <Button icon={editing ? undefined : "add"} type="submit" disabled={isPending}>
            {isPending ? "Saving..." : editing ? "Save" : "Add step"}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Apply to student modal
// ---------------------------------------------------------------------------

function ApplyToStudentModal({
  open,
  onClose,
  templateId,
  templateName,
  students,
}: {
  open: boolean;
  onClose: () => void;
  templateId: string;
  templateName: string;
  students: { id: string; name: string }[];
}) {
  return <Modal open={open} onClose={onClose} size="xl" trapFocus title="Apply plan">
    <ApplyPlan students={students} templates={[{id:templateId,name:templateName}]} onDone={onClose} onCancel={onClose}/>
  </Modal>;
}
