\set ON_ERROR_STOP on
-- Student list actions (migration 00080): a student adds a college to their
-- own list and starts its application. Parents, staff, other students and
-- other firms are refused, and nothing else on the list can be changed.
BEGIN;

CREATE FUNCTION pg_temp.must_fail(statement text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE blocked boolean:=false;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN insufficient_privilege OR check_violation OR raise_exception OR foreign_key_violation OR unique_violation OR not_null_violation THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Expected rejection: %',statement; END IF;
END $$;
INSERT INTO colleges(id,name,slug) VALUES
 ('c8000000-0000-4000-8000-0000000000c1','List Action College','list-action-college'),
 ('c8000000-0000-4000-8000-0000000000c2','Pending Suggestion College','pending-suggestion-college'),
 ('c8000000-0000-4000-8000-0000000000c3','Removed College','removed-college');
INSERT INTO student_colleges(id,firm_id,student_id,college_id,category,status,created_by_user_id,updated_by_user_id) VALUES
 ('c8000000-0000-4000-8000-000000000013','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041',
  'c8000000-0000-4000-8000-0000000000c3','target','removed','a0000000-0000-4000-8000-000000000012','a0000000-0000-4000-8000-000000000012');
INSERT INTO student_interview_checkpoints(firm_id,student_id,respondent_user_id,stage)
 VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','a0000000-0000-4000-8000-000000000015',1)
 ON CONFLICT DO NOTHING;

SET LOCAL ROLE authenticated;

-- Everyone but the linked student is refused, whatever ids they pass.
DO $$
DECLARE actor text;
BEGIN
  FOREACH actor IN ARRAY ARRAY['test_clerk_alpha_parent1','test_clerk_alpha_counselor','test_clerk_alpha_owner',
                                'test_clerk_beta_student','test_clerk_beta_owner'] LOOP
    PERFORM set_config('request.jwt.claims',json_build_object('sub',actor)::text,true);
    BEGIN
      PERFORM public.student_add_college('a0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000015','c8000000-0000-4000-8000-0000000000c1');
      RAISE EXCEPTION 'leak';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM = 'leak' THEN RAISE EXCEPTION '% added a college as the student', actor; END IF;
    END;
    BEGIN
      PERFORM public.student_add_college('a0000000-0000-4000-8000-000000000001',
        public.current_user_id(),'c8000000-0000-4000-8000-0000000000c1');
      RAISE EXCEPTION 'leak';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM = 'leak' THEN RAISE EXCEPTION '% added a college as themself', actor; END IF;
    END;
  END LOOP;
END $$;
SELECT pg_temp.must_fail($q$SELECT private.own_student_for_list('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015')$q$);

SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_student"}',true);
-- The student still has no direct write to the list or to applications.
SELECT pg_temp.must_fail($q$INSERT INTO student_colleges(firm_id,student_id,college_id,category,created_by_user_id,updated_by_user_id)
 VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041','c8000000-0000-4000-8000-0000000000c1',
         'reach','a0000000-0000-4000-8000-000000000015','a0000000-0000-4000-8000-000000000015')$q$);
-- Another firm's id, an unknown college, a removed college and a pending suggestion are refused.
SELECT pg_temp.must_fail($q$SELECT public.student_add_college('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015','c8000000-0000-4000-8000-0000000000c1')$q$);
SELECT pg_temp.must_fail($q$SELECT public.student_add_college('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015','c8000000-0000-4000-8000-0000000000ff')$q$);
SELECT pg_temp.must_fail($q$SELECT public.student_add_college('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015','c8000000-0000-4000-8000-0000000000c3')$q$);
INSERT INTO student_college_suggestions(firm_id,student_id,college_id,suggested_by_user_id,note)
 VALUES ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000041',
         'c8000000-0000-4000-8000-0000000000c2','a0000000-0000-4000-8000-000000000015','Please look');
SELECT pg_temp.must_fail($q$SELECT public.student_add_college('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015','c8000000-0000-4000-8000-0000000000c2')$q$);

