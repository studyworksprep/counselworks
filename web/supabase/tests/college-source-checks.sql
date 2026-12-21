\set ON_ERROR_STOP on
-- Run after the two-firm fixtures. All observations here are synthetic.
BEGIN;

CREATE FUNCTION pg_temp.denied(statement text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE statement;
  RAISE EXCEPTION 'Unexpected access to %', statement;
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

SET LOCAL ROLE service_role;
INSERT INTO public.college_source_checks
  (source_id, scorecard_id, source_url, category, title, summary, evidence,
   checked_at, status, source_version)
SELECT 'test-' || kind, campus, 'https://example.edu/' || kind, 'major', 'Sample',
       'Example program', 'Sample evidence', now() - age, state, repeat('a', 64)
FROM (VALUES
  ('confirmed', 991101, 'verified', interval '6 days'),
  ('pending',   991101, 'review', interval '6 days'),
  ('expired',   991101, 'verified', interval '31 days'),
  ('changed',   991101, 'changed', interval '6 days'),
  ('offline',   991101, 'unavailable', interval '6 days'),
  ('elsewhere', 991102, 'verified', interval '6 days')
) AS fixture(kind, campus, state, age);

-- Service fallback must still check the actor's actual role and membership.
SELECT pg_temp.denied($q$SELECT public.review_college_source(
  'a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015',
  'test-pending', gen_random_uuid(), 'approved')$q$);
SELECT pg_temp.denied($q$SELECT public.published_college_sources(
  'a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000011')$q$);
DO $$ BEGIN
  IF (SELECT count(*) FROM public.published_college_sources(
      'a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000015',
      ARRAY[991101,991102])) <> 2 THEN RAISE EXCEPTION 'Unexpected publication set'; END IF;
END $$;

SET LOCAL ROLE anon;
SELECT pg_temp.denied('SELECT * FROM public.college_source_checks');
SELECT pg_temp.denied('SELECT * FROM public.college_source_reviews');
SELECT pg_temp.denied('SELECT public.published_college_sources(NULL, NULL)');
SELECT pg_temp.denied('SELECT public.review_college_source(NULL, NULL, NULL, NULL, NULL)');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"test_clerk_alpha_counselor"}', true);
SELECT pg_temp.denied($q$UPDATE public.college_source_checks SET status = 'verified'$q$);
SELECT pg_temp.denied($q$UPDATE public.college_source_reviews SET decision = 'approved'$q$);
SELECT pg_temp.denied($q$SELECT public.review_college_source(
  public.firm_id(), 'a0000000-0000-4000-8000-000000000011',
  'test-pending', gen_random_uuid(), 'approved')$q$);
SELECT pg_temp.denied($q$SELECT public.published_college_sources(
  'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000011')$q$);

DO $$
DECLARE
  firm uuid := public.firm_id();
  counselor uuid := public.current_user_id();
  pending uuid;
  confirmed uuid;
  previous uuid;
BEGIN
  SELECT revision INTO STRICT pending FROM public.college_source_checks WHERE source_id = 'test-pending';
  SELECT revision INTO STRICT confirmed FROM public.college_source_checks WHERE source_id = 'test-confirmed';
  IF EXISTS (SELECT 1 FROM public.college_source_checks c
    WHERE c.source_id IN ('test-expired','test-changed','test-offline')
      AND public.review_college_source(firm,counselor,c.source_id,c.revision,'approved'))
    THEN RAISE EXCEPTION 'Approved stale or unsupported evidence'; END IF;
  IF public.review_college_source(firm,counselor,'test-pending',confirmed,'approved')
     OR public.review_college_source(firm,counselor,'test-pending',pending,'invalid')
     OR public.review_college_source(firm,counselor,'test-pending',pending,'approved',gen_random_uuid())
    THEN RAISE EXCEPTION 'Accepted an invalid or stale decision'; END IF;
  IF NOT public.review_college_source(firm,counselor,'test-pending',pending,'approved')
    THEN RAISE EXCEPTION 'Counselor could not approve fresh evidence'; END IF;
  IF public.review_college_source(firm,counselor,'test-pending',pending,'hidden')
    THEN RAISE EXCEPTION 'A second first review overwrote the first'; END IF;
  SELECT review_id INTO STRICT previous FROM public.college_source_reviews
    WHERE source_id = 'test-pending' AND firm_id = firm AND reviewer_id = counselor;
  IF NOT public.review_college_source(firm,counselor,'test-pending',pending,'hidden',previous)
    THEN RAISE EXCEPTION 'Counselor could not change decision'; END IF;
  IF public.review_college_source(firm,counselor,'test-pending',pending,'approved',previous)
    THEN RAISE EXCEPTION 'Accepted a stale review id'; END IF;
  SELECT review_id INTO STRICT previous FROM public.college_source_reviews
    WHERE source_id = 'test-pending' AND firm_id = firm AND review_id <> previous;
  IF NOT public.review_college_source(firm,counselor,'test-pending',pending,'approved',previous)
     OR NOT public.review_college_source(firm,counselor,'test-confirmed',confirmed,'hidden')
    THEN RAISE EXCEPTION 'Could not reverse a hold or hide automatic publication'; END IF;
