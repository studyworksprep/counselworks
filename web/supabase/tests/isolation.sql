-- ===========================================================================
-- RLS isolation test suite (fix plan Phase 1.8)
-- ===========================================================================
-- Runs against a database with all migrations + seed/test-fixtures.sql
-- applied. Impersonates each persona by assuming the `authenticated` role
-- with a Clerk-style JWT claim, exactly as Supabase third-party auth does,
-- then asserts that tenancy and coarse role gates hold WITHOUT any
-- application-layer filters. Everything runs in one rolled-back transaction.
--
-- Personas come from supabase/seed/test-fixtures.sql (firm Alpha = a000...,
-- firm Beta = b000...).

\set ON_ERROR_STOP on

BEGIN;

-- Phase A: unresolved plans are saved but remain invisible to portal readers.
INSERT INTO tasks (id, firm_id, student_id, title, task_type, visibility_scope,
                   owner_role, owner_pending, created_by_user_id, updated_by_user_id)
VALUES ('a0000000-0000-4000-8000-000000000943', 'a0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000041', 'Unresolved ownership fixture', 'general',
        'family', 'student', true, 'a0000000-0000-4000-8000-000000000012', 'a0000000-0000-4000-8000-000000000012');

-- ---------------------------------------------------------------------------
-- Persona: Firm Alpha counselor
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claims', '{"sub":"test_clerk_alpha_counselor"}', true);
SET LOCAL ROLE authenticated;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM tasks WHERE id = 'a0000000-0000-4000-8000-000000000943') THEN
        RAISE EXCEPTION 'staff cannot inspect unresolved owner';
    END IF;
    -- Identity helpers resolve correctly.
    IF public.firm_id() IS DISTINCT FROM 'a0000000-0000-4000-8000-000000000001'::uuid THEN
        RAISE EXCEPTION 'firm_id() resolved % for alpha counselor', public.firm_id();
    END IF;
    IF NOT public.is_staff() THEN
        RAISE EXCEPTION 'is_staff() false for alpha counselor';
    END IF;

    -- Tenancy: an UNFILTERED select must return only firm Alpha rows.
    IF (SELECT count(*) FROM students) <> 1 THEN
        RAISE EXCEPTION 'alpha counselor sees % students, expected 1 (alpha only)',
            (SELECT count(*) FROM students);
    END IF;
    IF EXISTS (SELECT 1 FROM students WHERE firm_id <> public.firm_id()) THEN
        RAISE EXCEPTION 'alpha counselor can see another firm''s students';
    END IF;
    IF (SELECT count(*) FROM families) <> 1 THEN
        RAISE EXCEPTION 'alpha counselor sees % families, expected 1', (SELECT count(*) FROM families);
    END IF;
    IF (SELECT count(*) FROM firm_memberships) <> 5 THEN
        RAISE EXCEPTION 'alpha counselor sees % memberships, expected 5', (SELECT count(*) FROM firm_memberships);
    END IF;

    -- users table: no cross-firm identities (emails are PII).
    IF EXISTS (SELECT 1 FROM users WHERE email LIKE '%@beta.test') THEN
        RAISE EXCEPTION 'alpha counselor can read beta users';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM users WHERE email = 'parent1@alpha.test') THEN
        RAISE EXCEPTION 'alpha counselor cannot read own-firm parent user';
    END IF;

    -- System workflow templates remain readable.
    IF (SELECT count(*) FROM workflow_templates WHERE is_system_template) < 8 THEN
        RAISE EXCEPTION 'system workflow templates not visible (%)',
            (SELECT count(*) FROM workflow_templates WHERE is_system_template);
    END IF;

    -- Cross-firm UPDATE hits zero rows even when targeted by UUID.
    UPDATE students SET school_name = 'pwned'
        WHERE id = 'b0000000-0000-4000-8000-000000000041';
    IF FOUND THEN
        RAISE EXCEPTION 'alpha counselor updated a beta student';
    END IF;

    -- Cross-firm INSERT is rejected by WITH CHECK.
    BEGIN
        INSERT INTO students (firm_id, family_id, first_name, last_name,
                              graduation_year, created_by_user_id, updated_by_user_id)
        VALUES ('b0000000-0000-4000-8000-000000000001',
                'b0000000-0000-4000-8000-000000000021',
                'Sneaky', 'Insert', 2028,
                'a0000000-0000-4000-8000-000000000012',
                'a0000000-0000-4000-8000-000000000012');
        RAISE EXCEPTION 'alpha counselor inserted a student into firm beta';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL; -- expected: RLS WITH CHECK
    END;

    -- Phase 12.1: engagement billing is firm-scoped.
    IF (SELECT count(*) FROM service_agreements) <> 1 THEN
        RAISE EXCEPTION 'alpha counselor sees % agreements, expected 1',
            (SELECT count(*) FROM service_agreements);
    END IF;
    IF (SELECT count(*) FROM agreement_installments) <> 3 THEN
        RAISE EXCEPTION 'alpha counselor sees % installments, expected 3',
            (SELECT count(*) FROM agreement_installments);
    END IF;
    IF EXISTS (SELECT 1 FROM agreement_installments WHERE firm_id <> public.firm_id()) THEN
        RAISE EXCEPTION 'alpha counselor can see another firm''s installments';
    END IF;

    -- Cross-firm installment INSERT is rejected by WITH CHECK.
    BEGIN
        INSERT INTO agreement_installments (firm_id, agreement_id, installment_number,
                                            label, amount_cents, due_on)
        VALUES ('b0000000-0000-4000-8000-000000000001',
                'b0000000-0000-4000-8000-0000000000b1',
                99, 'Sneaky charge', 100, '2026-12-01');
        RAISE EXCEPTION 'alpha counselor inserted an installment into firm beta';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL; -- expected: RLS WITH CHECK
    END;

    -- Phase 12.3: invoices are firm-scoped.
    IF (SELECT count(*) FROM invoices) <> 2 THEN
        RAISE EXCEPTION 'alpha counselor sees % invoices, expected 2',
            (SELECT count(*) FROM invoices);
    END IF;
    IF EXISTS (SELECT 1 FROM invoices WHERE firm_id <> public.firm_id()) THEN
        RAISE EXCEPTION 'alpha counselor can see another firm''s invoices';
    END IF;

    -- Post-plan billing: credits are firm-scoped, and the settled cache
    -- agrees with the ledgers (settle_invoice ran in the fixtures).
    IF (SELECT count(*) FROM invoice_credits) <> 1 THEN
        RAISE EXCEPTION 'alpha counselor sees % invoice credits, expected 1',
            (SELECT count(*) FROM invoice_credits);
    END IF;
    IF EXISTS (SELECT 1 FROM invoice_credits WHERE firm_id <> public.firm_id()) THEN
        RAISE EXCEPTION 'alpha counselor can see another firm''s invoice credits';
    END IF;
    IF (SELECT credited_cents FROM invoices WHERE id = 'a0000000-0000-4000-8000-0000000000c2') <> 50000
       OR (SELECT status FROM invoices WHERE id = 'a0000000-0000-4000-8000-0000000000c2') <> 'open' THEN
        RAISE EXCEPTION 'settle_invoice did not cache the credit on INV-0002';
    END IF;
    IF (SELECT status FROM invoices WHERE id = 'a0000000-0000-4000-8000-0000000000c1') <> 'paid'
       OR (SELECT paid_cents FROM invoices WHERE id = 'a0000000-0000-4000-8000-0000000000c1') <> 300000 THEN
        RAISE EXCEPTION 'settle_invoice did not settle the fully paid INV-0001';
    END IF;
    -- Cross-firm UPDATE of a credit hits zero rows even by UUID.
    UPDATE invoice_credits SET reason = 'pwned'
        WHERE id = 'b0000000-0000-4000-8000-0000000000d2';
    IF FOUND THEN
        RAISE EXCEPTION 'alpha counselor edited a beta invoice credit';
    END IF;

    -- Phase 13.3: recurring task templates are firm-scoped, staff-readable.
    IF (SELECT count(*) FROM recurring_task_templates) <> 1 THEN
        RAISE EXCEPTION 'alpha counselor sees % recurring task templates, expected 1',
            (SELECT count(*) FROM recurring_task_templates);
    END IF;
    IF EXISTS (SELECT 1 FROM recurring_task_templates WHERE firm_id <> public.firm_id()) THEN
        RAISE EXCEPTION 'alpha counselor can see another firm''s recurring task templates';
    END IF;
    -- Staff write their own firm's templates...
    UPDATE recurring_task_templates SET description = 'edited by counselor'
        WHERE id = 'a0000000-0000-4000-8000-0000000000f2';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'alpha counselor cannot edit their firm''s recurring task template';
    END IF;
    -- ...and never another firm's, even by UUID.
    UPDATE recurring_task_templates SET description = 'pwned'
        WHERE id = 'b0000000-0000-4000-8000-0000000000f2';
    IF FOUND THEN
        RAISE EXCEPTION 'alpha counselor edited a beta recurring task template';
    END IF;

    -- Phase 12.4: payments are firm-scoped.
    IF EXISTS (SELECT 1 FROM payments WHERE firm_id <> public.firm_id()) THEN
        RAISE EXCEPTION 'alpha counselor can see another firm''s payments';
    END IF;

    -- Client proposals (00051): firm-scoped, staff-readable and -writable.
    IF (SELECT count(*) FROM proposals) <> 1 THEN
        RAISE EXCEPTION 'alpha counselor sees % proposals, expected 1',
            (SELECT count(*) FROM proposals);
    END IF;
    IF EXISTS (SELECT 1 FROM proposals WHERE firm_id <> public.firm_id()) THEN
        RAISE EXCEPTION 'alpha counselor can see another firm''s proposals';
    END IF;
    UPDATE proposals SET intro_message = 'edited by counselor'
        WHERE id = 'a0000000-0000-4000-8000-0000000001a1';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'alpha counselor cannot edit their firm''s proposal';
    END IF;
    -- Never another firm's, even targeted by UUID.
    UPDATE proposals SET intro_message = 'pwned'
        WHERE id = 'b0000000-0000-4000-8000-0000000001a1';
    IF FOUND THEN
        RAISE EXCEPTION 'alpha counselor edited a beta proposal';
    END IF;
    BEGIN
        INSERT INTO proposals (firm_id, parent_first_name, parent_last_name, parent_email,
                               student_first_name, student_last_name, graduation_year,
                               title, services_summary, total_cost_cents,
                               discounted_cost_cents, payment_structure,
                               payment_schedule_json, valid_until, created_by_user_id)
        VALUES ('b0000000-0000-4000-8000-000000000001', 'Sneaky', 'Insert', 'sneaky@alpha.test',
                'Kid', 'Insert', 2030, 'Cross-firm proposal', 'x', 100, 100, 'custom',
                '[{"installment_number":1,"label":"All","amount_cents":100,"is_retainer":true,"due_on":null}]'::jsonb,
                '2099-01-01', 'a0000000-0000-4000-8000-000000000012');
        RAISE EXCEPTION 'alpha counselor inserted a proposal into firm beta';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL; -- expected: RLS WITH CHECK
    END;
