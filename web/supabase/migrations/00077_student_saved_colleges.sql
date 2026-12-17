-- A save is a student's private research record. It never creates a suggestion,
-- application, official list entry or notification, and needs no interview.
CREATE TABLE public.student_saved_colleges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id uuid NOT NULL REFERENCES public.firms(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  college_id uuid NOT NULL REFERENCES public.colleges(id) ON DELETE CASCADE,
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (firm_id, student_id, user_id, college_id)
);

ALTER TABLE public.student_saved_colleges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_saved_colleges FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE (note), DELETE ON public.student_saved_colleges TO authenticated, service_role;

-- Check both the original author and the current student link. A new account
-- linked to the same student record does not inherit the author's notes.
CREATE POLICY saved_colleges_owner ON public.student_saved_colleges FOR ALL TO authenticated
USING (
  user_id = public.current_user_id() AND public.current_member_role() = 'student'
  AND public.interview_can_access(firm_id, student_id)
)
WITH CHECK (
  user_id = public.current_user_id() AND public.current_member_role() = 'student'
  AND public.interview_can_access(firm_id, student_id)
);

CREATE FUNCTION public.guard_saved_college() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  -- Validate that the subject is an active linked student on either DB client.
  IF public.work_actor(NEW.firm_id, NEW.user_id, NEW.student_id) IS DISTINCT FROM 'student' THEN
    RAISE EXCEPTION 'Only the linked student can save a college';
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := clock_timestamp();
    NEW.updated_at := NEW.created_at;
  ELSE
    IF (NEW.id, NEW.firm_id, NEW.student_id, NEW.user_id, NEW.college_id, NEW.created_at)
       IS DISTINCT FROM (OLD.id, OLD.firm_id, OLD.student_id, OLD.user_id, OLD.college_id, OLD.created_at) THEN
      RAISE EXCEPTION 'Saved college identity cannot change';
    END IF;
    -- Each write must invalidate an older optimistic update, even in one transaction.
    NEW.updated_at := greatest(clock_timestamp(), OLD.updated_at + interval '1 microsecond');
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_saved_college() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER guard_saved_college BEFORE INSERT OR UPDATE ON public.student_saved_colleges
  FOR EACH ROW EXECUTE FUNCTION public.guard_saved_college();

-- 00075 restamps updated_at on every write. Keep the original resolution time
-- during the backfill. The table lock covers this entire atomic block.
DO $backfill$
BEGIN
  ALTER TABLE public.student_college_suggestions ADD COLUMN submitted_at timestamptz;
  ALTER TABLE public.student_college_suggestions DISABLE TRIGGER guard_college_suggestion;
  UPDATE public.student_college_suggestions SET submitted_at = created_at;
  ALTER TABLE public.student_college_suggestions ENABLE TRIGGER guard_college_suggestion;
  ALTER TABLE public.student_college_suggestions
    ALTER COLUMN submitted_at SET NOT NULL,
    ALTER COLUMN submitted_at SET DEFAULT now();
END $backfill$;