END $$;

-- Timestamp refresh preserves approval. A delayed result cannot overwrite
-- newer evidence. A material change cannot lift a firm's explicit hold.
SET LOCAL ROLE service_role;
UPDATE public.college_source_checks SET checked_at = now() - interval '1 day'
  WHERE source_id = 'test-pending';
INSERT INTO public.college_source_checks
  (source_id, scorecard_id, source_url, category, title, summary, evidence,
   checked_at, status, source_version)
VALUES ('test-pending',991101,'https://example.edu/pending','major','Old','Old','',
        now() - interval '2 days','unavailable',repeat('b',64))
ON CONFLICT (source_id) DO UPDATE SET status = excluded.status, checked_at = excluded.checked_at;
UPDATE public.college_source_checks SET checked_at = now(), summary = 'Revised program'
  WHERE source_id = 'test-confirmed';

SET LOCAL ROLE authenticated;
DO $$
DECLARE actor text;
BEGIN
  FOREACH actor IN ARRAY ARRAY['test_clerk_alpha_student','test_clerk_alpha_parent1'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub',actor)::text, true);
    IF EXISTS (SELECT 1 FROM public.college_source_checks) OR EXISTS (SELECT 1 FROM public.college_source_reviews)
      THEN RAISE EXCEPTION 'Raw source or decision leaked to %',actor; END IF;
    PERFORM pg_temp.denied($q$SELECT public.review_college_source(
      public.firm_id(), public.current_user_id(), 'test-pending', gen_random_uuid(), 'hidden')$q$);
    IF (SELECT array_agg(source_id) FROM public.published_college_sources(
         public.firm_id(),public.current_user_id(),ARRAY[991101]))
       IS DISTINCT FROM ARRAY['test-pending'] THEN RAISE EXCEPTION 'Unexpected portal facts for %',actor; END IF;
  END LOOP;
  PERFORM set_config('request.jwt.claims','{"sub":"test_clerk_beta_owner"}',true);
  IF EXISTS (SELECT 1 FROM public.college_source_reviews WHERE source_id LIKE 'test-%')
    THEN RAISE EXCEPTION 'Firm A reviews leaked to firm B'; END IF;
  IF (SELECT array_agg(source_id) FROM public.published_college_sources(
       public.firm_id(),public.current_user_id(),ARRAY[991101]))
     IS DISTINCT FROM ARRAY['test-confirmed'] THEN RAISE EXCEPTION 'Firm A decisions affected firm B'; END IF;
END $$;

SET LOCAL ROLE service_role;
UPDATE public.college_source_checks SET checked_at = now(), evidence = 'Different evidence'
  WHERE source_id = 'test-pending';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_owner"}',true);
DO $$
DECLARE previous public.college_source_reviews;
BEGIN
  SELECT * INTO STRICT previous FROM public.college_source_reviews WHERE source_id = 'test-pending';
  IF public.review_college_source(public.firm_id(),public.current_user_id(),previous.source_id,
                                 previous.revision,'approved',previous.review_id)
     OR EXISTS (SELECT 1 FROM public.published_college_sources(public.firm_id(),public.current_user_id(),ARRAY[991101]))
    THEN RAISE EXCEPTION 'Approval survived changed evidence'; END IF;
END $$;

-- The same Clerk identity loses access if its membership is no longer active.
RESET ROLE;
UPDATE public.firm_memberships SET status = 'inactive'
  WHERE firm_id = 'a0000000-0000-4000-8000-000000000001' AND user_id = 'a0000000-0000-4000-8000-000000000011';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.college_source_checks) OR EXISTS (SELECT 1 FROM public.college_source_reviews)
    THEN RAISE EXCEPTION 'Inactive member could still see staff data'; END IF;
END $$;
SELECT pg_temp.denied($q$SELECT public.published_college_sources(
  'a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000011')$q$);

ROLLBACK;
