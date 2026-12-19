-- The student's own order for the colleges on their list. It lives on the
-- private save row (00077) so it shares that row's author and row-level
-- policy and never changes the counselor's sort_order on student_colleges.
-- NULL means "not placed yet": those colleges follow the placed ones in the
-- counselor's order.
ALTER TABLE public.student_saved_colleges
  ADD COLUMN list_position integer CHECK (list_position >= 0);

GRANT UPDATE (list_position) ON public.student_saved_colleges
  TO authenticated, service_role;

-- Reordering is not an edit of the note or plan. Keep the revision that
-- guards those forms unchanged when only the position moves, so an open
-- note draft still saves after the student drags a row.
CREATE OR REPLACE FUNCTION public.guard_saved_college() RETURNS trigger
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
    IF (NEW.note, NEW.private_interest, NEW.open_questions)
       IS DISTINCT FROM (OLD.note, OLD.private_interest, OLD.open_questions) THEN
      -- Each write must invalidate an older optimistic update, even in one transaction.
      NEW.updated_at := greatest(clock_timestamp(), OLD.updated_at + interval '1 microsecond');
    ELSE
      NEW.updated_at := OLD.updated_at;
    END IF;
  END IF;
  RETURN NEW;
END $$;
