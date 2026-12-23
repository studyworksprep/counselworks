\set ON_ERROR_STOP on
-- Run against the two-firm fixtures. No provider data or network calls.
BEGIN;

CREATE FUNCTION pg_temp.denied(statement text, expected text DEFAULT '42501')
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE statement;
  RAISE EXCEPTION 'Unexpected success: %', statement;
EXCEPTION WHEN OTHERS THEN
  IF SQLSTATE <> expected THEN RAISE; END IF;
END $$;

SET LOCAL ROLE service_role;
-- Each job can reserve its own first slot. Neither can double book its day.
INSERT INTO public.college_discovery_runs (scorecard_id, slot) VALUES (991210, 1);
INSERT INTO public.college_ranking_runs (scorecard_id, slot) VALUES (991210, 1);
SELECT pg_temp.denied('INSERT INTO public.college_ranking_runs (scorecard_id, slot) VALUES (991210, 2)', '23505');
SELECT pg_temp.denied('INSERT INTO public.college_ranking_runs (scorecard_id, slot) VALUES (991211, 1)', '23505');
SELECT pg_temp.denied('INSERT INTO public.college_ranking_runs (scorecard_id, slot) VALUES (991211, 11)', '23514');
SELECT pg_temp.denied('UPDATE public.college_ranking_runs SET candidates = -1', '23514');
UPDATE public.college_ranking_runs
  SET status = 'complete', finished_at = now(), pages_checked = 1, candidates = 6
  WHERE scorecard_id = 991210;

-- One announcement can contain several rankings. Each needs a separate
-- approval and an explicit edition, regardless of academic-year rollover.
INSERT INTO public.college_source_checks
  (source_id, scorecard_id, source_url, category, title, summary, evidence, issue,
   checked_at, status, source_version, context_digest, ranking)
SELECT 'ranking-991210-' || repeat(k,24), 991210, 'https://news.example.edu/rankings', 'ranking',
       'Private title #19', 'Private summary #19', 'Raw quote', 'Private diagnostics',
       now() - age, state, repeat('b',64), repeat('c',64),
       jsonb_build_object('provider', publisher, 'edition', 2027, 'category', topic, 'group', 'All institutions',
                          'program', 'Program #19', 'value', result, 'tied', NULL)
FROM (VALUES
  ('a', 'usnews',    'Undergraduate Business', '#19',       'review',      interval '7 days'),
  ('b', 'niche',     'Student Life #44',       '#44',       'review',      interval '6 days'),
  ('c', 'forbes',    'Best Colleges',          '#41',       'review',      interval '31 days'),
  ('d', 'princeton', 'Financial Aid',          'Listed',    'review',      interval '-1 day'),
  ('e', 'money',     'Best Value',             '4.5 stars', 'changed',     interval '1 day'),
  ('f', 'time',      'Student Outcomes',       '#15',       'unavailable', interval '1 day')
) AS fixture(k, publisher, topic, result, state, age);

DO $$
DECLARE change text;
BEGIN
  FOREACH change IN ARRAY ARRAY[
    'category = ''campus''', 'source_id = ''discover-991210-'' || repeat(''a'',24)',
    'scorecard_id = 991211', 'field_id = ''cs''', 'academic_year = ''2026–27''',
    'status = ''verified''', 'context_digest = NULL', 'ranking = NULL',
    'source_url = ''https://example.edu.evil.com/''',
    'source_url = ''https://fake@example.edu/news''',
    'source_url = ''https://news.example.edu/ranking?tracking=123''',
    'ranking = ''[]''::jsonb', 'ranking = ranking - ''group''',
    'ranking = ranking || ''{"provider":"unverified"}''::jsonb',
    'ranking = ranking || ''{"provider":null}''::jsonb',
    'ranking = ranking || ''{"extra":"secret"}''::jsonb',
    'ranking = ranking || ''{"edition":"2027"}''::jsonb',
    'ranking = ranking || ''{"tied":"yes"}''::jsonb',
    'ranking = ranking || ''{"value":" "}''::jsonb',
    'ranking = ranking || ''{"program":{}}''::jsonb'
  ] LOOP
    PERFORM pg_temp.denied(
      'UPDATE public.college_source_checks SET checked_at = now(), ' || change ||
      ' WHERE source_id = ''ranking-991210-'' || repeat(''a'',24)', '23514');
  END LOOP;
