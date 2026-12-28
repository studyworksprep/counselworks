"use client";

import { STAFF_ROLE_LIST, isStaffRole, isActiveStaffMember, staffRoleLabel } from "@/lib/constants/roles";
import { AGREEMENT_PLACEHOLDERS } from "@/lib/agreements/render";
import { useState, useTransition } from "react";
import { format, parseISO } from "date-fns";
import { PageShell } from "@/components/layout/page-shell";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusChip } from "@/components/ui/status-chip";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { useRouter } from "next/navigation";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import {
  updateFirmProfile,
  updateBranding,
  updateMemberRole,
  removeMember,
  inviteStaffMember,
  updateRoundDeadlineDefaults,
  updateDefaultWorkflow,
} from "@/lib/actions/settings";
import {
  APPLICATION_ROUNDS,
  DEFAULT_ROUND_ANCHORS,
  parseRoundAnchorOverrides,
} from "@/lib/constants/applications";
import {
  saveAgreementTemplate,
  updateAgreementGating,
  updateProposalAgreementTemplate,
} from "@/lib/actions/agreements";
import { startStripeOnboarding } from "@/lib/actions/billing";
import { deriveOnboardingState } from "@/lib/payments/status";
import { CatalogAutoApprovalCard } from "./catalog-auto-approval-card";
import { NotificationPrefsCard } from "@/components/notifications/prefs-card";
import { BookingAvailabilityCard } from "@/components/meetings/booking-availability-card";
import type { BookingSettingsRow, BookingWindowRow } from "@/lib/db/queries";
import { CalendarFeedCard } from "@/components/calendar/feed-card";
import type { NotificationPrefs } from "@/lib/notifications/prefs";
import { Textarea } from "@/components/ui/textarea";
import { humanizeToken } from "@/lib/utils";

interface AgreementTemplateRow {
  id: string;
  name: string;
  body: string;
}

interface FirmData {
  firm: {
    id: string;
    name: string;
    slug: string;
    status: string;
    plan_type: string;
  } | null;
  settings: {
    branding_logo_url: string | null;
    primary_color: string | null;
    calendar_feeds_enabled?: boolean;
    round_deadline_defaults_json?: unknown;
    require_signed_agreement?: boolean;
    proposal_agreement_template_id?: string | null;
  } | null;
  role: string;
  members: {
    id: string;
    role: string;
    status: string;
    joined_at: string | null;
    user_id: string;
    name: string;
    email: string;
  }[];
}

const ADMIN_ROLES = new Set(["firm_owner", "firm_admin"]);

