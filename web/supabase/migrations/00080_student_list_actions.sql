-- Students manage the pool of colleges they are exploring (product decision,
-- Dec 2026): a student may add a catalog college to their own list and start
-- the application for a college already on it, without a counselor's
-- approval. The counselor is notified by the app and still owns the category.
--
-- student_colleges and applications stay staff-write under RLS (00016). These
-- two functions are the only student write paths, so they are SECURITY
-- DEFINER and re-check everything themselves: the caller's identity, an
-- active student membership in the firm, and the link to the student record.
-- Parents and staff are refused; staff keep their own functions (00050).

-- The linked student id for p_actor, or an exception. Inside a SECURITY
-- DEFINER function current_user is the owner, so identity comes from the
-- request's own role setting: the service client is trusted to pass the
-- signed-in user (as everywhere else); any other caller must be p_actor.
CREATE FUNCTION private.own_student_for_list(p_firm uuid, p_actor uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE sid uuid;
BEGIN
  IF coalesce(current_setting('role', true), '') <> 'service_role'
     AND (public.current_user_id() IS DISTINCT FROM p_actor OR public.firm_id() IS DISTINCT FROM p_firm) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.firm_memberships
      WHERE firm_id = p_firm AND user_id = p_actor AND status = 'active' AND role = 'student') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  SELECT id INTO sid FROM public.students WHERE firm_id = p_firm AND user_id = p_actor;
  IF sid IS NULL THEN RAISE EXCEPTION 'Not authorized'; END IF;
  RETURN sid;
END $$;
REVOKE ALL ON FUNCTION private.own_student_for_list(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Add a catalog college to the student's own list. It starts 'unclassified'
-- (the display value the portals already use for a college with no usable
-- category) until the counselor assigns one. Staff still cannot choose
-- 'unclassified' themselves.
CREATE FUNCTION public.student_add_college(p_firm uuid, p_actor uuid, p_college uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE sid uuid; entry_id uuid; existing text;
BEGIN
  sid := private.own_student_for_list(p_firm, p_actor);
  PERFORM 1 FROM public.students WHERE id = sid AND firm_id = p_firm FOR UPDATE;
  IF NOT EXISTS (SELECT 1 FROM public.colleges WHERE id = p_college) THEN
    RAISE EXCEPTION 'College not found';
  END IF;
  SELECT status INTO existing FROM public.student_colleges
    WHERE firm_id = p_firm AND student_id = sid AND college_id = p_college;
  IF existing = 'removed' THEN RAISE EXCEPTION 'College was removed'; END IF;
  IF existing IS NOT NULL THEN RAISE EXCEPTION 'College already listed'; END IF;
  -- A suggestion the counselor has not answered stays the counselor's call.
  IF EXISTS (SELECT 1 FROM public.student_college_suggestions
      WHERE firm_id = p_firm AND student_id = sid AND college_id = p_college AND status = 'pending') THEN
    RAISE EXCEPTION 'Suggestion pending';
  END IF;
  INSERT INTO public.student_colleges
    (firm_id, student_id, college_id, category, round_type, intended_major, status,
     created_by_user_id, updated_by_user_id)
  VALUES (p_firm, sid, p_college, 'unclassified', NULL, NULL, 'researching', p_actor, p_actor)
  RETURNING id INTO entry_id;
  RETURN entry_id;
END $$;
REVOKE ALL ON FUNCTION public.student_add_college(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.student_add_college(uuid, uuid, uuid) TO authenticated, service_role;

-- Start the application for a college on the student's own list. Mirrors
-- create_college_application (00050): idempotent, and the list entry moves
-- to 'applying' in the same transaction. The deadline is always an estimate
-- for the counselor to confirm.
CREATE FUNCTION public.student_start_application(
  p_firm uuid, p_actor uuid, p_college uuid, p_round text, p_deadline timestamptz, p_checklist jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE sid uuid; sc public.student_colleges; app_id uuid;
BEGIN
  sid := private.own_student_for_list(p_firm, p_actor);
  SELECT * INTO sc FROM public.student_colleges
    WHERE id = p_college AND firm_id = p_firm AND student_id = sid FOR UPDATE;
  IF sc.id IS NULL OR sc.status = 'removed' THEN RAISE EXCEPTION 'College not found'; END IF;
  IF p_round IS NULL OR p_round NOT IN ('ea','ed','ed2','rea','rd','rolling') THEN
    RAISE EXCEPTION 'Invalid application details';
  END IF;
  IF p_checklist IS NULL OR jsonb_typeof(p_checklist) <> 'array' OR pg_column_size(p_checklist) > 16384 THEN
    RAISE EXCEPTION 'Invalid application details';
  END IF;
  SELECT id INTO app_id FROM public.applications WHERE firm_id = p_firm AND student_college_id = sc.id;
  IF app_id IS NOT NULL THEN RETURN jsonb_build_object('id', app_id, 'created', false); END IF;
  INSERT INTO public.applications(firm_id, student_id, college_id, student_college_id, application_type, stage,
    deadline_at, deadline_source, checklist_json, created_by_user_id, updated_by_user_id)
    VALUES (p_firm, sid, sc.college_id, sc.id, p_round, 'not_started', p_deadline, 'estimate', p_checklist, p_actor, p_actor)
    RETURNING id INTO app_id;
  UPDATE public.student_colleges SET status = 'applying', round_type = p_round, updated_by_user_id = p_actor, updated_at = now()
    WHERE firm_id = p_firm AND id = sc.id;
  RETURN jsonb_build_object('id', app_id, 'created', true);
END $$;
REVOKE ALL ON FUNCTION public.student_start_application(uuid, uuid, uuid, text, timestamptz, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.student_start_application(uuid, uuid, uuid, text, timestamptz, jsonb) TO authenticated, service_role;

-- Required supplements are assigned when staff add a college (00047/00050);
-- that assignment authorizes the row's creator as staff. A college the
-- student adds is still being explored, so it starts with no writing
-- assigned. Staff assign its prompts from the college workspace as before.
CREATE OR REPLACE FUNCTION public.assign_college_library_prompts() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM firm_memberships
      WHERE firm_id=NEW.firm_id AND user_id=NEW.created_by_user_id AND status='active' AND role='student') THEN
    RETURN NEW;
  END IF;
  PERFORM public.assign_college_prompts(NEW.firm_id,NEW.created_by_user_id,NEW.id);
  RETURN NEW;
END $$;

-- The same holds when the student starts the application: existing writing
-- for the college is linked to it, but no new prompts are assigned on the
-- student's authority. The app notifies the counselor, who assigns them.
CREATE OR REPLACE FUNCTION public.link_library_essays_to_application() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM firm_memberships
      WHERE firm_id=NEW.firm_id AND user_id=NEW.created_by_user_id AND status='active' AND role='student') THEN
    -- Also covers a pre-existing list whose prompt library became available later.
    PERFORM public.assign_college_prompts(NEW.firm_id,NEW.created_by_user_id,NEW.student_college_id);
  END IF;
  UPDATE essay_drafts SET application_id=NEW.id
    WHERE firm_id=NEW.firm_id AND student_id=NEW.student_id
      AND student_college_id=NEW.student_college_id AND application_id IS NULL;
  RETURN NEW;
END $$;