END
$$;

-- Staff can create conversations in their own firm (needed below and by the app).
INSERT INTO conversations (id, firm_id, conversation_type, visibility_scope, created_by_user_id)
VALUES ('a0000000-0000-4000-8000-000000000051',
        'a0000000-0000-4000-8000-000000000001',
        'general', 'staff',
        'a0000000-0000-4000-8000-000000000012');

DO $$
BEGIN
    -- Message inserts must be sent as yourself.
    BEGIN
        INSERT INTO messages (conversation_id, sender_user_id, body)
        VALUES ('a0000000-0000-4000-8000-000000000051',
                'a0000000-0000-4000-8000-000000000011',  -- impersonating the owner
                'spoofed');
        RAISE EXCEPTION 'counselor inserted a message as another sender';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    INSERT INTO messages (id, conversation_id, sender_user_id, body)
    VALUES ('a0000000-0000-4000-8000-000000000052',
            'a0000000-0000-4000-8000-000000000051',
            'a0000000-0000-4000-8000-000000000012',
            'hello from alpha counselor');
END
$$;

-- 00085: a conversation filed under a student is listed as about them, and
-- no one can link a conversation to another firm's student.
INSERT INTO conversations (id, firm_id, student_id, family_id, conversation_type,
                           visibility_scope, created_by_user_id)