// ---------------------------------------------------------------------------
// Profile Section
// ---------------------------------------------------------------------------
function ProfileSection({ firm }: { firm: FirmData["firm"] }) {
  const [message, setMessage] = useState<{ error?: string; saved?: true } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateFirmProfile(formData);
      setMessage(result.error ? { error: result.error } : { saved: true });
    });
  }

  return (
    <SectionCard title="Firm Profile" icon="firm" headingId="firm-profile">
        <form onSubmit={handleSubmit} className="space-y-4">
          {message && <Alert variant={message.error ? "error" : "success"}>{message.error ?? "Saved"}</Alert>}
          <Input
            id="profile-name"
            name="name"
            label="Firm Name"
            defaultValue={firm?.name ?? ""}
            required
          />
          <dl className="detail-grid">
            <div>
              <dt>Short name</dt>
              <dd>{firm?.slug ?? "—"}</dd>
            </div>
            <div>
              <dt>Plan</dt>
              <dd>{humanizeToken(firm?.plan_type ?? "free")}</dd>
            </div>
          </dl>
          <Button type="submit" loading={isPending}>
            Save Changes
          </Button>
        </form>
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------
// Invite Staff Modal
// ---------------------------------------------------------------------------
function InviteStaffModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await inviteStaffMember(formData);
      if (result.error) {
        setError(result.error);
      } else {
        setSuccess(true);
        setTimeout(() => {
          setSuccess(false);
          onClose();
        }, 1500);
      }
    });
  }

  function handleClose() {
    setError(null);
    setSuccess(false);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Invite Staff Member"
      description="Add a new counselor, coach, or tutor to your firm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert>{error}</Alert>
        )}
        {success && (
          <Alert variant="success">Staff member added successfully!</Alert>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input id="invitestaff-first_name" name="first_name" label="First Name" placeholder="Jane" required />
          <Input id="invitestaff-last_name" name="last_name" label="Last Name" placeholder="Smith" required />
        </div>

        <Input id="invitestaff-email" name="email" label="Email" type="email" placeholder="jane@example.com" required />

        <Select
          id="invitestaff-role"
          name="role"
          label="Role"
          required
          defaultValue="counselor"
          options={STAFF_ROLE_LIST.filter((role) => role !== "firm_owner").map((role) => ({
            value: role, label: staffRoleLabel(role),
          }))}
        />

        <div className="form-actions">
          <Button icon="add" type="submit" disabled={isPending || success}>
            {isPending ? "Adding..." : "Add Staff Member"}
          </Button>
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Staff Section
// ---------------------------------------------------------------------------
function StaffSection({ members, role }: { members: FirmData["members"]; role: string }) {
  const isOwner = role === "firm_owner";
  const confirmDialog = useConfirm();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showInvite, setShowInvite] = useState(false);

  function handleRoleChange(membershipId: string, role: string) {
    startTransition(async () => {
      const result = await updateMemberRole(membershipId, role);
      setError(result.error ?? null);
    });
  }

  async function handleRemove(member: FirmData["members"][number]) {
    if (
      !(await confirmDialog({
        title: `Remove ${member.name} from the firm?`,
        body: "They lose access to CounselWorks. Their past work stays.",
        destructive: true,
        confirmLabel: "Remove",
      }))
    ) {
      return;
    }
    startTransition(async () => {
      const result = await removeMember(member.id);
      setError(result.error ?? null);
    });
  }

  const activeMembers = members.filter(isActiveStaffMember);

  return (
    <SectionCard
      title="Staff Management"
      icon="assign"
      headingId="staff-management"
      action={
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-600">{`${activeMembers.length} member${activeMembers.length === 1 ? "" : "s"}`}</span>
          <Button icon="add" size="sm" onClick={() => setShowInvite(true)}>
            Add Staff
          </Button>
        </div>
      }
    >
        {error && <Alert className="mb-3">{error}</Alert>}
        {activeMembers.length === 0 ? (
          <SectionEmpty>No staff members yet.</SectionEmpty>
        ) : (
          <ul className="row-list">
            {activeMembers.map((m) => (
              <li key={m.id} className="list-row">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="text-sm font-semibold text-gray-900">{m.name}</p>
                  <p className="meta break-all">{m.email}</p>
                  {m.joined_at && <p className="meta">Joined {format(parseISO(m.joined_at), "MMM d, yyyy")}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isOwner && isStaffRole(m.role) ? (
                    <select
                      aria-label={`Role for ${m.name}`}
                      value={m.role}
                      disabled={isPending}
                      onChange={(e) => handleRoleChange(m.id, e.target.value)}
                      className="control"
                    >
                      {STAFF_ROLE_LIST.map((staffRole) => (
                        <option key={staffRole} value={staffRole}>{staffRoleLabel(staffRole)}</option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-sm text-gray-700">{staffRoleLabel(m.role)}</span>
                  )}
                  {isOwner && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="delete"
                      disabled={isPending}
                      aria-label={`Remove ${m.name}`}
                      onClick={() => handleRemove(m)}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

      <InviteStaffModal
        open={showInvite}
        onClose={() => setShowInvite(false)}
      />
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------
// Branding Section
// ---------------------------------------------------------------------------
function BrandingSection({ settings }: { settings: FirmData["settings"] }) {
  const [message, setMessage] = useState<{ error?: string; saved?: true } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateBranding(formData);
      setMessage(result.error ? { error: result.error } : { saved: true });
    });
  }

  return (
    <SectionCard title="Branding" icon="adjust" headingId="branding">
        <form onSubmit={handleSubmit} className="space-y-4">
          {message && <Alert variant={message.error ? "error" : "success"}>{message.error ?? "Saved"}</Alert>}
          <Input
            id="branding-logo_url"
            name="logo_url"
            label="Logo URL"
            placeholder="https://..."
            defaultValue={settings?.branding_logo_url ?? ""}
          />
          <div>
            <label htmlFor="branding-color" className="field-label">
              Primary Color
            </label>
            <input
              id="branding-color"
              name="primary_color"
              type="color"
              defaultValue={settings?.primary_color ?? "#2563eb"}
              className="control h-10 w-20 cursor-pointer p-1"
            />
          </div>
          <Button type="submit" loading={isPending}>
            Update Branding
          </Button>
        </form>
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------
// Round deadline defaults (fix plan 8.7)
// ---------------------------------------------------------------------------
function DeadlineDefaultsSection({
  settings,
}: {
  settings: FirmData["settings"];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const overrides = parseRoundAnchorOverrides(
    settings?.round_deadline_defaults_json
  );

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateRoundDeadlineDefaults(formData);
      if (result.error) setError(result.error);
      else {
        setSaved(true);
        router.refresh();
      }
    });
  }

  return (
    <SectionCard title="Application Deadline Defaults" icon="due" headingId="application-deadline-defaults">
        <p className="mb-4 text-sm text-gray-600">
          Applications created without an explicit deadline anchor to these
          month/day defaults for the student&apos;s class year. Every date
          stays editable per application.
        </p>
        <form onSubmit={handleSubmit} className="space-y-3">
          {error && (
            <Alert>{error}</Alert>
          )}
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 min-[26rem]:grid-cols-2 sm:grid-cols-3">
            {APPLICATION_ROUNDS.map((round) => {
              const current =
                overrides[round.value] ??
                DEFAULT_ROUND_ANCHORS[round.value] ??
                null;
              return (
                <div key={round.value}>
                  <p className="field-label">{round.label}</p>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      name={`${round.value}_month`}
                      min={1}
                      max={12}
                      defaultValue={current?.month ?? ""}
                      placeholder="MM"
                      aria-label={`${round.label} month`}
                      className="control w-16"
                    />
                    <span className="text-gray-500">/</span>
                    <input
                      type="number"
                      name={`${round.value}_day`}
                      min={1}
                      max={31}
                      defaultValue={current?.day ?? ""}
                      placeholder="DD"
                      aria-label={`${round.label} day`}
                      className="control w-16"
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-3 pt-1">
            <Button type="submit" loading={isPending}>
              Save Defaults
            </Button>
            {saved && (
              <span role="status" className="text-sm font-medium text-success-700">Saved</span>
            )}
          </div>
        </form>
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------
// Stripe Connect payments (fix plan 12.4)
// ---------------------------------------------------------------------------

export type StripeSectionStatus =
  | { kind: "unconfigured" } // no STRIPE_SECRET_KEY in this environment
  | { kind: "not_connected" }
  | { kind: "unavailable" } // account exists but Stripe couldn't be reached
  | {
      kind: "connected";
      chargesEnabled: boolean;
      detailsSubmitted: boolean;
      currentlyDue: number;
    };

function StripePaymentsSection({ status }: { status: StripeSectionStatus }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Environments without payment keys (e.g. a bare local setup) hide the
  // section entirely rather than dangling a dead button.
  if (status.kind === "unconfigured") return null;

  function handleConnect() {
    setError(null);
    startTransition(async () => {
      const result = await startStripeOnboarding();
      if ("error" in result && result.error) setError(result.error);
      // Hosted onboarding is a full-page Stripe redirect; Settings reloads
      // with live status when Stripe sends the firm back here.
      else if ("url" in result && result.url) window.location.assign(result.url);
    });
  }

  const state = deriveOnboardingState(
    status.kind === "connected" ? { connected: true, ...status } : null
  );
  const active = state === "active";

  return (
    <SectionCard title="Payments" icon="billing" headingId="payments">
        <p className="mb-4 text-sm text-gray-600">
          Families pay their engagement invoices to your firm&apos;s own
          Stripe account — your firm is the merchant of record and your name
          appears on their card statement.
        </p>
        <div className="space-y-3">
        {error && <Alert>{error}</Alert>}
        {status.kind === "unavailable" ? (
          <p className="inset text-sm text-gray-600">
            Payment status is temporarily unavailable — refresh to retry.
          </p>
        ) : active ? (
          <div className="flex items-center gap-2">
            <StatusChip tone="done">Payments active</StatusChip>
            <span className="text-sm text-gray-600">
              Your Stripe account is fully onboarded and can accept payments.
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {status.kind === "connected" ? (
              <>
                <StatusChip tone="attention">Onboarding incomplete</StatusChip>
                <span className="text-sm text-gray-600">
                  Stripe needs more information before your firm can accept
                  payments.
                </span>
              </>
            ) : (
              <span className="text-sm text-gray-600">
                Connect a Stripe account to start collecting engagement
                payments.
              </span>
            )}
            <Button icon="billing" size="sm" loading={isPending} onClick={handleConnect}>
              {status.kind === "connected"
                ? "Resume onboarding"
                : "Connect Stripe payments"}
            </Button>
          </div>
        )}
        </div>
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------
// Service agreements (fix plan 10.1)
// ---------------------------------------------------------------------------
function AgreementsSection({
  templates,
  requireSigned,
  proposalTemplateId,
}: {
  templates: AgreementTemplateRow[];
  requireSigned: boolean;
  proposalTemplateId: string | null;
}) {
  const commitWrite = useWriteRefresh();
  const [editing, setEditing] = useState<AgreementTemplateRow | null>(null);
  const [creating, setCreating] = useState(templates.length === 0);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await saveAgreementTemplate(formData);
      if (result.error) setError(result.error);
      else {
        commitWrite(() => {
          setEditing(null);
          setCreating(false);
        });
      }
    });
  }

  function handleGating(e: React.ChangeEvent<HTMLInputElement>) {
    const box = e.target;
    const checked = box.checked;
    setError(null);
    const formData = new FormData();
    if (checked) formData.set("require_signed_agreement", "on");
    startTransition(async () => {
      const result = await updateAgreementGating(formData);
      if (result.error) {
        setError(result.error);
        box.checked = !checked; // show what is actually saved
      } else commitWrite();
    });
  }

  function handleDefault(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateProposalAgreementTemplate(form);
      if (result.error) setError(result.error);
      else commitWrite();
    });
  }

  const active = editing ?? (creating ? { id: "", name: "", body: "" } : null);

  return (
    <SectionCard title="Service Agreements" icon="sign" headingId="service-agreements">
        <p className="mb-4 text-sm text-gray-600">
          The engagement letter families sign electronically during
          onboarding. Light markdown is supported (# headings, **bold**,
          - bullets, --- rules).
          Fees fill from the agreed payment plan. Student, services, lessons and
          contract-date fields fill when preparing an agreement from a proposal.
        </p>
        <div className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <details className="text-sm text-gray-600">
          <summary className="cursor-pointer font-medium text-primary-700">Available template fields</summary>
          <dl className="mt-3 space-y-2">{AGREEMENT_PLACEHOLDERS.map((p) => <div key={p.key}><dt className="inline font-mono text-xs text-gray-900">{`{{${p.key}}}`}</dt><dd className="ml-2 inline">{p.description}</dd></div>)}</dl>
        </details>

        <form key={proposalTemplateId ?? "unconfigured"} onSubmit={handleDefault} className="inset space-y-3">
          <Select id="proposal_agreement_template_id" name="proposal_agreement_template_id" label="Standard agreement for accepted proposals"
            defaultValue={proposalTemplateId ?? ""} placeholder="Choose the standard agreement"
            options={templates.map((t) => ({ value: t.id, label: t.name }))} />
          <p className="text-sm text-gray-600">Choose this once for the firm. Admins preview this agreement with each client&apos;s agreed services, fees, payment schedule and included lessons before sending.</p>
          <Button type="submit" size="sm" loading={isPending}>Save standard agreement</Button>
        </form>

        {templates.length > 0 && (
          <ul className="row-list">
            {templates.map((t) => (
              <li
                key={t.id}
                className="list-row"
              >
                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-gray-900">
                  {t.name}
                  {t.id === proposalTemplateId && <StatusChip tone="active" icon="check">Standard for proposals</StatusChip>}
                </span>
                <Button icon="edit"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setCreating(false);
                    setEditing(t);
                  }}
                >
                  Edit
                </Button>
              </li>
            ))}
          </ul>
        )}

        {!active && (
          <Button icon="add" size="sm" variant="outline" onClick={() => setCreating(true)}>
            New template
          </Button>
        )}

        {active && (
          <form key={active.id || "new"} onSubmit={handleSave} className="tile-box space-y-4 p-4">
            {active.id && (
              <input type="hidden" name="template_id" value={active.id} />
            )}
            <Input
              id="agreements-name"
              name="name"
              label="Template name"
              required
              defaultValue={active.name}
              placeholder="e.g. Comprehensive Counseling Engagement"
            />
            <Textarea
              id="agreements-body"
              name="body"
              label="Agreement text"
              required
              rows={10}
              defaultValue={active.body}
              placeholder={
                "This agreement between {{firm_name}} and {{family_name}}, dated {{date}}…"
              }
            />
            <div className="flex gap-3">
              <Button type="submit" loading={isPending}>
                Save template
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditing(null);
                  setCreating(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        <label className="option-card items-start py-3">
          <input
            type="checkbox"
            defaultChecked={requireSigned}
            onChange={handleGating}
            className="mt-0.5"
          />
          <span>
            <span className="font-semibold">
              Require a signed agreement before portal access.
            </span>{" "}
            Student and parent invitations stay blocked until the family has a
            fully executed agreement.
          </span>
        </label>
        </div>
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------
// Default workflow auto-assignment (fix plan 10.8)
// ---------------------------------------------------------------------------
function DefaultWorkflowSection({
  settings,
  templates,
}: {
  settings: FirmData["settings"];
  templates: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const current =
    ((settings as Record<string, unknown> | null)
      ?.default_workflow_template_id as string | null) ?? "";

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateDefaultWorkflow(formData);
      if (result.error) setError(result.error);
      else {
        setSaved(true);
        router.refresh();
      }
    });
  }

  return (
    <SectionCard title="Intake Automation" icon="workflows" headingId="intake-automation">
        <p className="mb-4 text-sm text-gray-600">
          Automatically start this workflow for every newly added student.
          Leave empty to assign workflows manually.
        </p>
        <form onSubmit={handleSubmit} className="space-y-3">
          {error && <Alert>{error}</Alert>}
          <Select
            id="defaultworkflow-template_id"
            name="template_id"
            label="Default workflow"
            defaultValue={current}
            placeholder="None — assign manually"
            options={templates.map((t) => ({ value: t.id, label: t.name }))}
            className="max-w-sm"
          />
          <div className="flex items-center gap-3">
            <Button type="submit" size="sm" loading={isPending}>
              Save
            </Button>
            {saved && <span role="status" className="text-sm font-medium text-success-700">Saved</span>}
          </div>
        </form>
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
export function SettingsClient({
  data,
  agreementTemplates = [],
  notificationPrefs,
  calendarFeedToken = null,
  stripeStatus = { kind: "unconfigured" },
  booking = null,
  workflowTemplates = [],
  catalogAutoApprove = null,
  catalogError = false,
}: {
  data: FirmData | null;
  agreementTemplates?: AgreementTemplateRow[];
  notificationPrefs?: NotificationPrefs;
  calendarFeedToken?: string | null;
  stripeStatus?: StripeSectionStatus;
  /** The caller's own self-booking rules (fix plan 13.1); null for non-staff. */
  booking?: { settings: BookingSettingsRow | null; windows: BookingWindowRow[] } | null;
  workflowTemplates?: { id: string; name: string }[];
  /** Null unless this firm operates the shared college catalog. */
  catalogAutoApprove?: string[] | null;
  catalogError?: boolean;
}) {
  if (!data) {
    return (
      <PageShell title="Settings" description="Your preferences, and your firm&apos;s setup if you manage it">
        <Alert>Settings couldn’t load. Refresh the page to try again.</Alert>
      </PageShell>
    );
  }

  const isAdmin = ADMIN_ROLES.has(data.role);

  return (
    <PageShell title="Settings" description="Your preferences, and your firm&apos;s setup if you manage it">
      <div className="max-w-3xl space-y-6">
        {isAdmin && (
          <nav aria-label="Settings sections" className="pill-tabs">
            <a className="pill-tab" href="#personal-settings">
              My settings
            </a>
            <a className="pill-tab" href="#firm-settings">
              Firm &amp; team administration
            </a>
          </nav>
        )}
        <section id="personal-settings" aria-labelledby="personal-settings-title" className="scroll-mt-6 space-y-6">
          <div>
            <h2 id="personal-settings-title" className="font-display text-2xl font-bold text-ink-900">
              My settings
            </h2>
            <p className="mt-1 text-sm text-gray-600">Your calendar, booking hours and notifications.</p>
          </div>
        <CalendarFeedCard
          token={calendarFeedToken}
          feedsEnabled={
            ((data.settings as Record<string, unknown> | null)
              ?.calendar_feeds_enabled as boolean | undefined) ?? true
          }
          key={String(data.settings?.calendar_feeds_enabled ?? true)}
          isAdmin={false}
        />
        {booking && (
          <BookingAvailabilityCard settings={booking.settings} windows={booking.windows} />
        )}
        {notificationPrefs && (
          <NotificationPrefsCard prefs={notificationPrefs} />
        )}
        </section>
        {isAdmin && <section id="firm-settings" aria-labelledby="firm-settings-title" className="scroll-mt-6 space-y-6 border-t border-gray-200 pt-6">
          <h2 id="firm-settings-title" className="font-display text-2xl font-bold text-ink-900">
            Firm &amp; team administration
          </h2>
          <CalendarFeedCard token={null} isAdmin adminOnly feedsEnabled={data.settings?.calendar_feeds_enabled ?? true}/>
        {isAdmin && <ProfileSection firm={data.firm} />}
        {isAdmin && <StaffSection members={data.members} role={data.role} />}
        {isAdmin && <BrandingSection settings={data.settings} />}
        {isAdmin && <DeadlineDefaultsSection settings={data.settings} />}
        {isAdmin && (
          <DefaultWorkflowSection
            settings={data.settings}
            templates={workflowTemplates}
          />
        )}
        {isAdmin && (
          <AgreementsSection
            templates={agreementTemplates}
            requireSigned={data.settings?.require_signed_agreement ?? false}
            proposalTemplateId={data.settings?.proposal_agreement_template_id ?? null}
          />
        )}
        {isAdmin && catalogAutoApprove && <CatalogAutoApprovalCard types={catalogAutoApprove} />}
        {isAdmin && catalogError && <Alert>Catalog auto-approval settings couldn’t load. Refresh to try again.</Alert>}
        {isAdmin && <StripePaymentsSection status={stripeStatus} />}
        </section>}
        {!isAdmin && (
          <p className="inset text-sm text-gray-600">
            Firm settings and staff are managed by your firm&apos;s owner or administrators.
          </p>
        )}
      </div>
    </PageShell>
  );
}
