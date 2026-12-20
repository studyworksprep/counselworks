\set ON_ERROR_STOP on
-- Student college suggestions (migration 00075): unlocked by the student's
-- stage-1 checkpoint, decided by the counseling team, hidden from parents and
-- other firms.
BEGIN;

-- The seeded discovery catalog must include both corrected CSU campuses.
-- Reapplying the repair must preserve subsequent editorial changes.
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM colleges WHERE scorecard_id = 110565 AND slug = 'csu-fullerton'
                 AND city = 'Fullerton' AND website_url = 'https://www.fullerton.edu/')
    OR NOT EXISTS (SELECT 1 FROM colleges WHERE scorecard_id = 110583 AND slug = 'csu-long-beach'
                    AND city = 'Long Beach' AND website_url = 'https://www.csulb.edu/') THEN
    RAISE EXCEPTION 'Missing or reversed Cal State campus identity';
 END IF;
END $$;
UPDATE colleges SET city = 'Curated city', state_region = ' ', website_url = 'https://example.edu/'
 WHERE scorecard_id = 134130;
\ir ../migrations/00076_college_catalog_locations.sql
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM colleges WHERE scorecard_id = 134130 AND city = 'Curated city'
                 AND state_region = 'FL' AND website_url = 'https://example.edu/') THEN
   RAISE EXCEPTION 'Location backfill must preserve curated fields and fill blanks';
 END IF;
END $$;