VALUES ('a0000000-0000-4000-8000-000000000053',
        'a0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000041',
        'a0000000-0000-4000-8000-000000000021',
        'general', 'family',
        'a0000000-0000-4000-8000-000000000012');
DO $$
BEGIN
    IF (SELECT count(*) FROM conversation_students
        WHERE conversation_id = 'a0000000-0000-4000-8000-000000000053'
          AND student_id = 'a0000000-0000-4000-8000-000000000041') <> 1 THEN
        RAISE EXCEPTION 'a conversation is not linked to the student it is filed under';
    END IF;
    BEGIN
        INSERT INTO conversation_students (firm_id, conversation_id, student_id)
        VALUES ('a0000000-0000-4000-8000-000000000001',
                'a0000000-0000-4000-8000-000000000051',
                'b0000000-0000-4000-8000-000000000041');
        RAISE EXCEPTION 'alpha counselor linked a conversation to a beta student';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;
END
$$;

-- Phase 10.5: staff create document requests and message attachments.
INSERT INTO document_requests (id, firm_id, student_id, family_id, title,
                               requested_by_user_id)
VALUES ('a0000000-0000-4000-8000-000000000091',
        'a0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000041',
        'a0000000-0000-4000-8000-000000000021',
        'Junior transcript',
        'a0000000-0000-4000-8000-000000000012');

INSERT INTO documents (id, firm_id, title, category, storage_key, mime_type,
                       visibility_scope, student_id, uploaded_by_user_id)
VALUES ('a0000000-0000-4000-8000-000000000081',
        'a0000000-0000-4000-8000-000000000001',
        'Attached file', 'other',
        'a0000000-0000-4000-8000-000000000001/students/x/attach.pdf',
        'application/pdf', 'family',
        'a0000000-0000-4000-8000-000000000041',
        'a0000000-0000-4000-8000-000000000012');

INSERT INTO message_attachments (firm_id, message_id, document_id)
VALUES ('a0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000052',
        'a0000000-0000-4000-8000-000000000081');

-- Phase 10.6: staff plan test sittings (aid_awards shares the same policy).
INSERT INTO test_sittings (id, firm_id, student_id, test_type, test_date,
                           registration_deadline, created_by_user_id)
VALUES ('a0000000-0000-4000-8000-000000000095',
        'a0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000041',
        'sat', '2026-10-03', '2026-09-04',
        'a0000000-0000-4000-8000-000000000012');

-- Phase 10.4: notifications are PER-USER (read policy uses current_user_id(),
-- not just firm_id()). Seed one for the counselor and one for the owner.
INSERT INTO notifications (id, firm_id, user_id, kind, title)
VALUES
  ('a0000000-0000-4000-8000-0000000000a1',
   'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000012', 'test', 'For the counselor'),
  ('a0000000-0000-4000-8000-0000000000a2',
   'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000011', 'test', 'For the owner');

DO $$
BEGIN
    -- Still the alpha counselor (user 012): sees only their own feed.
    IF NOT EXISTS (SELECT 1 FROM notifications
                   WHERE id = 'a0000000-0000-4000-8000-0000000000a1') THEN
        RAISE EXCEPTION 'counselor cannot read their own notification';
    END IF;
    IF EXISTS (SELECT 1 FROM notifications
               WHERE id = 'a0000000-0000-4000-8000-0000000000a2') THEN
        RAISE EXCEPTION 'counselor can read another user''s notification';
    END IF;
END
$$;

DO $$
BEGIN
    -- Staff can record a family invitation in their own firm...
    INSERT INTO family_invitations (id, firm_id, family_id, family_member_id,
                                    placeholder_user_id, email,
                                    clerk_invitation_id, sent_by_user_id)
    VALUES ('a0000000-0000-4000-8000-000000000061',
            'a0000000-0000-4000-8000-000000000001',
            'a0000000-0000-4000-8000-000000000021',
            'a0000000-0000-4000-8000-000000000031',
            'a0000000-0000-4000-8000-000000000013',
            'parent1@alpha.test', 'inv_test_isolation_1',
            'a0000000-0000-4000-8000-000000000012');