CREATE TEMP TABLE added AS SELECT public.student_add_college('a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000015','c8000000-0000-4000-8000-0000000000c1') AS id;
SELECT pg_temp.must_fail($q$SELECT public.student_add_college('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015','c8000000-0000-4000-8000-0000000000c1')$q$);
DO $$
DECLARE sc student_colleges; result jsonb; again jsonb;
BEGIN
  SELECT s.* INTO STRICT sc FROM student_colleges s JOIN added a ON a.id = s.id;
  IF sc.category <> 'unclassified' OR sc.status <> 'researching' OR sc.round_type IS NOT NULL
     OR sc.created_by_user_id <> 'a0000000-0000-4000-8000-000000000015'
     OR sc.interest_level IS NOT NULL OR sc.counselor_fit_rating IS NOT NULL OR sc.notes IS NOT NULL
    THEN RAISE EXCEPTION 'Student add wrote more than an unclassified researching entry'; END IF;

  -- Invalid rounds and oversized or malformed checklists are refused.
  BEGIN PERFORM public.student_start_application(sc.firm_id, sc.created_by_user_id, sc.id, 'priority', NULL, '[]'::jsonb);
    RAISE EXCEPTION 'leak'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='leak' THEN RAISE EXCEPTION 'Invalid round accepted'; END IF; END;
  BEGIN PERFORM public.student_start_application(sc.firm_id, sc.created_by_user_id, sc.id, 'rd', NULL, '{}'::jsonb);
    RAISE EXCEPTION 'leak'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='leak' THEN RAISE EXCEPTION 'Malformed checklist accepted'; END IF; END;
  -- A removed college cannot be started.
  BEGIN PERFORM public.student_start_application(sc.firm_id, sc.created_by_user_id, 'c8000000-0000-4000-8000-000000000013', 'rd', NULL, '[]'::jsonb);
    RAISE EXCEPTION 'leak'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='leak' THEN RAISE EXCEPTION 'Removed college started'; END IF; END;

  result := public.student_start_application(sc.firm_id, sc.created_by_user_id, sc.id, 'ea', '2027-11-01T00:00:00Z', '[{"key":"a","label":"A","done":false}]'::jsonb);
  again := public.student_start_application(sc.firm_id, sc.created_by_user_id, sc.id, 'rd', NULL, '[]'::jsonb);
  IF (result->>'created')::boolean IS NOT TRUE OR (again->>'created')::boolean IS NOT FALSE OR result->>'id' <> again->>'id'
    THEN RAISE EXCEPTION 'Starting an application is not idempotent'; END IF;
  IF NOT EXISTS (SELECT 1 FROM applications a WHERE a.id = (result->>'id')::uuid AND a.firm_id = sc.firm_id
      AND a.student_id = sc.student_id AND a.college_id = sc.college_id AND a.student_college_id = sc.id
      AND a.application_type = 'ea' AND a.stage = 'not_started' AND a.deadline_source = 'estimate'
      AND a.created_by_user_id = sc.created_by_user_id AND jsonb_array_length(a.checklist_json) = 1)
     OR NOT EXISTS (SELECT 1 FROM student_colleges WHERE id = sc.id AND status = 'applying' AND round_type = 'ea' AND category = 'unclassified')
    THEN RAISE EXCEPTION 'Application or list entry not written as expected'; END IF;
END $$;

