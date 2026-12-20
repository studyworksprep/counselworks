-- On My Applications a student ticks their own checklist items (product
-- decision, Dec 2026). applications stay staff-write under RLS (00016), so
-- this SECURITY DEFINER function is the only student write to a checklist.
-- It changes one item's "done" flag and nothing else: not the labels, the
-- set of items, the stage, the deadline or the submission record. The
-- counselor still records submission, and may change any item back.
--
-- Identity is checked by private.own_student_for_list (00080): the caller
-- must be the linked, active student of p_firm, on either database client.
CREATE FUNCTION public.student_set_checklist_item(
  p_firm uuid, p_actor uuid, p_application uuid, p_key text, p_done boolean
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE sid uuid; app public.applications; idx integer;
BEGIN
  sid := private.own_student_for_list(p_firm, p_actor);
  IF p_key IS NULL OR p_done IS NULL OR length(p_key) > 200 THEN
    RAISE EXCEPTION 'Checklist item not found';
  END IF;
  SELECT * INTO app FROM public.applications
    WHERE id = p_application AND firm_id = p_firm AND student_id = sid FOR UPDATE;
  IF app.id IS NULL THEN RAISE EXCEPTION 'Application not found'; END IF;
  -- Once the application is handed in (or awaiting the counselor's
  -- confirmation of that), the checklist is a record, not a to-do list.
  IF app.stage NOT IN ('not_started', 'in_progress') OR app.submitted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Application is closed';
  END IF;
  IF app.checklist_json IS NULL OR jsonb_typeof(app.checklist_json) <> 'array' THEN
    RAISE EXCEPTION 'Checklist item not found';
  END IF;
  SELECT (ord - 1)::integer INTO idx
    FROM jsonb_array_elements(app.checklist_json) WITH ORDINALITY AS e(item, ord)
    WHERE jsonb_typeof(item) = 'object' AND item->>'key' = p_key
    ORDER BY ord LIMIT 1;
  IF idx IS NULL THEN RAISE EXCEPTION 'Checklist item not found'; END IF;
  UPDATE public.applications
    SET checklist_json = jsonb_set(checklist_json, ARRAY[idx::text, 'done'], to_jsonb(p_done)),
        updated_by_user_id = p_actor, updated_at = now()
    WHERE id = app.id AND firm_id = p_firm;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.student_set_checklist_item(uuid, uuid, uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.student_set_checklist_item(uuid, uuid, uuid, text, boolean) TO authenticated, service_role;
