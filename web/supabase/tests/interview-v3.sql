\set ON_ERROR_STOP on
-- Interview v3 (migration 00073): college-list stage 1, choice limits, college
-- pickers, explicit upward conversion and parent college-list questions.
BEGIN;
CREATE FUNCTION pg_temp.must_fail(statement text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE blocked boolean:=false;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN insufficient_privilege OR check_violation OR raise_exception OR foreign_key_violation OR unique_violation OR invalid_text_representation THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Expected rejection: %',statement; END IF;
END $$;
INSERT INTO colleges(id,name,slug) VALUES ('c7300000-0000-4000-8000-0000000000c1','Fixture Tech University','fixture-tech-university');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_student"}',true);
-- A v3 preference renders its options and the new importance wording.
INSERT INTO student_interview_answers(id,firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state,audience) VALUES
 ('c7300000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','LIST_SIZE',3,'{"version":2,"optionIds":["medium","large"],"text":"","importance":"requirement"}','answered',NULL);
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM student_interview_answers WHERE id='c7300000-0000-4000-8000-000000000001' AND audience='family' AND answer=E'5,000 to 15,000\n15,000 to 30,000\nHow much it matters: Deal-breaker') THEN RAISE EXCEPTION 'v3 rendering or default audience failed'; END IF;
END $$;
-- A retired key cannot be answered at v3, and v3 options are checked against v3.
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','FIT_SIZE',3,'{"version":2,"optionIds":["small"],"text":"","importance":"preference"}','answered')$q$);
SELECT pg_temp.must_fail($q$UPDATE student_interview_answers SET structured_response='{"version":2,"optionIds":["small_town"],"text":"","importance":"preference"}',revision=2 WHERE id='c7300000-0000-4000-8000-000000000001'$q$);
-- maxChoices: Saturday night allows two picks.
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','LIST_SATURDAY',3,'{"version":2,"optionIds":["party","big_event","city"],"text":"","importance":"preference"}','answered')$q$);
INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES
 ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','LIST_SATURDAY',3,'{"version":2,"optionIds":["party","big_event"],"text":"","importance":"preference"}','answered');
-- College pickers store catalog ids and render college names.
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','LIST_COLLEGES_LIKED',3,'{"version":2,"optionIds":["c7300000-0000-4000-8000-0000000000ff"],"text":"","importance":"preference"}','answered')$q$);
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','LIST_COLLEGES_LIKED',3,'{"version":2,"optionIds":["Carnegie Mellon"],"text":"","importance":"preference"}','answered')$q$);
INSERT INTO student_interview_answers(id,firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES
 ('c7300000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','LIST_COLLEGES_LIKED',3,'{"version":2,"optionIds":["c7300000-0000-4000-8000-0000000000c1"],"text":"Robotics lab","importance":"preference"}','answered');
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM student_interview_answers WHERE id='c7300000-0000-4000-8000-000000000002' AND answer=E'Fixture Tech University\nRobotics lab') THEN RAISE EXCEPTION 'College picker rendering failed'; END IF; END $$;
-- Branches follow the v3 trigger answer.
INSERT INTO student_interview_answers(id,firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES
 ('c7300000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','LIST_MAJOR_STATUS',3,'{"version":2,"optionIds":["explore"],"text":"","importance":"preference"}','answered');
DO $$ BEGIN IF public.interview_answer_active('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041',public.current_user_id(),'LIST_FIELDS',3) THEN RAISE EXCEPTION 'Fields branch opened while exploring'; END IF; END $$;
UPDATE student_interview_answers SET structured_response='{"version":2,"optionIds":["set"],"text":"","importance":"preference"}',revision=2 WHERE id='c7300000-0000-4000-8000-000000000003';
DO $$ BEGIN IF NOT public.interview_answer_active('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041',public.current_user_id(),'LIST_FIELDS',3) THEN RAISE EXCEPTION 'Fields branch did not open'; END IF; END $$;
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','LIST_FIELDS',3,'{"version":2,"optionIds":["cs","engineering","business","economics"],"text":"","importance":"preference"}','answered')$q$);
-- A reworded question: the v2 answer converts up to v3 and never back down.
INSERT INTO student_interview_answers(id,firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES
 ('c7300000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','C5',2,'{"version":2,"optionIds":[],"text":"Homework should be optional","importance":"preference"}','answered');
UPDATE student_interview_answers SET template_version=3,revision=2 WHERE id='c7300000-0000-4000-8000-000000000004';
SELECT pg_temp.must_fail($q$UPDATE student_interview_answers SET template_version=2,revision=3 WHERE id='c7300000-0000-4000-8000-000000000004'$q$);
-- Parents answer R9/R10; students cannot, and parents cannot answer student keys.
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015','student','R9',3,'{"version":2,"optionIds":["need_aid"],"text":"","importance":"preference"}','answered')$q$);
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_parent1"}',true);
INSERT INTO student_interview_answers(id,firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES
 ('c7300000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000013','parent','R9',3,'{"version":2,"optionIds":["need_aid"],"text":"","importance":"requirement"}','answered');
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM student_interview_answers WHERE id='c7300000-0000-4000-8000-000000000005' AND audience='counselor') THEN RAISE EXCEPTION 'Parent v3 default widened'; END IF; END $$;
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000013','parent','LIST_COST',3,'{"version":2,"optionIds":["need_aid"],"text":"","importance":"preference"}','answered')$q$);
SELECT pg_temp.must_fail($q$INSERT INTO student_interview_answers(firm_id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,state) VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000013','parent','R11',3,'{"version":2,"optionIds":[],"text":"x","importance":"preference"}','answered')$q$);
-- Cross-firm actors still see nothing.
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_beta_owner"}',true);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM student_interview_answers WHERE id::text LIKE 'c730%') THEN RAISE EXCEPTION 'Cross-firm v3 leak'; END IF; END $$;
ROLLBACK;