-- Checklist items (migration 00081): the student ticks their own item and
-- nothing else on the application changes.
DO $$
DECLARE app applications; after applications; actor text;
BEGIN
  SELECT a.* INTO STRICT app FROM applications a JOIN added d ON d.id = a.student_college_id;
  PERFORM public.student_set_checklist_item(app.firm_id, app.created_by_user_id, app.id, 'a', true);
  SELECT * INTO STRICT after FROM applications WHERE id = app.id;
  IF after.checklist_json <> '[{"key":"a","label":"A","done":true}]'::jsonb OR after.stage <> app.stage
     OR after.deadline_at IS DISTINCT FROM app.deadline_at OR after.submitted_at IS NOT NULL
     OR after.updated_by_user_id <> app.created_by_user_id
    THEN RAISE EXCEPTION 'Checklist item write changed more than its done flag'; END IF;
  PERFORM public.student_set_checklist_item(app.firm_id, app.created_by_user_id, app.id, 'a', false);
  IF (SELECT checklist_json->0->>'done' FROM applications WHERE id = app.id) <> 'false'
    THEN RAISE EXCEPTION 'Checklist item could not be unticked'; END IF;
  -- Unknown keys and null values are refused.
  BEGIN PERFORM public.student_set_checklist_item(app.firm_id, app.created_by_user_id, app.id, 'missing', true);
    RAISE EXCEPTION 'leak'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='leak' THEN RAISE EXCEPTION 'Unknown checklist key accepted'; END IF; END;
  BEGIN PERFORM public.student_set_checklist_item(app.firm_id, app.created_by_user_id, app.id, 'a', NULL);
    RAISE EXCEPTION 'leak'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='leak' THEN RAISE EXCEPTION 'Null checklist value accepted'; END IF; END;
  -- Parents, staff, another student and another firm are refused.
  FOREACH actor IN ARRAY ARRAY['test_clerk_alpha_parent1','test_clerk_alpha_counselor','test_clerk_beta_student'] LOOP
    PERFORM set_config('request.jwt.claims',json_build_object('sub',actor)::text,true);
    BEGIN
      PERFORM public.student_set_checklist_item(app.firm_id, app.created_by_user_id, app.id, 'a', true);
      RAISE EXCEPTION 'leak';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM = 'leak' THEN RAISE EXCEPTION '% ticked the student checklist', actor; END IF;
    END;
    BEGIN
      PERFORM public.student_set_checklist_item(public.firm_id(), public.current_user_id(), app.id, 'a', true);
      RAISE EXCEPTION 'leak';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM = 'leak' THEN RAISE EXCEPTION '% ticked the checklist as themself', actor; END IF;
    END;
  END LOOP;
  PERFORM set_config('request.jwt.claims','{"sub":"test_clerk_alpha_student"}',true);
  IF (SELECT checklist_json->0->>'done' FROM applications WHERE id = app.id) <> 'false'
    THEN RAISE EXCEPTION 'A refused caller changed the checklist'; END IF;
END $$;

-- Nobody else can start the student's application, and the student cannot start one in another firm.
DO $$
DECLARE actor text; target uuid;
BEGIN
  SELECT id INTO target FROM added;
  FOREACH actor IN ARRAY ARRAY['test_clerk_alpha_parent1','test_clerk_alpha_counselor','test_clerk_beta_student'] LOOP
    PERFORM set_config('request.jwt.claims',json_build_object('sub',actor)::text,true);
    BEGIN
      PERFORM public.student_start_application('a0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000015', target, 'rd', NULL, '[]'::jsonb);
      RAISE EXCEPTION 'leak';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM = 'leak' THEN RAISE EXCEPTION '% started the application', actor; END IF;
    END;
    BEGIN
      PERFORM public.student_start_application(public.firm_id(), public.current_user_id(), target, 'rd', NULL, '[]'::jsonb);
      RAISE EXCEPTION 'leak';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM = 'leak' THEN RAISE EXCEPTION '% started the application as themself', actor; END IF;
    END;
  END LOOP;
END $$;

-- The service client (the app's fallback) may act for the signed-in student only.
RESET ROLE;
-- A submitted application's checklist is closed to the student.
UPDATE applications SET stage='submitted', submitted_at=now() WHERE student_college_id=(SELECT id FROM added);
SELECT pg_temp.must_fail($q$SELECT public.student_set_checklist_item('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015',(SELECT a.id FROM applications a JOIN added d ON d.id=a.student_college_id),'a',true)$q$);
SET LOCAL ROLE service_role;
SELECT pg_temp.must_fail($q$SELECT public.student_add_college('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000012','c8000000-0000-4000-8000-0000000000c2')$q$);
SELECT pg_temp.must_fail($q$SELECT public.student_add_college('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015','c8000000-0000-4000-8000-0000000000c2')$q$);
UPDATE student_college_suggestions SET status='withdrawn'
 WHERE student_id='a0000000-0000-4000-8000-000000000041' AND college_id='c8000000-0000-4000-8000-0000000000c2';
SELECT public.student_add_college('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015','c8000000-0000-4000-8000-0000000000c2');

ROLLBACK;