CREATE FUNCTION pg_temp.must_fail(statement text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE blocked boolean:=false;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN insufficient_privilege OR check_violation OR raise_exception OR foreign_key_violation OR unique_violation OR not_null_violation THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Expected rejection: %',statement; END IF;
END $$;
INSERT INTO colleges(id,name,slug) VALUES
 ('c7500000-0000-4000-8000-0000000000c1','Suggestion Fixture College','suggestion-fixture-college'),
 ('c7500000-0000-4000-8000-0000000000c2','Second Fixture College','second-fixture-college');
SET LOCAL ROLE authenticated;

-- Locked until the student finishes stage 1.
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_student"}',true);
SELECT pg_temp.must_fail($q$INSERT INTO student_college_suggestions(firm_id,student_id,college_id,suggested_by_user_id) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','c7500000-0000-4000-8000-0000000000c1','a0000000-0000-4000-8000-000000000015')$q$);
INSERT INTO student_interview_checkpoints(firm_id,student_id,respondent_user_id,stage) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015',1);
INSERT INTO student_college_suggestions(id,firm_id,student_id,college_id,suggested_by_user_id,note) VALUES
 ('c7500000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','c7500000-0000-4000-8000-0000000000c1','a0000000-0000-4000-8000-000000000015','Great robotics');
-- A student cannot decide, impersonate, or start a suggestion as decided.
SELECT pg_temp.must_fail($q$UPDATE student_college_suggestions SET status='added' WHERE id='c7500000-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.must_fail($q$INSERT INTO student_college_suggestions(firm_id,student_id,college_id,suggested_by_user_id) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','c7500000-0000-4000-8000-0000000000c2','a0000000-0000-4000-8000-000000000012')$q$);
SELECT pg_temp.must_fail($q$INSERT INTO student_college_suggestions(firm_id,student_id,college_id,suggested_by_user_id,status) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','c7500000-0000-4000-8000-0000000000c2','a0000000-0000-4000-8000-000000000015','added')$q$);

-- Parents see none of it and cannot suggest.
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_parent1"}',true);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM student_college_suggestions WHERE id::text LIKE 'c750%') THEN RAISE EXCEPTION 'Parent saw a suggestion'; END IF; END $$;
SELECT pg_temp.must_fail($q$INSERT INTO student_college_suggestions(firm_id,student_id,college_id,suggested_by_user_id) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','c7500000-0000-4000-8000-0000000000c2','a0000000-0000-4000-8000-000000000013')$q$);

-- Another firm sees nothing.
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_beta_owner"}',true);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM student_college_suggestions WHERE id::text LIKE 'c750%') THEN RAISE EXCEPTION 'Cross-firm suggestion leak'; END IF; END $$;

-- The assigned counselor declines with a note; the decision is stamped.
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_counselor"}',true);
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Counselor cannot see the suggestion'; END IF; END $$;
SELECT pg_temp.must_fail($q$UPDATE student_college_suggestions SET note='Edited' WHERE id='c7500000-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.must_fail($q$UPDATE student_college_suggestions SET status='added' WHERE id='c7500000-0000-4000-8000-000000000001'$q$);
UPDATE student_college_suggestions SET status='declined',decision_note='Too far from home' WHERE id='c7500000-0000-4000-8000-000000000001';
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000001' AND decided_by_user_id='a0000000-0000-4000-8000-000000000012' AND decided_at IS NOT NULL) THEN RAISE EXCEPTION 'Decision not stamped'; END IF; END $$;
SELECT pg_temp.must_fail($q$UPDATE student_college_suggestions SET status='pending' WHERE id='c7500000-0000-4000-8000-000000000001'$q$);

-- The student suggests again, which clears the earlier decision.
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_student"}',true);
UPDATE student_college_suggestions SET status='pending',note='Visited and loved it' WHERE id='c7500000-0000-4000-8000-000000000001';
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000001' AND status='pending' AND decided_by_user_id IS NULL AND decision_note='') THEN RAISE EXCEPTION 'Re-suggestion did not reset the decision'; END IF; END $$;

-- The counselor adds it: the suggestion must link this student's list entry.
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_counselor"}',true);
INSERT INTO student_colleges(id,firm_id,student_id,college_id,category,status,created_by_user_id,updated_by_user_id) VALUES
 ('c7500000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','c7500000-0000-4000-8000-0000000000c1','target','researching','a0000000-0000-4000-8000-000000000012','a0000000-0000-4000-8000-000000000012');
UPDATE student_college_suggestions SET status='added',student_college_id='c7500000-0000-4000-8000-000000000011' WHERE id='c7500000-0000-4000-8000-000000000001';

-- A college already on the list cannot be suggested again; withdrawing works.
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_student"}',true);
SELECT pg_temp.must_fail($q$UPDATE student_college_suggestions SET status='pending' WHERE id='c7500000-0000-4000-8000-000000000001'$q$);
INSERT INTO student_college_suggestions(id,firm_id,student_id,college_id,suggested_by_user_id) VALUES
 ('c7500000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','c7500000-0000-4000-8000-0000000000c2','a0000000-0000-4000-8000-000000000015');
UPDATE student_college_suggestions SET status='withdrawn' WHERE id='c7500000-0000-4000-8000-000000000002';
SELECT pg_temp.must_fail($q$UPDATE student_college_suggestions SET status='added' WHERE id='c7500000-0000-4000-8000-000000000002'$q$);

-- The other firm's counselor cannot decide this firm's suggestions.
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_beta_counselor"}',true);
UPDATE student_college_suggestions SET status='declined' WHERE id='c7500000-0000-4000-8000-000000000002';
RESET ROLE;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000002' AND status='withdrawn') THEN RAISE EXCEPTION 'Cross-firm decision applied'; END IF; END $$;

-- 00077. Beta has not completed the interview. Saving must be independent of
-- that checkpoint and cannot create any student or counselor work.
CREATE TEMP TABLE notice_count AS SELECT count(*) AS n FROM notifications;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_beta_student"}',true);
INSERT INTO student_saved_colleges (firm_id,student_id,user_id,college_id,note)
VALUES ('b0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000041',
        'b0000000-0000-4000-8000-000000000015','c7500000-0000-4000-8000-0000000000c1','First impression');
DO $$
DECLARE saved student_saved_colleges;
BEGIN
  SELECT * INTO STRICT saved FROM student_saved_colleges WHERE college_id='c7500000-0000-4000-8000-0000000000c1';
  -- 00078. Plans start empty and share the private note's optimistic revision.
  IF saved.private_interest IS NOT NULL OR saved.open_questions IS DISTINCT FROM ''
    THEN RAISE EXCEPTION 'Private plan was prefilled'; END IF;
  UPDATE student_saved_colleges SET private_interest=5, open_questions='Can I visit?'
    WHERE id=saved.id AND updated_at=saved.updated_at;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM student_saved_colleges WHERE id=saved.id AND updated_at>saved.updated_at
      AND note=saved.note AND private_interest=5 AND open_questions='Can I visit?')
    THEN RAISE EXCEPTION 'Plan save lost a note or revision'; END IF;
  UPDATE student_saved_colleges SET note='Stale' WHERE id=saved.id AND updated_at=saved.updated_at;
  IF FOUND THEN RAISE EXCEPTION 'Stale note edit succeeded'; END IF;
  SELECT * INTO STRICT saved FROM student_saved_colleges WHERE college_id='c7500000-0000-4000-8000-0000000000c1';
  UPDATE student_saved_colleges SET note=repeat('x',2000) WHERE id=saved.id AND updated_at=saved.updated_at;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM student_saved_colleges WHERE id=saved.id AND updated_at>saved.updated_at
      AND created_at=saved.created_at AND length(note)=2000 AND private_interest=5 AND open_questions='Can I visit?')
    THEN RAISE EXCEPTION 'Note save lost a plan or revision'; END IF;
  UPDATE student_saved_colleges SET private_interest=NULL, open_questions='' WHERE id=saved.id AND updated_at=saved.updated_at;
  IF FOUND THEN RAISE EXCEPTION 'Stale plan edit succeeded'; END IF;
  DELETE FROM student_saved_colleges WHERE id=saved.id AND updated_at=saved.updated_at;
  IF FOUND THEN RAISE EXCEPTION 'Stale removal succeeded'; END IF;
  -- 00079. The student's own order is not an edit: it keeps the revision, so
  -- a note or plan form opened before a reorder still saves.
  SELECT * INTO STRICT saved FROM student_saved_colleges WHERE college_id='c7500000-0000-4000-8000-0000000000c1';
  IF saved.list_position IS NOT NULL THEN RAISE EXCEPTION 'List order was prefilled'; END IF;
  UPDATE student_saved_colleges SET list_position=3 WHERE id=saved.id;
  IF NOT EXISTS (SELECT 1 FROM student_saved_colleges WHERE id=saved.id AND list_position=3 AND updated_at=saved.updated_at)
    THEN RAISE EXCEPTION 'Reordering changed the note revision'; END IF;
  UPDATE student_saved_colleges SET open_questions='Still saves' WHERE id=saved.id AND updated_at=saved.updated_at;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM student_saved_colleges WHERE id=saved.id AND list_position=3
      AND updated_at>saved.updated_at AND length(note)=2000)
    THEN RAISE EXCEPTION 'Plan save after a reorder lost the order or revision'; END IF;
END $$;
SELECT pg_temp.must_fail($q$UPDATE student_saved_colleges SET list_position=-1$q$);
SELECT pg_temp.must_fail($q$UPDATE student_saved_colleges SET note=repeat('x',2001)$q$);
SELECT pg_temp.must_fail($q$UPDATE student_saved_colleges SET private_interest=0$q$);
SELECT pg_temp.must_fail($q$UPDATE student_saved_colleges SET private_interest=6$q$);
SELECT pg_temp.must_fail($q$UPDATE student_saved_colleges SET open_questions=NULL$q$);
SELECT pg_temp.must_fail($q$UPDATE student_saved_colleges SET open_questions=repeat('x',2001)$q$);
SELECT pg_temp.must_fail($q$UPDATE student_saved_colleges SET college_id='c7500000-0000-4000-8000-0000000000c2'$q$);
SELECT pg_temp.must_fail($q$INSERT INTO student_saved_colleges(firm_id,student_id,user_id,college_id)
 SELECT firm_id,student_id,user_id,college_id FROM student_saved_colleges$q$);
SELECT pg_temp.must_fail($q$INSERT INTO student_saved_colleges(firm_id,student_id,user_id,college_id)
 VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041',
         'a0000000-0000-4000-8000-000000000015','c7500000-0000-4000-8000-0000000000c2')$q$);
