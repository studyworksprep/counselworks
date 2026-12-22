\set ON_ERROR_STOP on
-- Synthetic campuses and lists on top of the two-firm seed.
BEGIN;

CREATE FUNCTION pg_temp.denied(statement text, expected text DEFAULT '42501')
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE statement;
  RAISE EXCEPTION 'Unexpected success: %', statement;
EXCEPTION WHEN OTHERS THEN
  IF SQLSTATE <> expected THEN RAISE; END IF;
END $$;

CREATE FUNCTION pg_temp.edition(delta integer DEFAULT 0) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT to_char(t - interval '6 months', 'YYYY') || '–' || to_char(t + interval '6 months', 'YY')
  FROM (SELECT (now() AT TIME ZONE 'UTC') + make_interval(years => delta) AS t) dates
$$;

INSERT INTO public.users (id, auth_provider_user_id, email, first_name, last_name)
VALUES ('a0000000-0000-4000-8000-000000000083', 'test_clerk_alpha_coach', 'coach@alpha.test', 'Sam', 'Coach');
INSERT INTO public.firm_memberships (firm_id, user_id, role, status)
VALUES ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000083', 'essay_coach', 'active');
INSERT INTO public.colleges (name, slug, scorecard_id)
SELECT 'Test ' || n, 'discovery-test-' || n, n FROM generate_series(991201, 991204) n;
INSERT INTO public.student_colleges
  (firm_id, student_id, college_id, category, status, created_by_user_id, updated_by_user_id)
SELECT s.firm_id, s.id, c.id, 'target', CASE WHEN c.scorecard_id = 991204 THEN 'removed' ELSE 'researching' END,
       s.created_by_user_id, s.updated_by_user_id
FROM public.students s CROSS JOIN public.colleges c
WHERE (s.id = 'a0000000-0000-4000-8000-000000000041' AND c.scorecard_id IN (991201,991203,991204))
   OR (s.id = 'b0000000-0000-4000-8000-000000000041' AND c.scorecard_id IN (991202,991203));

SET LOCAL ROLE service_role;
DO $$ BEGIN
  IF (SELECT array_agg(scorecard_id) FROM public.college_discovery_priority()
      WHERE scorecard_id BETWEEN 991201 AND 991204) IS DISTINCT FROM ARRAY[991203,991201,991202]
    THEN RAISE EXCEPTION 'Incorrect cross-firm ordering or removed listing included'; END IF;
END $$;
RESET ROLE;
UPDATE public.firms SET status = 'inactive' WHERE id = 'b0000000-0000-4000-8000-000000000001';
SET LOCAL ROLE service_role;
DO $$ BEGIN
  IF (SELECT array_agg(scorecard_id) FROM public.college_discovery_priority()
      WHERE scorecard_id BETWEEN 991201 AND 991204) IS DISTINCT FROM ARRAY[991201,991203]
    THEN RAISE EXCEPTION 'Inactive firm changed priorities'; END IF;
END $$;
RESET ROLE;
UPDATE public.firms SET status = 'active' WHERE id = 'b0000000-0000-4000-8000-000000000001';

SET LOCAL ROLE service_role;
INSERT INTO public.college_discovery_runs (scorecard_id, slot) VALUES (991201, 1);
SELECT pg_temp.denied('INSERT INTO public.college_discovery_runs (scorecard_id, slot) VALUES (991201, 2)', '23505');
SELECT pg_temp.denied('INSERT INTO public.college_discovery_runs (scorecard_id, slot) VALUES (991202, 1)', '23505');
SELECT pg_temp.denied('UPDATE public.college_discovery_runs SET candidates = -1', '23514');
UPDATE public.college_discovery_runs
  SET status = 'complete', finished_at = now(), pages_checked = 2, candidates = 1, input_tokens = 123, output_tokens = 45
  WHERE scorecard_id = 991201 AND run_day = (now() AT TIME ZONE 'UTC')::date AND status = 'running';

INSERT INTO public.college_source_checks
  (source_id, scorecard_id, source_url, category, field_id, title, summary, evidence, issue,
   academic_year, checked_at, status, source_version, context_digest)
SELECT 'discover-991201-' || repeat(k,24), 991201, 'https://example.edu/majors', 'major', 'cs',
       'Sample', 'Computer science', 'Review-only quotation', 'Raw diagnostics', pg_temp.edition(),
       now() - age, state, repeat('b',64), repeat('c',64)
FROM (VALUES
  ('a', 'review', interval '6 days'),
  ('b', 'review', interval '31 days'),
  ('c', 'review', interval '-1 day'),
  ('d', 'changed', interval '1 day'),
  ('e', 'unavailable', interval '1 day'),
  ('f', 'review', interval '1 day')
) AS fixture(k, state, age);
INSERT INTO public.college_source_checks
  (source_id, scorecard_id, source_url, category, title, summary, evidence, checked_at, status, source_version)
