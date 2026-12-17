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
ROLLBACK;
