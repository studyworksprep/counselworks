-- One observation per official source across the whole catalog. Only the
-- background job writes these. A firm's review never changes another firm's
-- copy of the facts or discloses a counselor's identity to portal members.
CREATE TABLE public.college_source_checks (
  source_id text PRIMARY KEY CHECK (source_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  scorecard_id integer NOT NULL CHECK (scorecard_id > 0),
  source_url text NOT NULL CHECK (source_url ~ '^https://[^[:space:]]+$'),
  category text NOT NULL CHECK (category IN ('major', 'entry', 'scholarship', 'campus')),
  title text NOT NULL CHECK (btrim(title) <> ''),
  summary text NOT NULL CHECK (btrim(summary) <> ''),
  evidence text NOT NULL,
  academic_year text,
  field_id text,
  checked_at timestamptz NOT NULL CHECK (isfinite(checked_at)),
  status text NOT NULL CHECK (status IN ('verified', 'review', 'changed', 'unavailable')),
  issue text NOT NULL DEFAULT '',
  source_version text NOT NULL CHECK (source_version ~ '^[0-9a-f]{64}$'),
  revision uuid NOT NULL,
  CHECK (status NOT IN ('verified', 'review') OR btrim(evidence) <> '')
);
CREATE INDEX college_source_checks_campus ON public.college_source_checks (scorecard_id);

-- A check can finish after a newer run. Never roll back the evidence or
-- invalidate an approval merely because identical evidence was checked again.
CREATE FUNCTION private.stamp_college_source_check() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.checked_at <= OLD.checked_at THEN RETURN NULL; END IF;
    IF (NEW.scorecard_id, NEW.source_url, NEW.category, NEW.title, NEW.summary,
        NEW.evidence, NEW.academic_year, NEW.field_id, NEW.status, NEW.issue, NEW.source_version)
       IS NOT DISTINCT FROM
       (OLD.scorecard_id, OLD.source_url, OLD.category, OLD.title, OLD.summary,
        OLD.evidence, OLD.academic_year, OLD.field_id, OLD.status, OLD.issue, OLD.source_version) THEN
      NEW.revision := OLD.revision;
      RETURN NEW;
    END IF;
  END IF;
  NEW.revision := gen_random_uuid();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.stamp_college_source_check() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER stamp_college_source_check BEFORE INSERT OR UPDATE ON public.college_source_checks
  FOR EACH ROW EXECUTE FUNCTION private.stamp_college_source_check();

CREATE TABLE public.college_source_reviews (
  firm_id uuid NOT NULL REFERENCES public.firms(id) ON DELETE CASCADE,
  source_id text NOT NULL REFERENCES public.college_source_checks(source_id),
  -- Preserve the reviewed revision when the current evidence changes.
  revision uuid NOT NULL,
  review_id uuid NOT NULL DEFAULT gen_random_uuid(),
  decision text NOT NULL CHECK (decision IN ('approved', 'hidden')),
  reviewer_id uuid NOT NULL REFERENCES public.users(id),
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (firm_id, source_id)
);
CREATE INDEX college_source_reviews_source ON public.college_source_reviews (source_id);
CREATE INDEX college_source_reviews_reviewer ON public.college_source_reviews (reviewer_id);

ALTER TABLE public.college_source_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.college_source_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.college_source_checks, public.college_source_reviews
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.college_source_checks, public.college_source_reviews TO authenticated, service_role;
GRANT INSERT, UPDATE ON public.college_source_checks TO service_role;
CREATE POLICY college_source_checks_read ON public.college_source_checks FOR SELECT TO authenticated
  USING ((SELECT public.current_member_role()) IN ('firm_owner', 'firm_admin', 'counselor'));
CREATE POLICY college_source_reviews_read ON public.college_source_reviews FOR SELECT TO authenticated
  USING (firm_id = (SELECT public.firm_id())
    AND (SELECT public.current_member_role()) IN ('firm_owner', 'firm_admin', 'counselor'));

-- Both entry points below cross the raw-table boundary. Follow 00080 for
-- Clerk identity binding and repeat active membership checks even for the
-- service client, which supplies the actor on behalf of the signed-in user.
CREATE FUNCTION private.require_college_source_member(p_firm uuid, p_actor uuid, p_review boolean)
RETURNS void LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  IF (coalesce(current_setting('role', true), '') <> 'service_role'
        AND (public.current_user_id() IS DISTINCT FROM p_actor
             OR public.firm_id() IS DISTINCT FROM p_firm))
     OR NOT EXISTS (
       SELECT 1 FROM public.firm_memberships m
       WHERE m.firm_id = p_firm AND m.user_id = p_actor AND m.status = 'active'
         AND (NOT p_review OR m.role IN ('firm_owner', 'firm_admin', 'counselor'))
     ) THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
END $$;
REVOKE ALL ON FUNCTION private.require_college_source_member(uuid, uuid, boolean)
  FROM PUBLIC, anon, authenticated, service_role;

-- Only this operation can write a decision. The caller must have seen both
-- the exact source revision and the previous decision (NULL for first review).
CREATE FUNCTION public.review_college_source(
  p_firm uuid, p_actor uuid, p_source text, p_revision uuid, p_decision text, p_previous uuid DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.require_college_source_member(p_firm, p_actor, true);
  PERFORM 1 FROM public.college_source_checks c
    WHERE c.source_id = p_source AND c.revision = p_revision
      AND (p_decision = 'hidden' OR (p_decision = 'approved'
        AND c.status IN ('verified', 'review')
        AND c.checked_at BETWEEN now() - interval '30 days' AND now()))
    FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;

  IF p_previous IS NULL THEN
    INSERT INTO public.college_source_reviews (firm_id, source_id, revision, decision, reviewer_id)
      VALUES (p_firm, p_source, p_revision, p_decision, p_actor)
      ON CONFLICT (firm_id, source_id) DO NOTHING;
  ELSE
    UPDATE public.college_source_reviews
      SET revision = p_revision, decision = p_decision, reviewer_id = p_actor,
          review_id = gen_random_uuid(), reviewed_at = now()
      WHERE firm_id = p_firm AND source_id = p_source AND review_id = p_previous;
  END IF;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.review_college_source(uuid, uuid, text, uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_college_source(uuid, uuid, text, uuid, text, uuid)
  TO authenticated, service_role;

-- Portals use the manifest to render exactly this version of each fact.
-- A hold remains in force across revisions, while approval is revision-bound.
CREATE FUNCTION public.published_college_sources(
  p_firm uuid, p_actor uuid, p_unit_ids integer[] DEFAULT NULL
) RETURNS TABLE(source_id text, source_version text, checked_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.require_college_source_member(p_firm, p_actor, false);
  RETURN QUERY
    SELECT c.source_id, c.source_version, c.checked_at
    FROM public.college_source_checks c
    LEFT JOIN public.college_source_reviews r ON r.firm_id = p_firm AND r.source_id = c.source_id
    WHERE (p_unit_ids IS NULL OR c.scorecard_id = ANY(p_unit_ids))
      AND c.checked_at BETWEEN now() - interval '30 days' AND now()
      AND r.decision IS DISTINCT FROM 'hidden'
      AND (c.status = 'verified' OR
          (c.status = 'review' AND r.decision = 'approved' AND r.revision = c.revision))
    ORDER BY c.source_id;
END $$;
REVOKE ALL ON FUNCTION public.published_college_sources(uuid, uuid, integer[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.published_college_sources(uuid, uuid, integer[]) TO authenticated, service_role;