VALUES ('test-manifest',991201,'https://example.edu/static','campus','Static','Sample','Quote',
        now() - interval '6 days','verified',repeat('a',64));

-- The reserved namespace, campus, digest and review-only path are enforced
-- even for the service writer.
SELECT pg_temp.denied($q$UPDATE public.college_source_checks SET checked_at = now(), status = 'verified'
  WHERE source_id = 'discover-991201-' || repeat('a',24)$q$, '23514');
SELECT pg_temp.denied($q$UPDATE public.college_source_checks SET checked_at = now(), context_digest = NULL
  WHERE source_id = 'discover-991201-' || repeat('a',24)$q$, '23514');
SELECT pg_temp.denied($q$UPDATE public.college_source_checks SET checked_at = now(), context_digest = repeat('A',64)
  WHERE source_id = 'discover-991201-' || repeat('a',24)$q$, '23514');
SELECT pg_temp.denied($q$UPDATE public.college_source_checks SET checked_at = now(), scorecard_id = 991202
  WHERE source_id = 'discover-991201-' || repeat('a',24)$q$, '23514');
SELECT pg_temp.denied($q$UPDATE public.college_source_checks SET checked_at = now(), source_id = 'discover-991201-bad'
  WHERE source_id = 'discover-991201-' || repeat('a',24)$q$, '23514');
SELECT pg_temp.denied($q$UPDATE public.college_source_checks SET checked_at = now(), context_digest = repeat('a',64)
  WHERE source_id = 'test-manifest'$q$, '23514');
SELECT pg_temp.denied($q$SELECT public.published_discovered_sources(
  'a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000011')$q$);

SET LOCAL ROLE anon;
SELECT pg_temp.denied('SELECT * FROM public.college_discovery_runs');
SELECT pg_temp.denied('SELECT public.college_discovery_priority()');
SELECT pg_temp.denied('SELECT public.published_discovered_sources(NULL,NULL)');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_counselor"}',true);
SELECT pg_temp.denied('SELECT public.college_discovery_priority()');
SELECT pg_temp.denied('INSERT INTO public.college_discovery_runs (scorecard_id) VALUES (991202)');
SELECT pg_temp.denied('UPDATE public.college_discovery_runs SET candidates = 0');
SELECT pg_temp.denied($q$SELECT public.published_discovered_sources(
  'b0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000011')$q$);
SELECT pg_temp.denied($q$SELECT public.published_discovered_sources(
  public.firm_id(),'a0000000-0000-4000-8000-000000000011')$q$);
DO $$
DECLARE
  firm uuid := public.firm_id();
  actor uuid := public.current_user_id();
  candidate public.college_source_checks;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.college_discovery_runs WHERE scorecard_id = 991201
       AND status = 'complete' AND pages_checked = 2 AND candidates = 1 AND input_tokens = 123 AND output_tokens = 45)
    THEN RAISE EXCEPTION 'Counselor cannot see run'; END IF;
  IF EXISTS (SELECT 1 FROM public.published_discovered_sources(firm,actor,ARRAY[991201]))
    THEN RAISE EXCEPTION 'Published without review'; END IF;
  FOR candidate IN SELECT * FROM public.college_source_checks WHERE scorecard_id = 991201 AND context_digest IS NOT NULL LOOP
    IF right(candidate.source_id,1) = 'a' THEN
      IF NOT public.review_college_source(firm,actor,candidate.source_id,candidate.revision,'approved')
        THEN RAISE EXCEPTION 'Fresh candidate could not be approved'; END IF;
    ELSIF right(candidate.source_id,1) = 'f' THEN
      IF NOT public.review_college_source(firm,actor,candidate.source_id,candidate.revision,'hidden')
        THEN RAISE EXCEPTION 'Fresh candidate could not be hidden'; END IF;
    ELSIF public.review_college_source(firm,actor,candidate.source_id,candidate.revision,'approved') THEN
      RAISE EXCEPTION 'Approved stale, future, changed or unavailable source';
    END IF;
  END LOOP;
END $$;

-- Previously approved rows must also pass today's age and edition gates.
-- Include a valid undated source to distinguish it from dated catalog pages.
SET LOCAL ROLE service_role;
INSERT INTO public.college_source_checks
  (source_id, scorecard_id, source_url, category, title, summary, evidence, academic_year,
   checked_at, status, source_version, context_digest)
SELECT 'discover-991203-' || repeat(k,24), 991203, 'https://example.edu/campus', 'campus',
       'Sample', 'Example fact', 'Evidence', edition, now(), 'review', repeat('a',64), repeat('b',64)
FROM (VALUES ('1',pg_temp.edition(-1)), ('2',pg_temp.edition(1)), ('3',NULL)) AS fixture(k, edition);
RESET ROLE;
INSERT INTO public.college_source_reviews (firm_id, source_id, revision, decision, reviewer_id, reviewed_at)
SELECT 'a0000000-0000-4000-8000-000000000001', source_id, revision, 'approved',
       'a0000000-0000-4000-8000-000000000012', checked_at