END
$$;

-- Essays for the Phase 5 student-editing checks (created as staff).
INSERT INTO essay_drafts (id, firm_id, student_id, essay_type, title, body,
                          status, visibility_scope, current_version_number,
                          created_by_user_id, updated_by_user_id)
VALUES
  ('a0000000-0000-4000-8000-000000000071',
   'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000041',
   'personal_statement', 'Shared draft', 'first words', 'draft', 'student', 1,
   'a0000000-0000-4000-8000-000000000012',
   'a0000000-0000-4000-8000-000000000012'),
  ('a0000000-0000-4000-8000-000000000072',
   'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000041',
   'supplemental', 'Internal draft', 'staff notes', 'draft', 'staff', 1,
   'a0000000-0000-4000-8000-000000000012',
   'a0000000-0000-4000-8000-000000000012');

-- ---------------------------------------------------------------------------
-- Persona: Firm Beta owner (cross-firm reads of alpha's data)
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claims', '{"sub":"test_clerk_beta_owner"}', true);

DO $$
BEGIN
    IF public.firm_id() IS DISTINCT FROM 'b0000000-0000-4000-8000-000000000001'::uuid THEN
        RAISE EXCEPTION 'firm_id() resolved % for beta owner', public.firm_id();
    END IF;

    IF (SELECT count(*) FROM students) <> 1
       OR NOT EXISTS (SELECT 1 FROM students WHERE id = 'b0000000-0000-4000-8000-000000000041') THEN
        RAISE EXCEPTION 'beta owner does not see exactly their own student';
    END IF;

    -- Alpha's family invitation is invisible cross-firm.
    IF EXISTS (SELECT 1 FROM family_invitations
               WHERE id = 'a0000000-0000-4000-8000-000000000061') THEN
        RAISE EXCEPTION 'beta owner can read an alpha family invitation';
    END IF;

    -- Phase 13.1: alpha's booking rules and windows are invisible cross-firm.
    IF EXISTS (SELECT 1 FROM staff_booking_settings
               WHERE id = 'a0000000-0000-4000-8000-0000000000e1') THEN
        RAISE EXCEPTION 'beta owner can read an alpha booking rule set';
    END IF;
    IF EXISTS (SELECT 1 FROM staff_availability_windows
               WHERE id = 'a0000000-0000-4000-8000-0000000000e2') THEN
        RAISE EXCEPTION 'beta owner can read an alpha availability window';
    END IF;

    -- Alpha's conversation and message (child table via parent) are invisible.
    IF EXISTS (SELECT 1 FROM conversations
               WHERE id = 'a0000000-0000-4000-8000-000000000051') THEN
        RAISE EXCEPTION 'beta owner can read an alpha conversation';
    END IF;
    IF EXISTS (SELECT 1 FROM conversation_students
               WHERE conversation_id = 'a0000000-0000-4000-8000-000000000053') THEN
        RAISE EXCEPTION 'beta owner can read who an alpha conversation is about';
    END IF;
    IF EXISTS (SELECT 1 FROM messages
               WHERE conversation_id = 'a0000000-0000-4000-8000-000000000051') THEN
        RAISE EXCEPTION 'beta owner can read alpha messages (child-table leak)';
    END IF;

    -- Phase 10.5 tables are firm-scoped.
    IF EXISTS (SELECT 1 FROM document_requests
               WHERE id = 'a0000000-0000-4000-8000-000000000091') THEN
        RAISE EXCEPTION 'beta owner can read an alpha document request';
    END IF;
    IF EXISTS (SELECT 1 FROM message_attachments
               WHERE message_id = 'a0000000-0000-4000-8000-000000000052') THEN
        RAISE EXCEPTION 'beta owner can read alpha message attachments';
    END IF;
    IF EXISTS (SELECT 1 FROM notifications
               WHERE id = 'a0000000-0000-4000-8000-0000000000a2') THEN
        RAISE EXCEPTION 'beta owner can read an alpha notification';
    END IF;
    IF EXISTS (SELECT 1 FROM test_sittings
               WHERE id = 'a0000000-0000-4000-8000-000000000095') THEN
        RAISE EXCEPTION 'beta owner can read an alpha test sitting';
    END IF;

    -- Phase 12.1: alpha's fee terms and schedule are invisible cross-firm,
    -- even targeted by UUID.
    IF EXISTS (SELECT 1 FROM service_agreements
               WHERE id = 'a0000000-0000-4000-8000-0000000000b1') THEN
        RAISE EXCEPTION 'beta owner can read an alpha service agreement';
    END IF;
    IF EXISTS (SELECT 1 FROM agreement_installments
               WHERE agreement_id = 'a0000000-0000-4000-8000-0000000000b1') THEN
        RAISE EXCEPTION 'beta owner can read alpha installments';
    END IF;

    -- Post-plan billing: alpha's credits are invisible cross-firm.
    IF EXISTS (SELECT 1 FROM invoice_credits
               WHERE id = 'a0000000-0000-4000-8000-0000000000d2') THEN
        RAISE EXCEPTION 'beta owner can read alpha''s invoice credit';
    END IF;

    -- Phase 12.3: alpha's invoices are invisible cross-firm.
    IF EXISTS (SELECT 1 FROM invoices
               WHERE id = 'a0000000-0000-4000-8000-0000000000c1') THEN
        RAISE EXCEPTION 'beta owner can read an alpha invoice';
    END IF;

    -- Phase 13.3: alpha's recurring task templates are invisible cross-firm.
    IF EXISTS (SELECT 1 FROM recurring_task_templates
               WHERE id = 'a0000000-0000-4000-8000-0000000000f2') THEN
        RAISE EXCEPTION 'beta owner can read alpha''s recurring task template';
    END IF;

    -- Client proposals (00051): alpha's prospects and pricing are invisible
    -- cross-firm, even targeted by UUID.
    IF EXISTS (SELECT 1 FROM proposals
               WHERE id = 'a0000000-0000-4000-8000-0000000001a1') THEN
        RAISE EXCEPTION 'beta owner can read an alpha proposal';
    END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Persona: Firm Alpha student (portal role)
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claims', '{"sub":"test_clerk_alpha_student"}', true);

DO $$
BEGIN
    IF public.is_staff() THEN
        RAISE EXCEPTION 'is_staff() true for a student';
    END IF;

    IF EXISTS (SELECT 1 FROM tasks WHERE owner_pending) THEN
        RAISE EXCEPTION 'portal reader sees unresolved plan';
    END IF;
    -- Reads are firm-scoped (fine-grained portal filtering is app-layer).
    IF EXISTS (SELECT 1 FROM students WHERE firm_id <> public.firm_id()) THEN
        RAISE EXCEPTION 'student can read another firm''s students';
    END IF;

    -- Staff-write gates: portal roles cannot mutate staff-managed tables.
    UPDATE students SET school_name = 'edited by student'
        WHERE id = 'a0000000-0000-4000-8000-000000000041';
    IF FOUND THEN
        RAISE EXCEPTION 'student mutated the students table';
    END IF;

    UPDATE families SET household_name = 'edited by student'
        WHERE id = 'a0000000-0000-4000-8000-000000000021';
    IF FOUND THEN
        RAISE EXCEPTION 'student mutated the families table';
    END IF;

    BEGIN
        INSERT INTO notes (firm_id, note_type, body, visibility_scope,
                           student_id, created_by_user_id, updated_by_user_id)
        VALUES ('a0000000-0000-4000-8000-000000000001', 'general', 'student note', 'staff',
                'a0000000-0000-4000-8000-000000000041',
                'a0000000-0000-4000-8000-000000000015',
                'a0000000-0000-4000-8000-000000000015');
        RAISE EXCEPTION 'student inserted a note (staff-managed table)';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    -- Phase 13.3: templates are staff-only — a student sees none (only the
    -- generated tasks, by visibility_scope) and cannot create one.
    IF (SELECT count(*) FROM recurring_task_templates) <> 0 THEN
        RAISE EXCEPTION 'student can read recurring task templates (%)',
            (SELECT count(*) FROM recurring_task_templates);
    END IF;
    BEGIN
        INSERT INTO recurring_task_templates (firm_id, title, cadence, weekday,
                                              student_id, created_by_user_id,
                                              updated_by_user_id)
        VALUES ('a0000000-0000-4000-8000-000000000001', 'student template', 'weekly', 1,
                'a0000000-0000-4000-8000-000000000041',
                'a0000000-0000-4000-8000-000000000015',
                'a0000000-0000-4000-8000-000000000015');
        RAISE EXCEPTION 'student inserted a recurring task template';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    -- Phase 5: students edit their own SHARED essay drafts...
    UPDATE essay_drafts SET body = 'student revision'
        WHERE id = 'a0000000-0000-4000-8000-000000000071';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'student cannot edit their shared essay draft';
    END IF;
    INSERT INTO essay_draft_versions (essay_draft_id, version_number, body,
                                      created_by_user_id)
    VALUES ('a0000000-0000-4000-8000-000000000071', 2, 'student revision',
            'a0000000-0000-4000-8000-000000000015');

    -- ...but staff-only drafts stay untouchable even for the same student.
    UPDATE essay_drafts SET body = 'peeked'
        WHERE id = 'a0000000-0000-4000-8000-000000000072';
    IF FOUND THEN
        RAISE EXCEPTION 'student edited a staff-only essay draft';
    END IF;

    -- Recommenders are staff-managed.
    BEGIN
        INSERT INTO recommenders (firm_id, student_id, name,
                                  created_by_user_id, updated_by_user_id)
        VALUES ('a0000000-0000-4000-8000-000000000001',
                'a0000000-0000-4000-8000-000000000041', 'Self Reference',
                'a0000000-0000-4000-8000-000000000015',
                'a0000000-0000-4000-8000-000000000015');
        RAISE EXCEPTION 'student inserted a recommender (staff-managed table)';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    -- Phase 4: students update their own profile (intake)...
    UPDATE student_profiles SET sat_score = 1450
        WHERE student_id = 'a0000000-0000-4000-8000-000000000041';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'student cannot update their own profile (intake broken)';
    END IF;

    -- ...but not another student's profile (cross-firm targeted by UUID).
    UPDATE student_profiles SET sat_score = 1
        WHERE student_id = 'b0000000-0000-4000-8000-000000000041';
    IF FOUND THEN
        RAISE EXCEPTION 'student updated another firm''s profile';
    END IF;

    -- Phase 3: portal roles may upload documents as themselves...
    INSERT INTO documents (firm_id, title, category, storage_key, mime_type,
                           visibility_scope, student_id, uploaded_by_user_id)
    VALUES ('a0000000-0000-4000-8000-000000000001', 'My transcript', 'transcript',
            'a0000000-0000-4000-8000-000000000001/students/x/test.pdf',
            'application/pdf', 'family',
            'a0000000-0000-4000-8000-000000000041',
            'a0000000-0000-4000-8000-000000000015');

    -- ...but not impersonating another uploader.
    BEGIN
        INSERT INTO documents (firm_id, title, category, storage_key, mime_type,
                               visibility_scope, student_id, uploaded_by_user_id)
        VALUES ('a0000000-0000-4000-8000-000000000001', 'Spoofed', 'other',
                'a0000000-0000-4000-8000-000000000001/students/x/spoof.pdf',
                'application/pdf', 'staff',
                'a0000000-0000-4000-8000-000000000041',
                'a0000000-0000-4000-8000-000000000012');
        RAISE EXCEPTION 'student uploaded a document as another user';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    -- Updates stay staff-only even for own uploads.
    UPDATE documents SET title = 'renamed'
        WHERE title = 'My transcript';
    IF FOUND THEN
        RAISE EXCEPTION 'student mutated a document row';
    END IF;

    BEGIN
        INSERT INTO family_invitations (firm_id, family_id, family_member_id,
                                        placeholder_user_id, email,
                                        clerk_invitation_id, sent_by_user_id)
        VALUES ('a0000000-0000-4000-8000-000000000001',
                'a0000000-0000-4000-8000-000000000021',
                'a0000000-0000-4000-8000-000000000031',
                'a0000000-0000-4000-8000-000000000013',
                'student@alpha.test', 'inv_test_isolation_2',
                'a0000000-0000-4000-8000-000000000015');
        RAISE EXCEPTION 'student inserted a family invitation (staff-managed table)';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    BEGIN
        INSERT INTO student_staff_assignments (firm_id, student_id, user_id, assignment_type)
        VALUES ('a0000000-0000-4000-8000-000000000001',
                'a0000000-0000-4000-8000-000000000041',
                'a0000000-0000-4000-8000-000000000015', 'counselor');
        RAISE EXCEPTION 'student granted themselves a staff assignment';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    -- Phase 10.5: students see requests aimed at them and can fulfil them...
    IF NOT EXISTS (SELECT 1 FROM document_requests
                   WHERE id = 'a0000000-0000-4000-8000-000000000091') THEN
        RAISE EXCEPTION 'student cannot see their own document request';
    END IF;
    UPDATE document_requests SET status = 'fulfilled', fulfilled_at = now()
        WHERE id = 'a0000000-0000-4000-8000-000000000091';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'student cannot fulfil a document request (upload flow broken)';
    END IF;

    -- ...but cannot create requests (staff-only).
    BEGIN
        INSERT INTO document_requests (firm_id, student_id, title,
                                       requested_by_user_id)
        VALUES ('a0000000-0000-4000-8000-000000000001',
                'a0000000-0000-4000-8000-000000000041',
                'Self request',
                'a0000000-0000-4000-8000-000000000015');
        RAISE EXCEPTION 'student inserted a document request (staff-only)';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    -- Phase 10.6: students read their testing plan but cannot edit it.
    IF NOT EXISTS (SELECT 1 FROM test_sittings
                   WHERE id = 'a0000000-0000-4000-8000-000000000095') THEN
        RAISE EXCEPTION 'student cannot read their own test sitting';
    END IF;
    UPDATE test_sittings SET score = '1600'
        WHERE id = 'a0000000-0000-4000-8000-000000000095';
    IF FOUND THEN
        RAISE EXCEPTION 'student edited a test sitting (staff-managed table)';
    END IF;

    -- Phase 12.1: payment schedules are staff-write only.
    UPDATE agreement_installments SET amount_cents = 1
        WHERE id = 'a0000000-0000-4000-8000-0000000000b2';
    IF FOUND THEN
        RAISE EXCEPTION 'student edited an installment (staff-managed table)';
    END IF;
    BEGIN
        INSERT INTO agreement_installments (firm_id, agreement_id, installment_number,
                                            label, amount_cents, due_on)
        VALUES ('a0000000-0000-4000-8000-000000000001',
                'a0000000-0000-4000-8000-0000000000b1',
                99, 'Student-created charge', 100, '2026-12-01');
        RAISE EXCEPTION 'student inserted an installment (staff-managed table)';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    -- Post-plan billing: students never write money (the portal shows them
    -- no billing surface at all; the app layer enforces that).
    BEGIN
        INSERT INTO invoice_credits (firm_id, family_id, invoice_id, amount_cents, reason,
                                     created_by_user_id)
        VALUES ('a0000000-0000-4000-8000-000000000001',
                'a0000000-0000-4000-8000-000000000021',
                'a0000000-0000-4000-8000-0000000000c2', 1, 'student credit',
                'a0000000-0000-4000-8000-000000000015');
        RAISE EXCEPTION 'student inserted an invoice credit (staff-managed table)';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    -- Client proposals (00051): staff-only — a student reads none of the
    -- firm's proposals (other families' pricing) and can never write one.
    IF (SELECT count(*) FROM proposals) <> 0 THEN
        RAISE EXCEPTION 'student can read proposals (%)', (SELECT count(*) FROM proposals);
    END IF;
    BEGIN
        INSERT INTO proposals (firm_id, parent_first_name, parent_last_name, parent_email,
                               student_first_name, student_last_name, graduation_year,
                               title, services_summary, total_cost_cents,
                               discounted_cost_cents, payment_structure,
                               payment_schedule_json, valid_until, created_by_user_id)
        VALUES ('a0000000-0000-4000-8000-000000000001', 'Student', 'Made', 'student@alpha.test',
                'Sam', 'Studentson', 2030, 'Student-written proposal', 'x', 100, 100, 'custom',
                '[{"installment_number":1,"label":"All","amount_cents":100,"is_retainer":true,"due_on":null}]'::jsonb,
                '2099-01-01', 'a0000000-0000-4000-8000-000000000015');
        RAISE EXCEPTION 'student inserted a proposal (staff-only table)';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;
