-- Reserve a namespace for candidates from official pages. A job may propose
-- evidence but can never put a discovery on the automatic publication path.
ALTER TABLE public.college_source_checks
  ADD COLUMN context_digest text,
  ADD CONSTRAINT college_source_discovery_origin CHECK (
    CASE WHEN source_id LIKE 'discover-%' THEN
      source_id ~ ('^discover-' || scorecard_id::text || '-[0-9a-f]{24}$')
      AND context_digest IS NOT NULL AND context_digest ~ '^[0-9a-f]{64}$'
      AND status IN ('review', 'changed', 'unavailable')
    ELSE context_digest IS NULL END
  );

-- As in 00082, ignore late observations and keep approvals on a timestamp
-- refresh. A change around the quoted text now also requires a new review.
CREATE OR REPLACE FUNCTION private.stamp_college_source_check() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.checked_at <= OLD.checked_at THEN RETURN NULL; END IF;
    IF (NEW.scorecard_id, NEW.source_url, NEW.category, NEW.title, NEW.summary,
        NEW.evidence, NEW.academic_year, NEW.field_id, NEW.status, NEW.issue,
        NEW.source_version, NEW.context_digest)
       IS NOT DISTINCT FROM
       (OLD.scorecard_id, OLD.source_url, OLD.category, OLD.title, OLD.summary,
        OLD.evidence, OLD.academic_year, OLD.field_id, OLD.status, OLD.issue,
        OLD.source_version, OLD.context_digest) THEN
      NEW.revision := OLD.revision;
      RETURN NEW;
    END IF;
  END IF;
  NEW.revision := gen_random_uuid();
  RETURN NEW;
END $$;

-- Keep the Phase 10 manifest RPC separate so dynamic facts never consume
-- its row limit. CREATE OR REPLACE preserves the grants from 00082.
CREATE OR REPLACE FUNCTION public.published_college_sources(
  p_firm uuid, p_actor uuid, p_unit_ids integer[] DEFAULT NULL
) RETURNS TABLE(source_id text, source_version text, checked_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.require_college_source_member(p_firm, p_actor, false);
  RETURN QUERY
    SELECT c.source_id, c.source_version, c.checked_at
    FROM public.college_source_checks c
    LEFT JOIN public.college_source_reviews r ON r.firm_id = p_firm AND r.source_id = c.source_id
    WHERE c.context_digest IS NULL
      AND (p_unit_ids IS NULL OR c.scorecard_id = ANY(p_unit_ids))
      AND c.checked_at BETWEEN now() - interval '30 days' AND now()
      AND r.decision IS DISTINCT FROM 'hidden'
      AND (c.status = 'verified' OR
          (c.status = 'review' AND r.decision = 'approved' AND r.revision = c.revision))
    ORDER BY c.source_id;
END $$;

-- A discovery has no checked-in manifest entry. Return the approved fields
-- directly, never the quote, diagnostics, reviewer identity or other metadata.
CREATE FUNCTION public.published_discovered_sources(
  p_firm uuid, p_actor uuid, p_unit_ids integer[] DEFAULT NULL
) RETURNS TABLE(
  source_id text, source_version text, scorecard_id integer, category text, field_id text, title text,
  summary text, source_url text, academic_year text, checked_at timestamptz
) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  -- Match the catalog's July 1 UTC rollover, including pages that remain online.
  start_year integer := extract(year FROM (now() AT TIME ZONE 'UTC') - interval '6 months')::integer;
  edition text := start_year::text || '–' || right((start_year + 1)::text, 2);
BEGIN
  PERFORM private.require_college_source_member(p_firm, p_actor, false);
  RETURN QUERY
    SELECT c.source_id, c.source_version, c.scorecard_id, c.category, c.field_id, c.title,
           c.summary, c.source_url, c.academic_year, c.checked_at
    FROM public.college_source_checks c
    JOIN public.college_source_reviews r
      ON r.firm_id = p_firm AND r.source_id = c.source_id AND r.revision = c.revision
    WHERE c.context_digest IS NOT NULL AND c.status = 'review' AND r.decision = 'approved'
      AND (c.academic_year IS NULL OR c.academic_year = edition)
      AND (p_unit_ids IS NULL OR c.scorecard_id = ANY(p_unit_ids))
      AND c.checked_at BETWEEN now() - interval '30 days' AND now()
    ORDER BY c.source_id;
END $$;
REVOKE ALL ON FUNCTION public.published_discovered_sources(uuid, uuid, integer[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.published_discovered_sources(uuid, uuid, integer[])
  TO authenticated, service_role;

-- The job claims a campus once per UTC day across all firms. Only public
-- campus identifiers, timings and aggregate job counters are recorded.
CREATE TABLE public.college_discovery_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scorecard_id integer NOT NULL CHECK (scorecard_id > 0),
  run_day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'complete', 'no_pages', 'no_facts', 'failed')),
  pages_checked integer NOT NULL DEFAULT 0 CHECK (pages_checked >= 0),
  candidates integer NOT NULL DEFAULT 0 CHECK (candidates >= 0),
  input_tokens integer NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens integer NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 10),
  UNIQUE (run_day, slot),
  UNIQUE (scorecard_id, run_day)
);
CREATE INDEX college_discovery_runs_started ON public.college_discovery_runs (started_at DESC);
ALTER TABLE public.college_discovery_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.college_discovery_runs FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.college_discovery_runs TO authenticated, service_role;
GRANT INSERT, UPDATE ON public.college_discovery_runs TO service_role;
CREATE POLICY college_discovery_runs_read ON public.college_discovery_runs FOR SELECT TO authenticated
  USING ((SELECT public.current_member_role()) IN ('firm_owner', 'firm_admin', 'counselor'));

-- Only the background job can request this cross-firm ordering. Student and
-- firm IDs and even the number of listings stay inside the database.
CREATE FUNCTION public.college_discovery_priority() RETURNS TABLE(scorecard_id integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT c.scorecard_id
  FROM public.student_colleges sc
  JOIN public.firms f ON f.id = sc.firm_id AND f.status = 'active'
  JOIN public.students s ON s.firm_id = sc.firm_id AND s.id = sc.student_id
  JOIN public.colleges c ON c.id = sc.college_id
  WHERE sc.status <> 'removed' AND s.status = 'active' AND s.archived_at IS NULL
    AND c.scorecard_id > 0
  GROUP BY c.scorecard_id
  ORDER BY count(DISTINCT sc.student_id) DESC, c.scorecard_id;
$$;
REVOKE ALL ON FUNCTION public.college_discovery_priority() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.college_discovery_priority() TO service_role;
