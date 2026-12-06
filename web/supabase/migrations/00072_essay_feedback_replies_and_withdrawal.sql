-- Essay review clarity for the student writing workspace (2026-12-05).
--
-- 1. Replies. A comment can answer another comment, so a student's question
--    and the counselor's answer stay together instead of becoming separate
--    top-level comments. Replies are one level deep, belong to the same essay
--    and version as the comment they answer, carry no quote or coaching
--    citation, and are resolved with their thread.
-- 2. Honest status after a student edits a submitted essay. Any change to an
--    essay in review still withdraws the submission (the review is bound to
--    the submitted version), but a student's own edit now returns the essay to
--    "draft" instead of "revision_requested", which told both the student and
--    the counselor that the counselor had asked for changes.
--
-- No new table, role, policy or service-role path. essay_feedback keeps its
-- existing tenant, coaching and AI-citation policies; the new column is
-- covered by them and guarded below.

ALTER TABLE essay_feedback ADD COLUMN parent_feedback_id uuid REFERENCES essay_feedback(id) ON DELETE CASCADE;
CREATE INDEX idx_essay_feedback_parent ON essay_feedback(parent_feedback_id) WHERE parent_feedback_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.guard_essay_feedback() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE e essay_drafts; r text; parent essay_feedback;
BEGIN
 -- Thread structure is data integrity, not authorization, so it is checked for
 -- every writer, including the service role.
 IF TG_OP='UPDATE' AND NEW.parent_feedback_id IS DISTINCT FROM OLD.parent_feedback_id THEN RAISE EXCEPTION 'Feedback source is immutable'; END IF;
 IF TG_OP='INSERT' AND NEW.parent_feedback_id IS NOT NULL THEN
  SELECT * INTO parent FROM essay_feedback WHERE id=NEW.parent_feedback_id AND firm_id=NEW.firm_id AND essay_draft_id=NEW.essay_draft_id;
  IF parent.id IS NULL OR parent.parent_feedback_id IS NOT NULL THEN RAISE EXCEPTION 'Reply to a comment on this essay'; END IF;
  IF parent.resolved_at IS NOT NULL THEN RAISE EXCEPTION 'This comment is resolved'; END IF;
  IF NEW.quoted_text IS NOT NULL OR NEW.anchor_start IS NOT NULL OR NEW.anchor_end IS NOT NULL OR NEW.coach_request_id IS NOT NULL OR NEW.resolved_at IS NOT NULL
   OR NEW.version_number IS DISTINCT FROM parent.version_number THEN RAISE EXCEPTION 'A reply stays with the comment it answers'; END IF;
 END IF;
 IF current_user IN ('postgres','service_role') THEN RETURN NEW; END IF;
 SELECT * INTO e FROM essay_drafts WHERE id=NEW.essay_draft_id AND firm_id=NEW.firm_id;
 r:=public.work_actor(NEW.firm_id,public.current_user_id(),e.student_id);
 IF r NOT IN ('student','firm_owner','firm_admin','counselor','essay_coach','tutor') OR e.id IS NULL OR (r='student' AND (e.visibility_scope NOT IN ('student','family','firm') OR e.status IN ('approved','final'))) THEN RAISE EXCEPTION 'Coaching access required'; END IF;
 IF TG_OP='UPDATE' THEN
  IF (NEW.id,NEW.firm_id,NEW.essay_draft_id,NEW.version_number,NEW.author_user_id,NEW.body,NEW.quoted_text,NEW.anchor_start,NEW.anchor_end,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.firm_id,OLD.essay_draft_id,OLD.version_number,OLD.author_user_id,OLD.body,OLD.quoted_text,OLD.anchor_start,OLD.anchor_end,OLD.created_at) THEN RAISE EXCEPTION 'Feedback source is immutable'; END IF;
 ELSE
  IF NEW.author_user_id IS DISTINCT FROM public.current_user_id() OR NOT EXISTS(SELECT 1 FROM essay_draft_versions WHERE essay_draft_id=e.id AND version_number=NEW.version_number) OR length(btrim(NEW.body)) NOT BETWEEN 1 AND 12000 OR length(coalesce(NEW.quoted_text,''))>8000 THEN RAISE EXCEPTION 'Save the current draft before adding feedback'; END IF;
  IF NEW.quoted_text IS NOT NULL AND NOT EXISTS(SELECT 1 FROM essay_draft_versions v WHERE v.essay_draft_id=e.id AND v.version_number=NEW.version_number AND position(NEW.quoted_text IN v.body)>0) THEN RAISE EXCEPTION 'Save the quoted draft before adding feedback'; END IF;
 END IF;
 RETURN NEW;