END
$$;

-- ---------------------------------------------------------------------------
-- Persona: Firm Alpha parent (family intake)
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claims', '{"sub":"test_clerk_alpha_parent1"}', true);

DO $$
BEGIN
    -- Parents update their child's profile (family intake)...
    UPDATE student_profiles SET budget_range = '$40-60k'
        WHERE student_id = 'a0000000-0000-4000-8000-000000000041';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'parent cannot update their child''s profile (intake broken)';
    END IF;

    -- ...but not profiles outside their family/firm.
    UPDATE student_profiles SET budget_range = 'pwned'
        WHERE student_id = 'b0000000-0000-4000-8000-000000000041';
    IF FOUND THEN
        RAISE EXCEPTION 'parent updated another firm''s profile';
    END IF;

    -- Parents still cannot write staff-managed tables.
    UPDATE students SET school_name = 'edited by parent'
        WHERE id = 'a0000000-0000-4000-8000-000000000041';
    IF FOUND THEN
        RAISE EXCEPTION 'parent mutated the students table';
    END IF;

    -- Phase 13.3: recurring task templates are staff-only for parents too.
    IF (SELECT count(*) FROM recurring_task_templates) <> 0 THEN
        RAISE EXCEPTION 'parent can read recurring task templates (%)',
            (SELECT count(*) FROM recurring_task_templates);
    END IF;
    BEGIN
        INSERT INTO recurring_task_templates (firm_id, title, cadence, weekday,
                                              student_id, created_by_user_id,
                                              updated_by_user_id)
        VALUES ('a0000000-0000-4000-8000-000000000001', 'parent template', 'weekly', 1,
                'a0000000-0000-4000-8000-000000000041',
                'a0000000-0000-4000-8000-000000000013',
                'a0000000-0000-4000-8000-000000000013');
        RAISE EXCEPTION 'parent inserted a recurring task template';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    -- Client proposals (00051): staff-only for parents too. A prospect
    -- reaches their own proposal through its token link, never through RLS,
    -- so a portal parent can neither list nor alter the firm's proposals.
    IF (SELECT count(*) FROM proposals) <> 0 THEN
        RAISE EXCEPTION 'parent can read proposals (%)', (SELECT count(*) FROM proposals);
    END IF;
    UPDATE proposals SET status = 'approved', approved_at = now(),
                         approved_by_name = 'Paula Parent', approved_via = 'link'
        WHERE id = 'a0000000-0000-4000-8000-0000000001a1';
    IF FOUND THEN
        RAISE EXCEPTION 'parent approved a proposal through the table (staff-only)';
    END IF;

    -- Phase 12.1: parents review their payment plan in the portal...
    IF NOT EXISTS (SELECT 1 FROM agreement_installments
                   WHERE agreement_id = 'a0000000-0000-4000-8000-0000000000b1') THEN
        RAISE EXCEPTION 'parent cannot read their own payment schedule';
    END IF;
    -- ...but can never modify it.
    UPDATE agreement_installments SET amount_cents = 1
        WHERE id = 'a0000000-0000-4000-8000-0000000000b2';
    IF FOUND THEN
        RAISE EXCEPTION 'parent edited an installment (staff-managed table)';
    END IF;

    -- Phase 12.3: parents read their invoices but can never mutate them.
    IF NOT EXISTS (SELECT 1 FROM invoices
                   WHERE id = 'a0000000-0000-4000-8000-0000000000c1') THEN
        RAISE EXCEPTION 'parent cannot read their own invoice';
    END IF;
    UPDATE invoices SET status = 'paid'
        WHERE id = 'a0000000-0000-4000-8000-0000000000c1';
    IF FOUND THEN
        RAISE EXCEPTION 'parent marked an invoice paid (staff-managed table)';
    END IF;

    -- Phase 13.1: parents read their counselor's booking rules and windows
    -- (the portal computes slots from them)...
    IF NOT EXISTS (SELECT 1 FROM staff_booking_settings
                   WHERE id = 'a0000000-0000-4000-8000-0000000000e1') THEN
        RAISE EXCEPTION 'parent cannot read their counselor''s booking rules';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM staff_availability_windows
                   WHERE id = 'a0000000-0000-4000-8000-0000000000e2') THEN
        RAISE EXCEPTION 'parent cannot read their counselor''s availability window';
    END IF;
    -- ...but never edit them.
    UPDATE staff_booking_settings SET enabled = false
        WHERE id = 'a0000000-0000-4000-8000-0000000000e1';
    IF FOUND THEN
        RAISE EXCEPTION 'parent edited a counselor''s booking rules';
    END IF;

    -- A parent self-books exactly one shape of meeting: own firm, own
    -- household, authored by themselves, family-visible, source 'portal'.
    INSERT INTO meetings (id, firm_id, family_id, student_id, meeting_type, title,
                          scheduled_start_at, scheduled_end_at, visibility_scope,
                          booking_source, created_by_user_id, updated_by_user_id)
    VALUES ('a0000000-0000-4000-8000-0000000000e3',
            'a0000000-0000-4000-8000-000000000001',
            'a0000000-0000-4000-8000-000000000021',
            'a0000000-0000-4000-8000-000000000041',
            'general', 'Self-booked test meeting',
            now() + interval '2 days', now() + interval '2 days 30 minutes',
            'family', 'portal',
            'a0000000-0000-4000-8000-000000000013',
            'a0000000-0000-4000-8000-000000000013');
    INSERT INTO meeting_attendees (meeting_id, user_id, attendance_status)
    VALUES ('a0000000-0000-4000-8000-0000000000e3',
            'a0000000-0000-4000-8000-000000000012', 'accepted');
    IF NOT EXISTS (SELECT 1 FROM meeting_attendees
                   WHERE meeting_id = 'a0000000-0000-4000-8000-0000000000e3') THEN
        RAISE EXCEPTION 'parent cannot add attendees to their own self-booked meeting';
    END IF;

    -- Not a staff-visible meeting, not another household, not another firm.
    BEGIN
        INSERT INTO meetings (firm_id, family_id, meeting_type, title, visibility_scope,
                              booking_source, created_by_user_id, updated_by_user_id)
        VALUES ('a0000000-0000-4000-8000-000000000001',
                'a0000000-0000-4000-8000-000000000021',
                'general', 'staff-visible via portal', 'staff', 'portal',
                'a0000000-0000-4000-8000-000000000013',
                'a0000000-0000-4000-8000-000000000013');
        RAISE EXCEPTION 'parent inserted a staff-visible meeting';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        INSERT INTO meetings (firm_id, family_id, meeting_type, title, visibility_scope,
                              booking_source, created_by_user_id, updated_by_user_id)
        VALUES ('b0000000-0000-4000-8000-000000000001',
                'b0000000-0000-4000-8000-000000000021',
                'general', 'cross-firm booking', 'family', 'portal',
                'a0000000-0000-4000-8000-000000000013',
                'a0000000-0000-4000-8000-000000000013');
        RAISE EXCEPTION 'parent inserted a meeting into another firm';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;
    -- And never edits or deletes meetings, even their own booking.
    UPDATE meetings SET title = 'edited by parent'
        WHERE id = 'a0000000-0000-4000-8000-0000000000e3';
    IF FOUND THEN
        RAISE EXCEPTION 'parent updated a meeting (staff-managed table)';
    END IF;

    -- Phase 12.4: parents read their payment history but never write it
    -- (payment rows arrive only via the verified Stripe webhook).
    IF NOT EXISTS (SELECT 1 FROM payments
                   WHERE id = 'a0000000-0000-4000-8000-0000000000d1') THEN
        RAISE EXCEPTION 'parent cannot read their own payment';
    END IF;
    BEGIN
        INSERT INTO payments (firm_id, family_id, invoice_id, amount_cents,
                              paid_by_user_id)
        VALUES ('a0000000-0000-4000-8000-000000000001',
                'a0000000-0000-4000-8000-000000000021',
                'a0000000-0000-4000-8000-0000000000c1',
                1, 'a0000000-0000-4000-8000-000000000013');
        RAISE EXCEPTION 'parent inserted a payment (webhook-only table)';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    -- Post-plan billing: parents read the credits on their own invoices but
    -- never write them, and cannot settle an invoice themselves — the
    -- SECURITY INVOKER function updates zero rows under RLS.
    IF NOT EXISTS (SELECT 1 FROM invoice_credits
                   WHERE id = 'a0000000-0000-4000-8000-0000000000d2') THEN
        RAISE EXCEPTION 'parent cannot read the credit on their own invoice';
    END IF;
    BEGIN
        INSERT INTO invoice_credits (firm_id, family_id, invoice_id, amount_cents, reason,
                                     created_by_user_id)
        VALUES ('a0000000-0000-4000-8000-000000000001',
                'a0000000-0000-4000-8000-000000000021',
                'a0000000-0000-4000-8000-0000000000c2', 1, 'parent credit',
                'a0000000-0000-4000-8000-000000000013');
        RAISE EXCEPTION 'parent inserted an invoice credit (staff-managed table)';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;
    PERFORM public.settle_invoice('a0000000-0000-4000-8000-0000000000c2');
    IF (SELECT credited_cents FROM invoices WHERE id = 'a0000000-0000-4000-8000-0000000000c2') <> 50000 THEN
        RAISE EXCEPTION 'parent changed an invoice through settle_invoice';
    END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Persona: unauthenticated (no JWT)
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claims', '', true);

DO $$
BEGIN
    IF (SELECT count(*) FROM students) <> 0 THEN
        RAISE EXCEPTION 'unauthenticated request can read students';
    END IF;
    IF (SELECT count(*) FROM users) <> 0 THEN
        RAISE EXCEPTION 'unauthenticated request can read users';
    END IF;
    IF (SELECT count(*) FROM firms) <> 0 THEN
        RAISE EXCEPTION 'unauthenticated request can read firms';
    END IF;
    -- The public proposal page never queries as the visitor: it resolves
    -- the token server-side with the service role (docs/SECURITY.md).
    IF (SELECT count(*) FROM proposals) <> 0 THEN
        RAISE EXCEPTION 'unauthenticated request can read proposals';
    END IF;
    -- The college catalog is deliberately world-readable (global data).
    IF (SELECT count(*) FROM colleges) < 100 THEN
        RAISE EXCEPTION 'college catalog unexpectedly restricted';
    END IF;
END
$$;

ROLLBACK;

\echo 'isolation suite passed'