RESET ROLE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM student_interview_checkpoints WHERE student_id='b0000000-0000-4000-8000-000000000041' AND stage=1)
     OR EXISTS (SELECT 1 FROM student_college_suggestions WHERE student_id='b0000000-0000-4000-8000-000000000041' AND college_id='c7500000-0000-4000-8000-0000000000c1')
     OR EXISTS (SELECT 1 FROM student_colleges WHERE student_id='b0000000-0000-4000-8000-000000000041' AND college_id='c7500000-0000-4000-8000-0000000000c1')
     OR (SELECT count(*) FROM notifications) <> (SELECT n FROM notice_count)
  THEN RAISE EXCEPTION 'A private save triggered a separate workflow'; END IF;
END $$;

-- Cross-firm and same-firm staff (even the assigned counselor), parents and
-- students other than the owner cannot read, edit or remove a private note.
SET LOCAL ROLE authenticated;
DO $$
DECLARE actor text;
BEGIN
  FOREACH actor IN ARRAY ARRAY['test_clerk_beta_parent1','test_clerk_beta_counselor','test_clerk_beta_owner',
                                'test_clerk_alpha_student','test_clerk_alpha_owner'] LOOP
    PERFORM set_config('request.jwt.claims',json_build_object('sub',actor)::text,true);
    IF EXISTS (SELECT 1 FROM student_saved_colleges) THEN RAISE EXCEPTION 'Private save visible to %',actor; END IF;
    UPDATE student_saved_colleges SET note='Overwritten', private_interest=1, open_questions='Overwritten', list_position=0;
    IF FOUND THEN RAISE EXCEPTION 'Private save editable by %',actor; END IF;
    DELETE FROM student_saved_colleges;
    IF FOUND THEN RAISE EXCEPTION 'Private save removable by %',actor; END IF;
  END LOOP;
