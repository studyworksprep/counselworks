-- Catalog review: approve every pending suggestion of chosen types, and apply
-- chosen types automatically as the Scorecard ingest finds them.
--
-- A type is "<field>:<effect>". Effects: fill (the catalog value was blank),
-- formatting (classified cosmetic) and change (everything else, including
-- suggestions that were never classified). Linking a possible duplicate to a
-- Scorecard record is "duplicate_link". The list mirrors
-- src/lib/constants/catalog-review.ts.
--
-- The catalog is shared by every firm, so both controls belong to the firm
-- already designated to operate the "general" college discovery feed (00086).

-- Auto-approved rows have no reviewer. A NULL reviewer alone cannot say so,
-- because deleting a user also clears reviewed_by_user_id.
ALTER TABLE public.college_discrepancy_flags
  ADD COLUMN auto_approved boolean NOT NULL DEFAULT false;

CREATE TABLE public.college_catalog_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  -- duplicate_link is deliberately absent. It matches on name alone, and the
  -- linked record then supplies the college's admissions and cost figures.
  auto_approve_types text[] NOT NULL DEFAULT '{}' CHECK (
    array_position(auto_approve_types, NULL) IS NULL AND auto_approve_types <@ ARRAY[
      'name:fill','name:formatting','name:change',
      'city:fill','city:formatting','city:change',
      'state_region:fill','state_region:formatting','state_region:change',
      'website_url:fill','website_url:formatting','website_url:change',
      'institution_type:fill','institution_type:formatting','institution_type:change',
      'locale_type:fill','locale_type:formatting','locale_type:change'
    ])
);
INSERT INTO public.college_catalog_settings DEFAULT VALUES;
ALTER TABLE public.college_catalog_settings ENABLE ROW LEVEL SECURITY;
-- No policies: only the functions below read or write this row.
REVOKE ALL ON public.college_catalog_settings FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION private.catalog_flag_type(p_kind text, p_field text, p_current text, p_classification text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN p_kind = 'potential_duplicate' THEN 'duplicate_link'
    WHEN btrim(coalesce(p_current, '')) = '' THEN p_field || ':fill'
    WHEN p_classification = 'cosmetic' THEN p_field || ':formatting'
    ELSE p_field || ':change'
  END;
$$;

-- What approving a suggestion would do to the catalog as it is now:
--   ready    the catalog still holds the value the suggestion was based on
--   current  the catalog already holds the proposed value
--   changed  the catalog was edited since, so a person has to look
CREATE FUNCTION private.catalog_flag_state(f public.college_discrepancy_flags, c public.colleges)
RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN f.kind = 'potential_duplicate' THEN CASE
      WHEN f.proposed_scorecard_id IS NULL THEN 'changed'
      WHEN c.scorecard_id = f.proposed_scorecard_id THEN 'current'
      WHEN c.scorecard_id IS NOT NULL OR EXISTS (
        SELECT 1 FROM public.colleges o WHERE o.scorecard_id = f.proposed_scorecard_id) THEN 'changed'
      ELSE 'ready' END
    WHEN f.field_name NOT IN ('name','city','state_region','website_url','institution_type','locale_type')
      OR f.field_name IS NULL OR btrim(coalesce(f.proposed_value, '')) = '' THEN 'changed'
    WHEN regexp_replace(btrim(coalesce(v.live, '')), '\s+', ' ', 'g')
       = regexp_replace(btrim(f.proposed_value), '\s+', ' ', 'g') THEN 'current'
    WHEN btrim(coalesce(v.live, '')) = btrim(coalesce(f.current_value, '')) THEN 'ready'
    ELSE 'changed' END
  FROM (SELECT CASE f.field_name
    WHEN 'name' THEN c.name WHEN 'city' THEN c.city WHEN 'state_region' THEN c.state_region
    WHEN 'website_url' THEN c.website_url WHEN 'institution_type' THEN c.institution_type
    WHEN 'locale_type' THEN c.locale_type END AS live) v;
$$;

-- The one write path for bulk and automatic approval. Returns the state it
-- found, or NULL if the suggestion was already closed. "changed" stays pending.
CREATE FUNCTION private.apply_catalog_flag(p_flag uuid, p_reviewer uuid)
RETURNS text LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  f public.college_discrepancy_flags;
  c public.colleges;
  state text;
BEGIN
  SELECT * INTO f FROM public.college_discrepancy_flags WHERE id = p_flag AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO c FROM public.colleges WHERE id = f.college_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 'changed'; END IF;
  state := private.catalog_flag_state(f, c);
  IF state = 'changed' THEN RETURN state; END IF;
  IF state = 'ready' THEN
    UPDATE public.colleges SET
      name             = CASE WHEN f.field_name = 'name' THEN f.proposed_value ELSE name END,
      city             = CASE WHEN f.field_name = 'city' THEN f.proposed_value ELSE city END,
      state_region     = CASE WHEN f.field_name = 'state_region' THEN f.proposed_value ELSE state_region END,
      website_url      = CASE WHEN f.field_name = 'website_url' THEN f.proposed_value ELSE website_url END,
      institution_type = CASE WHEN f.field_name = 'institution_type' THEN f.proposed_value ELSE institution_type END,
      locale_type      = CASE WHEN f.field_name = 'locale_type' THEN f.proposed_value ELSE locale_type END,
      scorecard_id     = CASE WHEN f.kind = 'potential_duplicate' THEN f.proposed_scorecard_id ELSE scorecard_id END,
      updated_at       = now()
    WHERE id = c.id;
  END IF;
  -- applied_at stays NULL when the catalog already held the value.
  UPDATE public.college_discrepancy_flags SET
    status = 'approved', reviewed_by_user_id = p_reviewer, reviewed_at = now(),
    applied_at = CASE WHEN state = 'ready' THEN now() END, auto_approved = p_reviewer IS NULL
  WHERE id = f.id;
  RETURN state;
END $$;

CREATE FUNCTION private.can_operate_catalog(p_firm uuid, p_actor uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT private.is_discovery_manager(p_firm, p_actor) AND EXISTS (
    SELECT 1 FROM public.college_discovery_settings
    WHERE feed = 'general' AND operator_firm_id = p_firm);
$$;
REVOKE ALL ON FUNCTION private.catalog_flag_type(text, text, text, text),
  private.catalog_flag_state(public.college_discrepancy_flags, public.colleges),
  private.apply_catalog_flag(uuid, uuid), private.can_operate_catalog(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

-- One read for the review page and Settings. Everyone else learns only that
-- they cannot manage the catalog.
CREATE FUNCTION public.catalog_review_config(p_firm uuid, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.require_college_source_member(p_firm, p_actor, true);
  IF NOT private.can_operate_catalog(p_firm, p_actor) THEN
    RETURN jsonb_build_object('canManage', false);
  END IF;
  RETURN jsonb_build_object(
    'canManage', true,
    'asOf', now(),
    'autoApproveTypes', (SELECT to_jsonb(auto_approve_types) FROM public.college_catalog_settings),
    'pending', (SELECT coalesce(jsonb_agg(to_jsonb(g)), '[]'::jsonb) FROM (
      SELECT x.type, count(*) FILTER (WHERE x.state = 'ready') AS ready,
             count(*) FILTER (WHERE x.state = 'current') AS current,
             count(*) FILTER (WHERE x.state = 'changed') AS changed
      FROM (SELECT private.catalog_flag_type(f.kind, f.field_name, f.current_value, f.claude_classification) AS type,
                   private.catalog_flag_state(f, c) AS state
            FROM public.college_discrepancy_flags f JOIN public.colleges c ON c.id = f.college_id
            WHERE f.status = 'pending') x
      GROUP BY x.type) g));
END $$;

-- p_as_of is the time the caller's counts were read, so suggestions that
-- arrived after the confirmation are never swept in.
CREATE FUNCTION public.approve_catalog_types(p_firm uuid, p_actor uuid, p_types text[], p_as_of timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  flag uuid;
  state text;
  applied integer := 0;
  already integer := 0;
  skipped integer := 0;
BEGIN
  PERFORM private.require_college_source_member(p_firm, p_actor, true);
  IF NOT private.can_operate_catalog(p_firm, p_actor) THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  IF coalesce(cardinality(p_types), 0) = 0 OR p_as_of IS NULL THEN
    RAISE EXCEPTION 'Choose at least one type' USING ERRCODE = '22023';
  END IF;
  FOR flag IN
    SELECT f.id FROM public.college_discrepancy_flags f
    WHERE f.status = 'pending' AND f.created_at <= p_as_of
      AND private.catalog_flag_type(f.kind, f.field_name, f.current_value, f.claude_classification) = ANY (p_types)
    ORDER BY f.college_id, f.created_at, f.id
  LOOP
    state := private.apply_catalog_flag(flag, p_actor);
    IF state = 'ready' THEN applied := applied + 1;
    ELSIF state = 'current' THEN already := already + 1;
    ELSIF state = 'changed' THEN skipped := skipped + 1;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('applied', applied, 'current', already, 'changed', skipped);
END $$;

CREATE FUNCTION public.save_catalog_auto_approval(p_firm uuid, p_actor uuid, p_types text[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.require_college_source_member(p_firm, p_actor, true);
  IF NOT private.can_operate_catalog(p_firm, p_actor) THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  -- The table constraint rejects unknown types (23514) and NULL (23502).
  UPDATE public.college_catalog_settings SET auto_approve_types = p_types WHERE singleton;
END $$;

-- Called by the ingest job after it has recorded and classified a suggestion.
CREATE FUNCTION public.auto_approve_catalog_flag(p_flag uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.college_discrepancy_flags f, public.college_catalog_settings s
    WHERE f.id = p_flag AND f.status = 'pending'
      AND private.catalog_flag_type(f.kind, f.field_name, f.current_value, f.claude_classification)
          = ANY (s.auto_approve_types)) THEN
    RETURN false;
  END IF;
  RETURN coalesce(private.apply_catalog_flag(p_flag, NULL) <> 'changed', false);
END $$;

REVOKE ALL ON FUNCTION public.catalog_review_config(uuid, uuid),
  public.approve_catalog_types(uuid, uuid, text[], timestamptz),
  public.save_catalog_auto_approval(uuid, uuid, text[]),
  public.auto_approve_catalog_flag(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.catalog_review_config(uuid, uuid),
  public.approve_catalog_types(uuid, uuid, text[], timestamptz),
  public.save_catalog_auto_approval(uuid, uuid, text[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.auto_approve_catalog_flag(uuid) TO service_role;
