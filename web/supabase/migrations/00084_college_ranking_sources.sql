-- Rankings are university reports, with one observation per claim. They use the
-- existing review and revocation path. Only a link can reach a portal. Keep
-- the reported value, supporting text and comparison details in the staff queue.
ALTER TABLE public.college_source_checks
  ADD COLUMN ranking jsonb,
  DROP CONSTRAINT college_source_checks_category_check,
  ADD CONSTRAINT college_source_checks_category_check
    CHECK (category IN ('major', 'entry', 'scholarship', 'campus', 'ranking')),
  DROP CONSTRAINT college_source_discovery_origin,
  ADD CONSTRAINT college_source_discovery_origin CHECK (
    CASE WHEN source_id LIKE 'discover-%' OR source_id LIKE 'ranking-%' THEN
      source_id ~ ('^(discover|ranking)-' || scorecard_id::text || '-[0-9a-f]{24}$')
      AND context_digest IS NOT NULL AND context_digest ~ '^[0-9a-f]{64}$'
      AND status IN ('review', 'changed', 'unavailable')
    ELSE context_digest IS NULL END
  ),
  ADD CONSTRAINT college_ranking_origin CHECK (
    (source_id LIKE 'ranking-%') = (category = 'ranking')
    AND (ranking IS NOT NULL) = (category = 'ranking')
    AND (category <> 'ranking' OR (
      academic_year IS NULL AND field_id IS NULL
      -- The application additionally checks the pinned campus, allowed host
      -- and canonical path on both write and read.
      AND length(source_url) <= 1024
      AND source_url ~ '^https://([a-z0-9]([a-z0-9-]*[a-z0-9])?[.])+edu/[a-zA-Z0-9_./%-]*$'
      AND source_url !~* '%(2f|5c|3f|23|25|0[0-9a-f]|1[0-9a-f]|7f)'
    ))
  ),
  ADD CONSTRAINT college_ranking_shape CHECK (
    CASE WHEN ranking IS NULL THEN true
         WHEN jsonb_typeof(ranking) <> 'object' THEN false
         ELSE (
           ranking ?& ARRAY['provider','edition','category','group','program','value','tied']
           AND ranking - ARRAY['provider','edition','category','group','program','value','tied'] = '{}'::jsonb
           AND ranking->>'provider' IN ('usnews','niche','forbes','princeton','money','time')
           AND jsonb_typeof(ranking->'edition') = 'number' AND ranking->>'edition' ~ '^20[0-9]{2}$'
           AND jsonb_typeof(ranking->'category') = 'string' AND ranking->>'category' ~ '[^[:space:]]'
           AND length(ranking->>'category') <= 160
           AND jsonb_typeof(ranking->'group') = 'string' AND ranking->>'group' ~ '[^[:space:]]'
           AND length(ranking->>'group') <= 160
           AND (ranking->'program' = 'null'::jsonb OR (
             jsonb_typeof(ranking->'program') = 'string' AND ranking->>'program' ~ '[^[:space:]]'
             AND length(ranking->>'program') <= 160))
           AND jsonb_typeof(ranking->'value') = 'string' AND ranking->>'value' ~ '[^[:space:]]'
           AND length(ranking->>'value') <= 80
           AND jsonb_typeof(ranking->'tied') IN ('boolean','null')
         ) IS TRUE END
  );

-- Claim-specific changes such as a corrected tie flag require a fresh review,
-- even if the checked timestamp and JSON are the only fields the job updates.
CREATE OR REPLACE FUNCTION private.stamp_college_source_check() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.checked_at <= OLD.checked_at THEN RETURN NULL; END IF;
    IF (NEW.scorecard_id, NEW.source_url, NEW.category, NEW.title, NEW.summary,
        NEW.evidence, NEW.academic_year, NEW.field_id, NEW.status, NEW.issue,
        NEW.source_version, NEW.context_digest, NEW.ranking)
       IS NOT DISTINCT FROM
       (OLD.scorecard_id, OLD.source_url, OLD.category, OLD.title, OLD.summary,
        OLD.evidence, OLD.academic_year, OLD.field_id, OLD.status, OLD.issue,
        OLD.source_version, OLD.context_digest, OLD.ranking) THEN
      NEW.revision := OLD.revision;
      RETURN NEW;
    END IF;
  END IF;
  NEW.revision := gen_random_uuid();
  RETURN NEW;
END $$;

-- The manifest RPC already requires a null digest. Narrow the existing
-- dynamic feed to the discovery namespace so it can never expose rank text.
CREATE OR REPLACE FUNCTION public.published_discovered_sources(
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
    WHERE c.source_id LIKE 'discover-%' AND c.context_digest IS NOT NULL AND c.status = 'review' AND r.decision = 'approved'
      AND (c.academic_year IS NULL OR c.academic_year = edition)
      AND (p_unit_ids IS NULL OR c.scorecard_id = ANY(p_unit_ids))
      AND c.checked_at BETWEEN now() - interval '30 days' AND now()
    ORDER BY c.source_id;
END $$;

-- As in 00083, the function crosses the raw-table RLS boundary for one
-- approved projection. Bind to the active member before reading any rows.
-- Editions describe publisher releases, independent of academic year rollover.
CREATE FUNCTION public.published_college_ranking_links(
  p_firm uuid, p_actor uuid, p_unit_ids integer[] DEFAULT NULL
) RETURNS TABLE(
  source_id text, scorecard_id integer, source_url text, checked_at timestamptz,
  provider text, edition integer, topic text
) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.require_college_source_member(p_firm, p_actor, false);
  RETURN QUERY
    SELECT c.source_id, c.scorecard_id, c.source_url, c.checked_at,
           c.ranking->>'provider', (c.ranking->>'edition')::integer,
           -- Only these topic labels may cross the review boundary. Custom
           -- category names, including numeric claims, remain private.
           CASE WHEN c.ranking->>'category' IN (
             'National Universities', 'National Liberal Arts Colleges', 'Public Universities',
             'Undergraduate Teaching', 'Best Value', 'Undergraduate Business',
             'Undergraduate Nursing', 'Undergraduate Engineering', 'Computer Science',
             'First-Year Experiences', 'Student Life', 'Financial Aid', 'Career Services',
             'Student Outcomes', 'Best Colleges'
           ) THEN c.ranking->>'category' ELSE NULL END
    FROM public.college_source_checks c
    JOIN public.college_source_reviews r
      ON r.source_id = c.source_id AND r.firm_id = p_firm AND r.revision = c.revision
    WHERE c.category = 'ranking' AND c.status = 'review' AND r.decision = 'approved'
      AND c.checked_at BETWEEN now() - interval '30 days' AND now()
      AND (p_unit_ids IS NULL OR c.scorecard_id = ANY(p_unit_ids))
    ORDER BY c.source_id;
END $$;
REVOKE ALL ON FUNCTION public.published_college_ranking_links(uuid, uuid, integer[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.published_college_ranking_links(uuid, uuid, integer[])
  TO authenticated, service_role;

-- Independent daily slots, per-campus uniqueness, counters and status checks
-- match discovery. No student or firm data is written to this global ledger.
CREATE TABLE public.college_ranking_runs (
  LIKE public.college_discovery_runs INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES
);
ALTER TABLE public.college_ranking_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.college_ranking_runs FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.college_ranking_runs TO authenticated, service_role;
GRANT INSERT, UPDATE ON public.college_ranking_runs TO service_role;
CREATE POLICY college_ranking_runs_read ON public.college_ranking_runs FOR SELECT TO authenticated
  USING ((SELECT public.current_member_role()) IN ('firm_owner', 'firm_admin', 'counselor'));