END $$;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_beta_counselor"}',true);
SELECT pg_temp.must_fail($q$INSERT INTO student_saved_colleges(firm_id,student_id,user_id,college_id)
 VALUES ('b0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000041',
         'b0000000-0000-4000-8000-000000000012','c7500000-0000-4000-8000-0000000000c2')$q$);
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_beta_student"}',true);
DO $$ BEGIN
  DELETE FROM student_saved_colleges WHERE college_id='c7500000-0000-4000-8000-0000000000c1' AND length(note)=2000;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student could not remove their own save'; END IF;
END $$;

-- The earlier decline is still readable after a new submission and approval.
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_student"}',true);
DO $$
DECLARE previous student_college_suggestions;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM student_college_suggestion_history h JOIN student_college_suggestions s ON s.id=h.suggestion_id
    WHERE s.id='c7500000-0000-4000-8000-000000000001' AND s.status='added' AND s.note='Visited and loved it'
      AND h.note='Great robotics' AND h.decision_note='Too far from home' AND h.status='declined'
      AND h.decided_at IS NOT NULL AND h.submitted_at < s.submitted_at AND h.archived_at=s.submitted_at
  ) THEN RAISE EXCEPTION 'Earlier decline or submission date was lost'; END IF;

  SELECT * INTO STRICT previous FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000002';
  UPDATE student_college_suggestions SET status='pending', note='Visit again', submitted_at='2000-01-01'
    WHERE id=previous.id;
  IF NOT EXISTS (SELECT 1 FROM student_college_suggestion_history WHERE suggestion_id=previous.id
        AND status='withdrawn' AND submitted_at=previous.submitted_at AND resolved_at=previous.updated_at
        AND decided_at IS NULL AND note=previous.note)
    THEN RAISE EXCEPTION 'Withdrawal did not archive correctly'; END IF;
  SELECT * INTO STRICT previous FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000002';
  IF previous.submitted_at <= previous.created_at THEN RAISE EXCEPTION 'Resubmission date was forged'; END IF;
  PERFORM pg_temp.must_fail($q$UPDATE student_college_suggestions SET status='withdrawn',note='Forged'
    WHERE id='c7500000-0000-4000-8000-000000000002'$q$);
  UPDATE student_college_suggestions SET status='withdrawn',submitted_at='2000-01-01' WHERE id=previous.id;
  IF NOT EXISTS (SELECT 1 FROM student_college_suggestions WHERE id=previous.id AND submitted_at=previous.submitted_at
      AND note='Visit again' AND status='withdrawn') THEN RAISE EXCEPTION 'Withdrawal changed the submission'; END IF;