-- Only notes the student actually sent and the counselor's reply go here.
-- History follows the same retention and read access as the live suggestion.
CREATE TABLE public.student_college_suggestion_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id uuid NOT NULL REFERENCES public.firms(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  college_id uuid NOT NULL REFERENCES public.colleges(id) ON DELETE CASCADE,
  suggestion_id uuid NOT NULL REFERENCES public.student_college_suggestions(id) ON DELETE CASCADE,
  note text NOT NULL,
  status text NOT NULL CHECK (status IN ('declined', 'withdrawn')),
  decision_note text NOT NULL,
  submitted_at timestamptz NOT NULL,
  decided_at timestamptz,
  resolved_at timestamptz NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX suggestion_history_student ON public.student_college_suggestion_history
  (firm_id, student_id, archived_at DESC);
CREATE INDEX suggestion_history_source ON public.student_college_suggestion_history (suggestion_id);

ALTER TABLE public.student_college_suggestion_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_college_suggestion_history FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.student_college_suggestion_history TO authenticated, service_role;
-- RLS on the source enforces the current student link or staff assignment,
-- and excludes parents. Require all four identifiers to match, even on reads.
CREATE POLICY suggestion_history_read ON public.student_college_suggestion_history
FOR SELECT TO authenticated USING (
  firm_id = public.firm_id() AND EXISTS (
    SELECT 1 FROM public.student_college_suggestions AS s
    WHERE s.id = student_college_suggestion_history.suggestion_id
      AND s.firm_id = student_college_suggestion_history.firm_id
      AND s.student_id = student_college_suggestion_history.student_id
      AND s.college_id = student_college_suggestion_history.college_id
  )
);

-- The trigger alone can append history. There is no client INSERT policy or
-- callable RPC. Its only input is the row already checked by the 00075 guard.
CREATE SCHEMA IF NOT EXISTS private;
CREATE FUNCTION private.stamp_college_submission() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.submitted_at := clock_timestamp();
    NEW.updated_at := NEW.submitted_at;
    RETURN NEW;
  END IF;

  IF (NEW.id, NEW.firm_id, NEW.student_id, NEW.college_id, NEW.suggested_by_user_id, NEW.created_at)
     IS DISTINCT FROM (OLD.id, OLD.firm_id, OLD.student_id, OLD.college_id, OLD.suggested_by_user_id, OLD.created_at) THEN
    RAISE EXCEPTION 'Suggestion identity cannot change';
  END IF;

  NEW.updated_at := greatest(clock_timestamp(), OLD.updated_at + interval '1 microsecond');
  IF OLD.status IN ('declined', 'withdrawn') AND NEW.status = 'pending' THEN
    INSERT INTO public.student_college_suggestion_history
      (firm_id, student_id, college_id, suggestion_id, note, status, decision_note,
       submitted_at, decided_at, resolved_at, archived_at)
    VALUES
      (OLD.firm_id, OLD.student_id, OLD.college_id, OLD.id, OLD.note, OLD.status, OLD.decision_note,
       OLD.submitted_at, OLD.decided_at, OLD.updated_at, NEW.updated_at);
    NEW.submitted_at := NEW.updated_at;
  ELSE
    -- Withdrawing or deciding a pending request cannot rewrite the student's note.
    IF NEW.note IS DISTINCT FROM OLD.note THEN
      RAISE EXCEPTION 'Only a new submission can change the suggestion note';
    END IF;
    NEW.submitted_at := OLD.submitted_at;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.stamp_college_submission() FROM PUBLIC, anon, authenticated, service_role;
-- PostgreSQL runs BEFORE triggers in name order, after guard_college_suggestion.
CREATE TRIGGER stamp_college_submission BEFORE INSERT OR UPDATE ON public.student_college_suggestions
  FOR EACH ROW EXECUTE FUNCTION private.stamp_college_submission();

-- Lock the exact submission the counselor reviewed. A withdrawal, repeat
-- request, or competing decision must not leave an orphaned list entry or
-- any of the writing assignments created by its normal insert trigger.
CREATE FUNCTION public.accept_college_suggestion(
  p_firm uuid, p_actor uuid, p_student uuid, p_suggestion uuid,
  p_submitted_at timestamptz, p_category text, p_decision_note text
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  catalog_id uuid;
  entry_id uuid;
BEGIN
  IF public.work_actor(p_firm, p_actor, p_student) NOT IN ('firm_owner', 'firm_admin', 'counselor') THEN
    RAISE EXCEPTION 'Not authorized to decide this suggestion';
  END IF;
  IF p_category IS NULL OR p_category NOT IN ('safety', 'likely', 'target', 'reach', 'far_reach') THEN
    RAISE EXCEPTION 'Choose a list category';
  END IF;

  SELECT college_id INTO catalog_id FROM public.student_college_suggestions
    WHERE firm_id = p_firm AND student_id = p_student AND id = p_suggestion
      AND submitted_at = p_submitted_at AND status = 'pending'
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Suggestion changed'; END IF;

  INSERT INTO public.student_colleges
    (firm_id, student_id, college_id, category, round_type, intended_major, status,
     created_by_user_id, updated_by_user_id)
  VALUES (p_firm, p_student, catalog_id, p_category, NULL, NULL, 'researching', p_actor, p_actor)
  RETURNING id INTO entry_id;

  UPDATE public.student_college_suggestions
    SET status = 'added', student_college_id = entry_id, decision_note = coalesce(p_decision_note, ''),
        decided_by_user_id = p_actor, decided_at = clock_timestamp()
    WHERE firm_id = p_firm AND student_id = p_student AND id = p_suggestion
      AND submitted_at = p_submitted_at AND status = 'pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Suggestion changed'; END IF;
  RETURN entry_id;
END $$;
REVOKE ALL ON FUNCTION public.accept_college_suggestion(uuid,uuid,uuid,uuid,timestamptz,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_college_suggestion(uuid,uuid,uuid,uuid,timestamptz,text,text) TO authenticated, service_role;