END $$;
SELECT pg_temp.denied($q$SELECT public.published_college_ranking_links(
  'a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000011')$q$);

SET LOCAL ROLE anon;
SELECT pg_temp.denied('SELECT * FROM public.college_ranking_runs');
SELECT pg_temp.denied('SELECT public.published_college_ranking_links(NULL,NULL)');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_counselor"}',true);
SELECT pg_temp.denied('INSERT INTO public.college_ranking_runs (scorecard_id,slot) VALUES (991211,2)');
SELECT pg_temp.denied('UPDATE public.college_ranking_runs SET candidates = 0');
SELECT pg_temp.denied('UPDATE public.college_source_checks SET ranking = NULL');
SELECT pg_temp.denied($q$SELECT public.published_college_ranking_links(
  'b0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000011')$q$);
SELECT pg_temp.denied($q$SELECT public.published_college_ranking_links(
  public.firm_id(),'a0000000-0000-4000-8000-000000000011')$q$);
DO $$
DECLARE
  firm uuid := public.firm_id();
  actor uuid := public.current_user_id();
  candidate public.college_source_checks;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.college_ranking_runs WHERE scorecard_id = 991210
      AND status = 'complete' AND pages_checked = 1 AND candidates = 6)
    THEN RAISE EXCEPTION 'Counselor cannot inspect ranking runs'; END IF;
  IF EXISTS (SELECT 1 FROM public.published_college_ranking_links(firm,actor,ARRAY[991210]))
    THEN RAISE EXCEPTION 'Published without review'; END IF;
  FOR candidate IN SELECT * FROM public.college_source_checks WHERE scorecard_id = 991210 LOOP
    IF public.review_college_source(firm,actor,candidate.source_id,candidate.revision,'approved')
       IS DISTINCT FROM (right(candidate.source_id,1) IN ('a','b'))
      THEN RAISE EXCEPTION 'Incorrect review decision for %', candidate.source_id; END IF;
  END LOOP;
END $$;

-- Previously valid but now stale approvals cannot leak into any portal feed.
RESET ROLE;
INSERT INTO public.college_source_reviews (firm_id, source_id, revision, decision, reviewer_id, reviewed_at)
SELECT 'a0000000-0000-4000-8000-000000000001', source_id, revision, 'approved',
       'a0000000-0000-4000-8000-000000000012', checked_at
FROM public.college_source_checks WHERE source_id = 'ranking-991210-' || repeat('c',24);

SET LOCAL ROLE service_role;
UPDATE public.college_source_checks SET checked_at = now() - interval '2 days'
  WHERE source_id = 'ranking-991210-' || repeat('a',24);
UPDATE public.college_source_checks SET checked_at = now() - interval '3 days', ranking = ranking || '{"value":"#12"}'
  WHERE source_id = 'ranking-991210-' || repeat('a',24);
DO $$ BEGIN
  IF (SELECT count(*) FROM public.published_college_ranking_links(
      'a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015',ARRAY[991210])) <> 2
    THEN RAISE EXCEPTION 'Timestamp refresh or late retry changed approval'; END IF;