END $$;
SELECT pg_temp.must_fail($q$INSERT INTO student_college_suggestion_history
 (firm_id,student_id,college_id,suggestion_id,note,status,decision_note,submitted_at,decided_at,resolved_at)
 SELECT firm_id,student_id,college_id,suggestion_id,'Forged',status,decision_note,submitted_at,decided_at,resolved_at
 FROM student_college_suggestion_history LIMIT 1$q$);
SELECT pg_temp.must_fail($q$UPDATE student_college_suggestion_history SET note='Forged'$q$);
SELECT pg_temp.must_fail($q$DELETE FROM student_college_suggestion_history$q$);

-- Saving and removing a college that was already approved leaves its official entry alone.
INSERT INTO student_saved_colleges (firm_id,student_id,user_id,college_id)
 SELECT firm_id,student_id,suggested_by_user_id,college_id FROM student_college_suggestions
 WHERE id='c7500000-0000-4000-8000-000000000001';
DELETE FROM student_saved_colleges WHERE college_id='c7500000-0000-4000-8000-0000000000c1';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM student_colleges WHERE id='c7500000-0000-4000-8000-000000000011')
     OR NOT EXISTS (SELECT 1 FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000001' AND status='added')
  THEN RAISE EXCEPTION 'Removing a private save changed an official list entry'; END IF;
END $$;

-- The service client bypasses RLS, but cannot author history or redirect a
-- saved record. Its resubmission triggers exactly the same immutable snapshot.
SET LOCAL ROLE service_role;
INSERT INTO student_saved_colleges(firm_id,student_id,user_id,college_id,note)
 VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041',
         'a0000000-0000-4000-8000-000000000015','c7500000-0000-4000-8000-0000000000c2','Private idea');
UPDATE student_saved_colleges SET private_interest=1, open_questions='Cost?'
 WHERE user_id='a0000000-0000-4000-8000-000000000015' AND college_id='c7500000-0000-4000-8000-0000000000c2';
SELECT pg_temp.must_fail($q$INSERT INTO student_saved_colleges(firm_id,student_id,user_id,college_id)
 VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041',
         'b0000000-0000-4000-8000-000000000015','c7500000-0000-4000-8000-0000000000c1')$q$);
SELECT pg_temp.must_fail($q$UPDATE student_saved_colleges SET student_id='b0000000-0000-4000-8000-000000000041'$q$);
SELECT pg_temp.must_fail($q$DELETE FROM student_college_suggestion_history$q$);
UPDATE student_college_suggestions SET status='pending',note='New visit',submitted_at='2000-01-01'
 WHERE id='c7500000-0000-4000-8000-000000000002';
SELECT pg_temp.must_fail($q$UPDATE student_college_suggestions SET status='withdrawn',note='Forged'
 WHERE id='c7500000-0000-4000-8000-000000000002'$q$);
UPDATE student_college_suggestions SET status='withdrawn',submitted_at='2000-01-01'
 WHERE id='c7500000-0000-4000-8000-000000000002';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_counselor"}',true);