FROM public.college_source_checks
WHERE source_id = 'discover-991201-' || repeat('b',24) OR source_id LIKE 'discover-991203-%';
SET LOCAL ROLE service_role;
UPDATE public.college_source_checks SET checked_at = now() - interval '1 day'
  WHERE source_id = 'discover-991201-' || repeat('a',24);
UPDATE public.college_source_checks SET checked_at = now() - interval '2 days', context_digest = repeat('e',64)
  WHERE source_id = 'discover-991201-' || repeat('a',24);
DO $$ BEGIN
  IF (SELECT count(*) FROM public.published_discovered_sources(
      'a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015',ARRAY[991201])) <> 1
    THEN RAISE EXCEPTION 'Service publication differed from fresh approval'; END IF;
  IF (SELECT array_agg(source_id) FROM public.published_discovered_sources(
      'a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015',ARRAY[991203]))
      IS DISTINCT FROM ARRAY['discover-991203-' || repeat('3',24)]
    THEN RAISE EXCEPTION 'Out-of-year edition published or undated source lost'; END IF;
END $$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE actor text; fact jsonb;
BEGIN
  FOREACH actor IN ARRAY ARRAY['test_clerk_alpha_student','test_clerk_alpha_parent1','test_clerk_alpha_coach'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub',actor)::text, true);
    IF EXISTS (SELECT 1 FROM public.college_discovery_runs) OR EXISTS (SELECT 1 FROM public.college_source_checks)
       OR EXISTS (SELECT 1 FROM public.college_source_reviews)
      THEN RAISE EXCEPTION 'Raw discovery data leaked to %',actor; END IF;
    PERFORM pg_temp.denied('SELECT public.college_discovery_priority()');
    PERFORM pg_temp.denied($q$SELECT public.review_college_source(public.firm_id(),public.current_user_id(),
      'discover-991201-' || repeat('a',24), gen_random_uuid(), 'approved')$q$);
    SELECT to_jsonb(d) INTO STRICT fact
      FROM public.published_discovered_sources(public.firm_id(),public.current_user_id(),ARRAY[991201]) d;
    IF fact IS DISTINCT FROM jsonb_build_object(
        'source_id','discover-991201-' || repeat('a',24),'scorecard_id',991201,'category','major',
        'field_id','cs','title','Sample','summary','Computer science','source_url','https://example.edu/majors',
        'academic_year',pg_temp.edition(),'source_version',repeat('b',64),'checked_at',now() - interval '1 day')
      THEN RAISE EXCEPTION 'Unexpected portal projection for %',actor; END IF;
    IF EXISTS (SELECT 1 FROM public.published_discovered_sources(
      public.firm_id(),public.current_user_id(),ARRAY[991202]))
      THEN RAISE EXCEPTION 'Campus filter ignored'; END IF;
    IF (SELECT array_agg(source_id) FROM public.published_college_sources(
        public.firm_id(),public.current_user_id(),ARRAY[991201])) IS DISTINCT FROM ARRAY['test-manifest']
      THEN RAISE EXCEPTION 'Manifest result changed'; END IF;
  END LOOP;
  PERFORM set_config('request.jwt.claims','{"sub":"test_clerk_beta_owner"}',true);
  IF EXISTS (SELECT 1 FROM public.published_discovered_sources(public.firm_id(),public.current_user_id(),ARRAY[991201]))
     OR EXISTS (SELECT 1 FROM public.college_source_reviews WHERE source_id LIKE 'discover-991201-%')
    THEN RAISE EXCEPTION 'Approval leaked across firms'; END IF;
END $$;

-- Context alone invalidates an approval, even if the excerpt is unchanged.
SET LOCAL ROLE service_role;
UPDATE public.college_source_checks SET checked_at = now(), context_digest = repeat('d',64)
  WHERE source_id = 'discover-991201-' || repeat('a',24);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_owner"}',true);
DO $$
DECLARE prior public.college_source_reviews;
BEGIN
  SELECT * INTO STRICT prior FROM public.college_source_reviews
    WHERE source_id = 'discover-991201-' || repeat('a',24);
  IF EXISTS (SELECT 1 FROM public.published_discovered_sources(public.firm_id(),public.current_user_id(),ARRAY[991201]))
     OR public.review_college_source(public.firm_id(),public.current_user_id(),prior.source_id,
                                    prior.revision,'approved',prior.review_id)
    THEN RAISE EXCEPTION 'Stale context approval survived'; END IF;
END $$;
RESET ROLE;
UPDATE public.firm_memberships SET status = 'inactive'
  WHERE firm_id = 'a0000000-0000-4000-8000-000000000001' AND user_id = 'a0000000-0000-4000-8000-000000000011';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.college_discovery_runs)
    THEN RAISE EXCEPTION 'Inactive member could see runs'; END IF;
END $$;
SELECT pg_temp.denied($q$SELECT public.published_discovered_sources(
  'a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000011')$q$);

ROLLBACK;
