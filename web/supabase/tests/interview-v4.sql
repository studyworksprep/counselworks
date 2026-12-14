\set ON_ERROR_STOP on
-- Interview v4 (migration 00074): essay-material stage 2, boundary choices in
-- stage 3, and parent questions R1-R14 that mirror the student's choices.
BEGIN;
CREATE FUNCTION pg_temp.must_fail(statement text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE blocked boolean:=false;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN insufficient_privilege OR check_violation OR raise_exception OR foreign_key_violation OR unique_violation OR invalid_text_representation THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Expected rejection: %',statement; END IF;
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_student"}',true);
-- Off-limits topics are choices, rendered without an importance line.
INSERT INTO student_interview_answers(id,firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state,audience) VALUES
 ('c7400000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','J5',4,'{"version":2,"optionIds":["family","other"],"text":"My brother''s accident","importance":"preference"}','answered',NULL);
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM student_interview_answers WHERE id='c7400000-0000-4000-8000-000000000001' AND audience='family' AND answer=E'My family or home life\nA specific event or person (name it below)\nMy brother''s accident') THEN RAISE EXCEPTION 'v4 boundary rendering or default audience failed'; END IF;
END $$;
-- "Nothing is off limits" stands alone, and options are checked against v4.
SELECT pg_temp.must_fail($q$UPDATE student_interview_answers SET structured_response='{"version":2,"optionIds":["flexible","family"],"text":"","importance":"preference"}',revision=2 WHERE id='c7400000-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.must_fail($q$UPDATE student_interview_answers SET structured_response='{"version":2,"optionIds":["grades"],"text":"","importance":"preference"}',revision=2 WHERE id='c7400000-0000-4000-8000-000000000001'$q$);
-- Single-choice boundary questions take one pick.
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','J7',4,'{"version":2,"optionIds":["every_draft","none"],"text":"","importance":"preference"}','answered')$q$);
INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES
 ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','J7',4,'{"version":2,"optionIds":["student_shares"],"text":"","importance":"preference"}','answered'),
 ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','J8',4,'{"version":2,"optionIds":["together"],"text":"","importance":"preference"}','answered');
-- A retired key has no v4 definition; a new key has no earlier one.
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','H3',4,'{"version":2,"optionIds":[],"text":"Juggling","importance":"preference"}','answered')$q$);
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','C7',3,'{"version":2,"optionIds":[],"text":"A debate","importance":"preference"}','answered')$q$);
-- The major-origin question opens only once a field is named in stage 1.
INSERT INTO student_interview_answers(id,firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES
 ('c7400000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','LIST_MAJOR_STATUS',3,'{"version":2,"optionIds":["explore"],"text":"","importance":"preference"}','answered');
DO $$ BEGIN IF public.interview_answer_active('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041',public.current_user_id(),'B8',4) THEN RAISE EXCEPTION 'Major-origin branch opened while exploring'; END IF; END $$;
UPDATE student_interview_answers SET structured_response='{"version":2,"optionIds":["few"],"text":"","importance":"preference"}',revision=2 WHERE id='c7400000-0000-4000-8000-000000000002';
DO $$ BEGIN IF NOT public.interview_answer_active('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041',public.current_user_id(),'B8',4) THEN RAISE EXCEPTION 'Major-origin branch did not open'; END IF; END $$;
-- A reworded question converts up from v3 to v4 and never back down.
INSERT INTO student_interview_answers(id,firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES
 ('c7400000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','I3',3,'{"version":2,"optionIds":[],"text":"Cleaner parks","importance":"preference"}','answered');
UPDATE student_interview_answers SET template_version=4,revision=2 WHERE id='c7400000-0000-4000-8000-000000000003';
SELECT pg_temp.must_fail($q$UPDATE student_interview_answers SET template_version=3,revision=3 WHERE id='c7400000-0000-4000-8000-000000000003'$q$);
-- Students cannot answer the new parent keys.
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','R14',4,'{"version":2,"optionIds":["money"],"text":"","importance":"preference"}','answered')$q$);
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_parent1"}',true);
-- Parent priorities are ranked, at most three, and stay private by default.
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000013','parent','R1',4,'{"version":2,"optionIds":["cost","academics","size","career"],"text":"","importance":"preference"}','answered')$q$);
INSERT INTO student_interview_answers(id,firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES
 ('c7400000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000013','parent','R1',4,'{"version":2,"optionIds":["cost","academics"],"text":"","importance":"preference"}','answered'),
 ('c7400000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000013','parent','R11',4,'{"version":2,"optionIds":["30_50"],"text":"","importance":"preference"}','answered'),
 ('c7400000-0000-4000-8000-000000000006','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000013','parent','R14',4,'{"version":2,"optionIds":["money"],"text":"","importance":"preference"}','answered');
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM student_interview_answers WHERE id='c7400000-0000-4000-8000-000000000004' AND audience='counselor' AND answer=E'1. Cost\n2. Academics and their major') THEN RAISE EXCEPTION 'Parent ranking rendering or default audience failed'; END IF;
 IF (SELECT count(*) FROM student_interview_answers WHERE id IN ('c7400000-0000-4000-8000-000000000005','c7400000-0000-4000-8000-000000000006') AND audience='counselor')<>2 THEN RAISE EXCEPTION 'Parent v4 default widened'; END IF;
END $$;
-- Parent keys stop at R14, and parents cannot answer student boundary keys.
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000013','parent','R15',4,'{"version":2,"optionIds":[],"text":"x","importance":"preference"}','answered')$q$);
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000013','parent','J5',4,'{"version":2,"optionIds":["money"],"text":"","importance":"preference"}','answered')$q$);
-- The student never sees a parent's private budget or off-limits list; the
-- other parent does not either.
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_student"}',true);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM student_interview_answers WHERE id IN ('c7400000-0000-4000-8000-000000000004','c7400000-0000-4000-8000-000000000005','c7400000-0000-4000-8000-000000000006')) THEN RAISE EXCEPTION 'Private parent v4 answer visible to the student'; END IF; END $$;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_parent2"}',true);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM student_interview_answers WHERE id IN ('c7400000-0000-4000-8000-000000000004','c7400000-0000-4000-8000-000000000005','c7400000-0000-4000-8000-000000000006')) THEN RAISE EXCEPTION 'Private parent v4 answer visible to the other parent'; END IF; END $$;
-- Cross-firm actors still see nothing.
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_beta_owner"}',true);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM student_interview_answers WHERE id::text LIKE 'c740%') THEN RAISE EXCEPTION 'Cross-firm v4 leak'; END IF; END $$;
ROLLBACK;