DO $$ BEGIN
  IF (SELECT count(*) FROM student_college_suggestion_history WHERE suggestion_id='c7500000-0000-4000-8000-000000000002') <> 2
     OR NOT EXISTS (SELECT 1 FROM student_college_suggestion_history h JOIN student_college_suggestions s ON s.id=h.suggestion_id
          WHERE s.id='c7500000-0000-4000-8000-000000000002' AND h.note='Visit again' AND h.archived_at=s.submitted_at
          AND s.note='New visit' AND s.status='withdrawn' AND s.submitted_at>h.submitted_at)
     OR EXISTS (SELECT 1 FROM student_saved_colleges)
  THEN RAISE EXCEPTION 'Counselor should see submission history only'; END IF;
END $$;

-- An approval must identify the exact pending submission. Save the old
-- timestamp to simulate an open counselor tab across a resubmission.
DO $$
DECLARE request student_college_suggestions;
BEGIN
  SELECT * INTO STRICT request FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000002';
  PERFORM set_config('test.old_submission',request.submitted_at::text,true);
  BEGIN
    PERFORM accept_college_suggestion(request.firm_id,public.current_user_id(),request.student_id,request.id,
      request.submitted_at,'target','Too late');
    RAISE EXCEPTION 'Approved a withdrawn request';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Suggestion changed' THEN RAISE; END IF;
  END;
END $$;
RESET ROLE;
INSERT INTO colleges(id,name,slug) VALUES
  ('c7500000-0000-4000-8000-0000000000c3','Service Fixture College','service-fixture-college');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_student"}',true);
UPDATE student_college_suggestions SET status='pending',note='Please consider this again'
  WHERE id='c7500000-0000-4000-8000-000000000002';
INSERT INTO student_college_suggestions(id,firm_id,student_id,college_id,suggested_by_user_id)
 VALUES ('c7500000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001',
         'a0000000-0000-4000-8000-000000000041','c7500000-0000-4000-8000-0000000000c3','a0000000-0000-4000-8000-000000000015');