END $$;

-- Resolving (or reopening) a comment carries its replies with it, so a
-- resolved thread never leaves open rows behind.
CREATE FUNCTION public.resolve_essay_feedback_replies() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
 UPDATE essay_feedback SET resolved_at=NEW.resolved_at
  WHERE parent_feedback_id=NEW.id AND firm_id=NEW.firm_id AND resolved_at IS DISTINCT FROM NEW.resolved_at;
 RETURN NULL;
END $$;
CREATE TRIGGER resolve_essay_feedback_replies AFTER UPDATE OF resolved_at ON essay_feedback FOR EACH ROW
 WHEN (NEW.parent_feedback_id IS NULL AND NEW.resolved_at IS DISTINCT FROM OLD.resolved_at) EXECUTE FUNCTION public.resolve_essay_feedback_replies();
REVOKE ALL ON FUNCTION public.resolve_essay_feedback_replies() FROM PUBLIC, anon;

-- write_essay is unchanged except for the status a withdrawn submission takes.
CREATE OR REPLACE FUNCTION public.write_essay(p_firm uuid, p_actor uuid, p_essay uuid, p_action text, p_body text DEFAULT NULL::text, p_expected uuid DEFAULT NULL::uuid, p_feedback text DEFAULT NULL::text, p_commentary text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE e essay_drafts; v essay_draft_versions; r text; vid uuid; next_version integer; t record;
BEGIN
  SELECT * INTO e FROM essay_drafts WHERE id=p_essay AND firm_id=p_firm FOR UPDATE;
  IF e.id IS NULL THEN RAISE EXCEPTION 'Essay not found'; END IF;
  r:=public.work_actor(p_firm,p_actor,e.student_id);
  IF r='parent_guardian' OR (r='student' AND e.visibility_scope NOT IN ('student','family')) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_action IN ('save','autosave') THEN
    IF e.status IN ('approved','final') THEN RAISE EXCEPTION 'Reopen the essay before editing'; END IF;
    next_version:=e.current_version_number+CASE WHEN p_action='save' THEN 1 ELSE 0 END;
    IF p_action='save' THEN
      INSERT INTO essay_draft_versions(essay_draft_id,version_number,body,commentary,created_by_user_id)
        VALUES(e.id,next_version,p_body,p_commentary,p_actor);
    END IF;
    UPDATE essay_drafts SET body=p_body,current_version_number=next_version,
      -- A change while the essay is in review withdraws that submission. When the
      -- student made the change, the essay goes back to their draft; only staff
      -- edits (and explicit staff reviews below) read as a revision request.
      status=CASE WHEN status='in_review' AND (body IS DISTINCT FROM p_body OR p_action='save')
        THEN CASE WHEN r='student' THEN 'draft' ELSE 'revision_requested' END ELSE status END,
      updated_by_user_id=p_actor WHERE id=e.id AND firm_id=p_firm;
    IF e.body IS DISTINCT FROM p_body THEN
      UPDATE tasks SET status='in_progress',updated_by_user_id=p_actor WHERE firm_id=p_firm AND related_entity_type='essay' AND related_entity_id=e.id
        AND completion_mode<>'simple' AND status='pending' AND NOT owner_pending AND NOT dependency_blocked AND NOT needs_attention
        AND (r<>'student' OR assigned_user_id=p_actor) AND archived_at IS NULL;
    END IF;
    IF e.status='in_review' AND (e.body IS DISTINCT FROM p_body OR p_action='save') THEN
      UPDATE tasks SET status='changes_requested',review_feedback='The draft changed after submission. Submit the revised version.',updated_by_user_id=p_actor
        WHERE firm_id=p_firm AND related_entity_type='essay' AND related_entity_id=e.id AND completion_mode<>'simple' AND status='submitted';
    END IF;
  ELSIF p_action='submit' THEN
    IF e.status IN ('approved','final') THEN RAISE EXCEPTION 'Reopen the essay before submitting'; END IF;
    IF r='student' AND EXISTS (SELECT 1 FROM tasks WHERE firm_id=p_firm AND related_entity_type='essay' AND related_entity_id=e.id AND completion_mode<>'simple' AND archived_at IS NULL AND assigned_user_id IS DISTINCT FROM p_actor) THEN RAISE EXCEPTION 'Only the task owner may submit this essay'; END IF;
    IF nullif(trim(e.body),'') IS NULL THEN RAISE EXCEPTION 'Write the essay before submitting'; END IF;
    IF EXISTS (SELECT 1 FROM tasks WHERE firm_id=p_firm AND related_entity_type='essay' AND related_entity_id=e.id
      AND completion_mode<>'simple' AND archived_at IS NULL AND (owner_pending OR dependency_blocked OR needs_attention)) THEN RAISE EXCEPTION 'Resolve blocked linked tasks before submitting'; END IF;
    IF e.status='in_review' AND e.submitted_version_id IS NOT NULL THEN RETURN jsonb_build_object('version',e.current_version_number,'submission',e.submitted_version_id); END IF;
    next_version:=e.current_version_number+1;
    INSERT INTO essay_draft_versions(essay_draft_id,version_number,body,created_by_user_id)
      VALUES(e.id,next_version,e.body,p_actor) RETURNING id INTO vid;
    UPDATE essay_drafts SET status='in_review',current_version_number=next_version,submitted_version_id=vid,updated_by_user_id=p_actor WHERE id=e.id AND firm_id=p_firm;
    UPDATE tasks SET submitted_version_id=vid,submitted_document_id=NULL,review_feedback=NULL,
      status=CASE WHEN completion_mode='evidence' THEN 'completed' ELSE 'submitted' END,
      completed_at=CASE WHEN completion_mode='evidence' THEN now() ELSE NULL END,updated_by_user_id=p_actor
      WHERE firm_id=p_firm AND related_entity_type='essay' AND related_entity_id=e.id AND completion_mode<>'simple' AND archived_at IS NULL;
  ELSIF p_action IN ('approved','final','revision_requested','draft') THEN
    IF r IN ('student','parent_guardian') THEN RAISE EXCEPTION 'Only staff may review'; END IF;
    IF p_action IN ('approved','final','revision_requested') THEN
      IF p_expected IS NULL OR e.submitted_version_id IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'Submission changed. Refresh before reviewing'; END IF;
      SELECT * INTO v FROM essay_draft_versions WHERE id=p_expected AND essay_draft_id=e.id;
      IF v.id IS NULL OR v.body IS DISTINCT FROM e.body OR v.version_number<>e.current_version_number THEN RAISE EXCEPTION 'The draft changed. Ask for a new submission'; END IF;
      IF p_action='revision_requested' AND nullif(trim(p_feedback),'') IS NULL THEN RAISE EXCEPTION 'Feedback is required'; END IF;
      IF (p_action IN ('approved','final') AND e.status NOT IN ('in_review','approved','final')) OR
         (p_action='revision_requested' AND e.status NOT IN ('in_review','revision_requested')) THEN RAISE EXCEPTION 'Submit the current draft first'; END IF;
      IF EXISTS (SELECT 1 FROM tasks WHERE firm_id=p_firm AND related_entity_type='essay' AND related_entity_id=e.id
        AND completion_mode='review_required' AND archived_at IS NULL AND
        (reviewer_user_id IS DISTINCT FROM p_actor OR dependency_blocked OR needs_attention OR owner_pending)) THEN RAISE EXCEPTION 'The assigned reviewer must resolve linked tasks first'; END IF;
    END IF;
    UPDATE essay_drafts SET status=p_action,updated_by_user_id=p_actor WHERE id=e.id AND firm_id=p_firm;
    UPDATE tasks SET status=CASE WHEN p_action IN ('approved','final') THEN 'completed' ELSE 'changes_requested' END,
      completed_at=CASE WHEN p_action IN ('approved','final') THEN now() ELSE NULL END,review_feedback=p_feedback,updated_by_user_id=p_actor
      WHERE firm_id=p_firm AND related_entity_type='essay' AND related_entity_id=e.id AND completion_mode<>'simple' AND archived_at IS NULL;
    IF nullif(trim(p_feedback),'') IS NOT NULL THEN
      INSERT INTO essay_feedback(firm_id,essay_draft_id,version_number,author_user_id,body)
        SELECT p_firm,e.id,v.version_number,p_actor,p_feedback WHERE NOT EXISTS
        (SELECT 1 FROM essay_feedback WHERE firm_id=p_firm AND essay_draft_id=e.id AND version_number=v.version_number AND author_user_id=p_actor AND body=p_feedback);
    END IF;
  ELSE RAISE EXCEPTION 'Invalid essay action'; END IF;
  RETURN jsonb_build_object('version',coalesce(next_version,e.current_version_number),'submission',coalesce(vid,e.submitted_version_id));
END $function$;
