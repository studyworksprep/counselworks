-- Student college suggestions (interview v3 follow-up).
-- Finishing stage 1 of the interview (the student's stage-1 checkpoint)
-- unlocks a student "Explore colleges" page. From it a student can suggest a
-- catalog college for their list; a counselor adds it (creating the normal
-- student_colleges row) or declines it with a note.
--
-- Visibility decision: suggestions are between the student and the counseling
-- team. Parents do not see pending or declined suggestions; an added college
-- reaches them through the college list as usual.
CREATE TABLE public.student_college_suggestions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 firm_id uuid NOT NULL REFERENCES firms(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 college_id uuid NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
 suggested_by_user_id uuid NOT NULL REFERENCES users(id),
 note text NOT NULL DEFAULT '' CHECK(length(note)<=1000),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','added','declined','withdrawn')),
 decided_by_user_id uuid REFERENCES users(id),
 decided_at timestamptz,
 decision_note text NOT NULL DEFAULT '' CHECK(length(decision_note)<=1000),
 student_college_id uuid REFERENCES student_colleges(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(firm_id,student_id,college_id),
 CHECK((status IN ('added','declined'))=(decided_by_user_id IS NOT NULL AND decided_at IS NOT NULL))
);
CREATE INDEX idx_college_suggestions_student ON public.student_college_suggestions(firm_id,student_id,status);

ALTER TABLE public.student_college_suggestions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_college_suggestions FROM anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.student_college_suggestions TO authenticated;
GRANT ALL ON public.student_college_suggestions TO service_role;

-- Staff with interview access to the student, and the student themself. Not parents.
CREATE POLICY college_suggestions_read ON public.student_college_suggestions FOR SELECT TO authenticated USING (
 public.interview_can_access(firm_id,student_id) AND (public.is_staff() OR public.current_member_role()='student'));
CREATE POLICY college_suggestions_insert ON public.student_college_suggestions FOR INSERT TO authenticated WITH CHECK (
 public.interview_can_access(firm_id,student_id) AND public.current_member_role()='student' AND suggested_by_user_id=public.current_user_id());
CREATE POLICY college_suggestions_update ON public.student_college_suggestions FOR UPDATE TO authenticated USING (
 public.interview_can_access(firm_id,student_id) AND (public.is_staff() OR public.current_member_role()='student')) WITH CHECK (
 public.interview_can_access(firm_id,student_id) AND (public.is_staff() OR public.current_member_role()='student'));

-- Transitions. A student suggests (only after finishing stage 1, and only a
-- college not already on the list), withdraws, or suggests again after a
-- withdrawal or decline. An owner, admin or assigned counselor adds (linking
-- the student_colleges row for the same student and college) or declines.
CREATE FUNCTION public.guard_college_suggestion() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE r text;
BEGIN
 IF current_user IN ('postgres','service_role') THEN NEW.updated_at:=now(); RETURN NEW; END IF;
 r:=public.work_actor(NEW.firm_id,public.current_user_id(),NEW.student_id);
 IF TG_OP='UPDATE' AND (NEW.id,NEW.firm_id,NEW.student_id,NEW.college_id,NEW.suggested_by_user_id,NEW.created_at)
  IS DISTINCT FROM (OLD.id,OLD.firm_id,OLD.student_id,OLD.college_id,OLD.suggested_by_user_id,OLD.created_at)
 THEN RAISE EXCEPTION 'Suggestion identity cannot change'; END IF;
 IF r='student' THEN
  IF NEW.suggested_by_user_id IS DISTINCT FROM public.current_user_id() THEN RAISE EXCEPTION 'Only the student can suggest a college'; END IF;
  IF NEW.status='pending' AND (TG_OP='INSERT' OR OLD.status IN ('declined','withdrawn')) THEN
   IF NOT EXISTS(SELECT 1 FROM student_interview_checkpoints c WHERE c.firm_id=NEW.firm_id AND c.student_id=NEW.student_id AND c.respondent_user_id=public.current_user_id() AND c.stage=1)
   THEN RAISE EXCEPTION 'Finish stage 1 of the interview first'; END IF;
   IF EXISTS(SELECT 1 FROM student_colleges sc WHERE sc.firm_id=NEW.firm_id AND sc.student_id=NEW.student_id AND sc.college_id=NEW.college_id)
   THEN RAISE EXCEPTION 'This college is already on your list'; END IF;
   NEW.decided_by_user_id:=NULL; NEW.decided_at:=NULL; NEW.decision_note:=''; NEW.student_college_id:=NULL;
   IF TG_OP='INSERT' THEN NEW.created_at:=now(); END IF;
  ELSIF TG_OP='UPDATE' AND OLD.status='pending' AND NEW.status='withdrawn' THEN
   IF (NEW.decided_by_user_id,NEW.decided_at,NEW.decision_note,NEW.student_college_id) IS DISTINCT FROM (OLD.decided_by_user_id,OLD.decided_at,OLD.decision_note,OLD.student_college_id)
   THEN RAISE EXCEPTION 'Only a counselor can decide a suggestion'; END IF;
  ELSE RAISE EXCEPTION 'Invalid suggestion change'; END IF;
 ELSIF r IN ('firm_owner','firm_admin','counselor') THEN
  IF TG_OP<>'UPDATE' OR OLD.status<>'pending' OR NEW.status NOT IN ('added','declined') OR NEW.note IS DISTINCT FROM OLD.note
  THEN RAISE EXCEPTION 'Invalid suggestion decision'; END IF;
  NEW.decided_by_user_id:=public.current_user_id(); NEW.decided_at:=now();
  IF NEW.status='added' THEN
   IF NEW.student_college_id IS NULL OR NOT EXISTS(SELECT 1 FROM student_colleges sc WHERE sc.id=NEW.student_college_id AND sc.firm_id=NEW.firm_id AND sc.student_id=NEW.student_id AND sc.college_id=NEW.college_id)
   THEN RAISE EXCEPTION 'Add the college to the list first'; END IF;
  ELSIF NEW.student_college_id IS NOT NULL THEN RAISE EXCEPTION 'A declined suggestion has no list entry'; END IF;
 ELSE RAISE EXCEPTION 'Not authorized to change college suggestions'; END IF;
 NEW.updated_at:=now();
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_college_suggestion() FROM PUBLIC,anon;
CREATE TRIGGER guard_college_suggestion BEFORE INSERT OR UPDATE ON public.student_college_suggestions
 FOR EACH ROW EXECUTE FUNCTION public.guard_college_suggestion();