SELECT pg_temp.must_fail($q$SELECT accept_college_suggestion(firm_id,public.current_user_id(),student_id,id,
  submitted_at,'reach','Student decision') FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000002'$q$);
SELECT pg_temp.must_fail($q$SELECT accept_college_suggestion(firm_id,'a0000000-0000-4000-8000-000000000012',student_id,id,
  submitted_at,'reach','Impersonated counselor') FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000002'$q$);

SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_counselor"}',true);
SELECT pg_temp.must_fail($q$SELECT accept_college_suggestion(firm_id,public.current_user_id(),student_id,id,
  submitted_at,'invalid','Bad category') FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000002'$q$);
-- Force a failure on the suggestion update after the list insert.
SELECT pg_temp.must_fail($q$SELECT accept_college_suggestion(firm_id,public.current_user_id(),student_id,id,
  submitted_at,'target',repeat('x',1001)) FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000002'$q$);
DO $$
DECLARE request student_college_suggestions; entry uuid;
BEGIN
  SELECT * INTO STRICT request FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000002';
  BEGIN
    PERFORM accept_college_suggestion(request.firm_id,public.current_user_id(),request.student_id,request.id,
      current_setting('test.old_submission')::timestamptz,'target','Old version');
    RAISE EXCEPTION 'Approved a superseded request';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Suggestion changed' THEN RAISE; END IF;
  END;
  IF EXISTS (SELECT 1 FROM student_colleges WHERE student_id=request.student_id AND college_id=request.college_id)
    THEN RAISE EXCEPTION 'Failed approval left a list entry'; END IF;
  entry := accept_college_suggestion(request.firm_id,public.current_user_id(),request.student_id,request.id,
    request.submitted_at,'likely','Approved after visit');
  IF NOT EXISTS (
    SELECT 1 FROM student_college_suggestions s JOIN student_colleges c ON c.id=s.student_college_id
    WHERE s.id=request.id AND s.status='added' AND s.decision_note='Approved after visit'
      AND s.decided_by_user_id=public.current_user_id() AND s.decided_at IS NOT NULL
      AND s.submitted_at=request.submitted_at AND c.id=entry AND c.student_id=request.student_id
      AND c.college_id=request.college_id AND c.category='likely' AND c.status='researching'
      AND c.created_by_user_id=public.current_user_id() AND c.updated_by_user_id=public.current_user_id()
      AND c.intended_major IS NULL AND c.round_type IS NULL
  ) THEN RAISE EXCEPTION 'Approval did not link the correct list entry'; END IF;
END $$;

SET LOCAL ROLE service_role;
SELECT pg_temp.must_fail($q$SELECT accept_college_suggestion(firm_id,'b0000000-0000-4000-8000-000000000011',student_id,id,
  submitted_at,'target','Other firm') FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000003'$q$);
SELECT pg_temp.must_fail($q$SELECT accept_college_suggestion(firm_id,suggested_by_user_id,student_id,id,
  submitted_at,'target','Wrong role') FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000003'$q$);
SELECT accept_college_suggestion(firm_id,'a0000000-0000-4000-8000-000000000011',student_id,id,
  submitted_at,'target','Approved by owner') FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000003';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM student_college_suggestions WHERE id='c7500000-0000-4000-8000-000000000003'
      AND status='added' AND decision_note='Approved by owner' AND student_college_id IS NOT NULL
      AND decided_by_user_id='a0000000-0000-4000-8000-000000000011' AND decided_at IS NOT NULL)
  THEN RAISE EXCEPTION 'Service client lost the decision'; END IF;
END $$;

RESET ROLE;
DELETE FROM student_staff_assignments WHERE student_id='a0000000-0000-4000-8000-000000000041'
  AND user_id='a0000000-0000-4000-8000-000000000012';
UPDATE students SET user_id=NULL WHERE id='a0000000-0000-4000-8000-000000000041';
SET LOCAL ROLE authenticated;
DO $$
DECLARE actor text;
BEGIN
  FOREACH actor IN ARRAY ARRAY['test_clerk_alpha_counselor','test_clerk_alpha_parent1','test_clerk_alpha_student',
                                'test_clerk_beta_owner','test_clerk_beta_student'] LOOP
    PERFORM set_config('request.jwt.claims',json_build_object('sub',actor)::text,true);
    IF EXISTS (SELECT 1 FROM student_college_suggestion_history WHERE suggestion_id::text LIKE 'c750%')
       OR EXISTS (SELECT 1 FROM student_saved_colleges WHERE college_id::text LIKE 'c750%')
    THEN RAISE EXCEPTION 'History or private save visible to % after access check',actor; END IF;
  END LOOP;
END $$;
RESET ROLE;

-- A new account linked to the same student can independently save the same
-- college. It cannot see the previous account's note or collide with its key.
INSERT INTO users (id,auth_provider_user_id,email,first_name,last_name)
 VALUES ('c7700000-0000-4000-8000-000000000015','test_clerk_alpha_relinked','relinked@alpha.test','Second','Account');
INSERT INTO firm_memberships(firm_id,user_id,role,status)
 VALUES ('a0000000-0000-4000-8000-000000000001','c7700000-0000-4000-8000-000000000015','student','active');
UPDATE students SET user_id='c7700000-0000-4000-8000-000000000015' WHERE id='a0000000-0000-4000-8000-000000000041';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_relinked"}',true);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM student_saved_colleges) THEN RAISE EXCEPTION 'Inherited an earlier account save'; END IF;
  INSERT INTO student_saved_colleges(firm_id,student_id,user_id,college_id,note)
    VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041',
            'c7700000-0000-4000-8000-000000000015','c7500000-0000-4000-8000-0000000000c2','New account note');
  IF (SELECT count(*) FROM student_saved_colleges) <> 1 OR
     NOT EXISTS (SELECT 1 FROM student_saved_colleges WHERE note='New account note')
  THEN RAISE EXCEPTION 'Independent save failed'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM student_saved_colleges WHERE user_id='a0000000-0000-4000-8000-000000000015'
      AND college_id='c7500000-0000-4000-8000-0000000000c2' AND note='Private idea'
      AND private_interest=1 AND open_questions='Cost?')
  THEN RAISE EXCEPTION 'Relinking overwrote a private note or plan'; END IF;
END $$;
ROLLBACK;