END $$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE actor text; link jsonb;
BEGIN
  FOREACH actor IN ARRAY ARRAY['test_clerk_alpha_student','test_clerk_alpha_parent1'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub',actor)::text, true);
    IF EXISTS (SELECT 1 FROM public.college_ranking_runs) OR EXISTS (SELECT 1 FROM public.college_source_checks)
       OR EXISTS (SELECT 1 FROM public.college_source_reviews)
      THEN RAISE EXCEPTION 'Private ranking data visible to %',actor; END IF;
    PERFORM pg_temp.denied($q$SELECT public.review_college_source(public.firm_id(),public.current_user_id(),
      'ranking-991210-' || repeat('a',24), gen_random_uuid(), 'approved')$q$);
    IF EXISTS (SELECT 1 FROM public.published_college_sources(public.firm_id(),public.current_user_id(),ARRAY[991210]))
       OR EXISTS (SELECT 1 FROM public.published_discovered_sources(public.firm_id(),public.current_user_id(),ARRAY[991210]))
      THEN RAISE EXCEPTION 'Ranking leaked through a nonranking feed'; END IF;
    IF EXISTS (SELECT 1 FROM public.published_college_ranking_links(public.firm_id(),public.current_user_id(),ARRAY[991211]))
      THEN RAISE EXCEPTION 'Campus filter ignored'; END IF;
    IF (SELECT count(*) FROM public.published_college_ranking_links(
          public.firm_id(), public.current_user_id(), ARRAY[991210])) <> 2
      THEN RAISE EXCEPTION 'Incorrect number of links or stale approval visible'; END IF;
    SELECT to_jsonb(d) INTO STRICT link
      FROM public.published_college_ranking_links(public.firm_id(),public.current_user_id(),ARRAY[991210]) d
      WHERE d.provider = 'usnews';
    IF link IS DISTINCT FROM jsonb_build_object(
        'source_id','ranking-991210-' || repeat('a',24),'scorecard_id',991210,
        'source_url','https://news.example.edu/rankings', 'checked_at',now() - interval '2 days',
        'provider','usnews', 'edition',2027, 'topic','Undergraduate Business')
      THEN RAISE EXCEPTION 'Unexpected portal columns for %',actor; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.published_college_ranking_links(
          public.firm_id(),public.current_user_id(),ARRAY[991210]) d
          WHERE d.provider = 'niche' AND d.topic IS NULL)
      THEN RAISE EXCEPTION 'Unapproved topic wording was exposed'; END IF;
  END LOOP;
  PERFORM set_config('request.jwt.claims','{"sub":"test_clerk_beta_owner"}',true);
  IF EXISTS (SELECT 1 FROM public.published_college_ranking_links(public.firm_id(),public.current_user_id(),ARRAY[991210]))
     OR EXISTS (SELECT 1 FROM public.college_source_reviews WHERE source_id LIKE 'ranking-991210-%')
    THEN RAISE EXCEPTION 'Ranking approval leaked across firms'; END IF;
END $$;

-- A correction invalidates one claim. The other can be hidden independently.
SET LOCAL ROLE service_role;
UPDATE public.college_source_checks SET checked_at = now(), ranking = ranking || '{"tied":true}'
  WHERE source_id = 'ranking-991210-' || repeat('a',24);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_owner"}',true);
DO $$
DECLARE
  firm uuid := public.firm_id();
  actor uuid := public.current_user_id();
  prior public.college_source_reviews;
BEGIN
  SELECT * INTO STRICT prior FROM public.college_source_reviews
    WHERE source_id = 'ranking-991210-' || repeat('a',24);
  IF (SELECT array_agg(provider) FROM public.published_college_ranking_links(firm,actor,ARRAY[991210]))
        IS DISTINCT FROM ARRAY['niche']
     OR public.review_college_source(firm,actor,prior.source_id,prior.revision,'approved',prior.review_id)
    THEN RAISE EXCEPTION 'Corrected rank retained stale approval'; END IF;
  SELECT * INTO STRICT prior FROM public.college_source_reviews
    WHERE source_id = 'ranking-991210-' || repeat('b',24);
  IF NOT public.review_college_source(firm,actor,prior.source_id,prior.revision,'hidden',prior.review_id)
    THEN RAISE EXCEPTION 'Could not withdraw a ranking link'; END IF;
  IF EXISTS (SELECT 1 FROM public.published_college_ranking_links(firm,actor,ARRAY[991210]))
    THEN RAISE EXCEPTION 'Withdrawn link still visible'; END IF;
END $$;

RESET ROLE;
UPDATE public.firm_memberships SET status = 'inactive'
  WHERE firm_id = 'a0000000-0000-4000-8000-000000000001' AND user_id = 'a0000000-0000-4000-8000-000000000011';
SET LOCAL ROLE authenticated;
SELECT pg_temp.denied($q$SELECT public.published_college_ranking_links(
  'a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000011')$q$);

ROLLBACK;
