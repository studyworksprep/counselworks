\set ON_ERROR_STOP on
-- Run after the two-firm fixtures. No network calls or published evidence.
BEGIN;
-- A local Supabase reset may also have seeded the E2E operator. Start this
-- rollback-only test with the same unassigned configuration as a clean install.
UPDATE public.college_discovery_settings SET operator_firm_id = NULL
  WHERE operator_firm_id = 'a0000000-0000-4000-8000-000000000001';
CREATE FUNCTION pg_temp.denied(statement text, expected text DEFAULT '42501')
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE statement;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = expected THEN RETURN; END IF;
    RAISE;
  END;
  RAISE EXCEPTION 'Unexpected success for %', statement;
END $$;

SET LOCAL ROLE anon;
SELECT pg_temp.denied('SELECT * FROM public.college_discovery_settings');
SELECT pg_temp.denied('SELECT * FROM public.college_discovery_requests');
SELECT pg_temp.denied('SELECT public.college_discovery_config(NULL, NULL)');
SELECT pg_temp.denied('SELECT public.request_college_discovery(NULL, NULL, NULL, NULL)');
SELECT pg_temp.denied('SELECT public.save_college_discovery_config(NULL, NULL, NULL, NULL, NULL)');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_owner"}',true);
-- No owner controls the global catalog by default.
SELECT pg_temp.denied($q$SELECT public.request_college_discovery(public.firm_id(), public.current_user_id(), 'general',139658)$q$);
SELECT pg_temp.denied($q$SELECT public.save_college_discovery_config(public.firm_id(), public.current_user_id(),'rankings',10,'00:00')$q$);
RESET ROLE;
UPDATE public.college_discovery_settings SET operator_firm_id = 'a0000000-0000-4000-8000-000000000001';

SET LOCAL ROLE authenticated;
SELECT pg_temp.denied('SELECT * FROM public.college_discovery_settings');
SELECT pg_temp.denied('UPDATE public.college_discovery_settings SET daily_limit = 10');
SELECT pg_temp.denied($q$INSERT INTO public.college_discovery_requests (feed, scorecard_id, slot) VALUES ('general',139658,1)$q$);
SELECT pg_temp.denied($q$UPDATE public.college_discovery_requests SET status='done'$q$);

DO $$
DECLARE
  firm uuid := public.firm_id();
  actor uuid := public.current_user_id();
  bad text;
  queued uuid;
BEGIN
  IF (SELECT count(*) FROM public.college_discovery_config(firm, actor) d
      WHERE can_manage AND daily_limit IS NULL
        AND ((feed = 'general' AND schedule_utc = time '05:17')
          OR (feed = 'rankings' AND schedule_utc = time '06:37'))) <> 2
    THEN RAISE EXCEPTION 'Job defaults or operator access changed'; END IF;
  FOREACH bad IN ARRAY ARRAY['24:00','7:30','23:60','01:02:03','09:00 PM','12:00+01','',NULL] LOOP
    PERFORM pg_temp.denied(format(
      $q$SELECT public.save_college_discovery_config(public.firm_id(),public.current_user_id(),'general',0,%L)$q$,bad),'22023');
  END LOOP;
  PERFORM pg_temp.denied($q$SELECT public.save_college_discovery_config(public.firm_id(),public.current_user_id(),'general',-1,'09:00')$q$,'22023');
  PERFORM pg_temp.denied($q$SELECT public.save_college_discovery_config(public.firm_id(),public.current_user_id(),'general',11,'09:00')$q$,'22023');
  PERFORM pg_temp.denied($q$SELECT public.save_college_discovery_config(public.firm_id(),public.current_user_id(),'other',1,'09:00')$q$,'22023');
  PERFORM public.save_college_discovery_config(firm,actor,'general',0,'00:00');
  PERFORM public.save_college_discovery_config(firm,actor,'rankings',10,'23:59');
  IF (SELECT count(*) FROM public.college_discovery_config(firm, actor)
       WHERE (feed = 'general' AND daily_limit = 0 AND schedule_utc = time '00:00')
          OR (feed = 'rankings' AND daily_limit = 10 AND schedule_utc = time '23:59')) <> 2
    THEN RAISE EXCEPTION 'Schedule changes not reflected'; END IF;

  -- Only declared campuses are allowed. Shared domains support rankings only.
  PERFORM pg_temp.denied($q$SELECT public.request_college_discovery(public.firm_id(),public.current_user_id(),'general',174747)$q$,'22023');
  PERFORM pg_temp.denied($q$SELECT public.request_college_discovery(public.firm_id(),public.current_user_id(),'rankings',999999)$q$,'22023');
  queued := public.request_college_discovery(firm,actor,'general',139658);
  IF NOT EXISTS (SELECT 1 FROM public.college_discovery_requests
      WHERE id = queued AND status = 'pending' AND slot = 1 AND run_day = (now() AT TIME ZONE 'UTC')::date)
    THEN RAISE EXCEPTION 'Manual search was not reserved correctly'; END IF;
  PERFORM public.request_college_discovery(firm,actor,'rankings',139658);
  PERFORM pg_temp.denied($q$SELECT public.request_college_discovery(public.firm_id(),public.current_user_id(),'rankings',139658)$q$,'23505');
  PERFORM public.request_college_discovery(firm,actor,'rankings',174747);
  PERFORM public.request_college_discovery(firm,actor,'rankings',134130);
END $$;

SET LOCAL ROLE service_role;
UPDATE public.college_discovery_requests SET status = 'processing' WHERE status = 'pending';
UPDATE public.college_discovery_requests SET status = 'failed' WHERE status = 'processing';
-- Reserve a request just before UTC midnight. It remains pending until claimed.
INSERT INTO public.college_discovery_requests (feed,scorecard_id,slot,run_day,requested_at)
  VALUES ('general',134130,1,(now() AT TIME ZONE 'UTC')::date - 1, now() - interval '1 day');
SELECT pg_temp.denied($q$SELECT public.request_college_discovery(
  'a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000012','general',134097)$q$);
DO $$
DECLARE ledger text;
BEGIN
  IF (SELECT count(*) FROM public.college_discovery_settings) <> 2 OR
     (SELECT count(*) FROM public.college_discovery_requests WHERE status='failed') <> 4
    THEN RAISE EXCEPTION 'Job cannot read settings or process requests'; END IF;
  FOREACH ledger IN ARRAY ARRAY['college_discovery_runs','college_ranking_runs'] LOOP
    EXECUTE format($q$INSERT INTO public.%I (scorecard_id,slot,origin,diagnostics) VALUES
      (139658,1,'scheduled','[]'), (139658,1,'manual','[{"status":"Checked"}]')$q$,ledger);
    EXECUTE format($q$INSERT INTO public.%I (scorecard_id,slot,origin,retry_count)
                        VALUES (134130,2,'retry',2)$q$,ledger);
    PERFORM pg_temp.denied(format($q$INSERT INTO public.%I (scorecard_id,slot) VALUES (134097,2)$q$,ledger),'23505');
    PERFORM pg_temp.denied(format($q$INSERT INTO public.%I (scorecard_id,slot) VALUES (134130,3)$q$,ledger),'23505');
    PERFORM pg_temp.denied(format($q$INSERT INTO public.%I (scorecard_id,slot,origin) VALUES (134097,1,'manual')$q$,ledger),'23505');
    PERFORM pg_temp.denied(format($q$INSERT INTO public.%I (scorecard_id,slot,origin) VALUES (139658,2,'manual')$q$,ledger),'23505');
    PERFORM pg_temp.denied(format($q$INSERT INTO public.%I (scorecard_id,slot,origin) VALUES (134097,4,'manual')$q$,ledger),'23514');
    PERFORM pg_temp.denied(format('UPDATE public.%I SET retry_count = 3',ledger),'23514');
    PERFORM pg_temp.denied(format($q$UPDATE public.%I SET diagnostics = '{}'$q$,ledger),'23514');
  END LOOP;
END $$;

SET LOCAL ROLE authenticated;
SELECT pg_temp.denied($q$SELECT public.request_college_discovery(public.firm_id(),public.current_user_id(),'rankings',134097)$q$,'P0001');
SELECT pg_temp.denied($q$SELECT public.request_college_discovery(public.firm_id(),public.current_user_id(),'general',134130)$q$,'23505');
SELECT pg_temp.denied($q$SELECT public.request_college_discovery(public.firm_id(),public.current_user_id(),'general',139658)$q$,'23505');

DO $$
DECLARE actor text;
BEGIN
  FOREACH actor IN ARRAY ARRAY['test_clerk_beta_owner','test_clerk_alpha_counselor','test_clerk_alpha_parent1','test_clerk_alpha_student'] LOOP
    PERFORM set_config('request.jwt.claims',json_build_object('sub',actor)::text,true);
    PERFORM pg_temp.denied($q$SELECT public.request_college_discovery(public.firm_id(),public.current_user_id(),'general',134097)$q$);
    PERFORM pg_temp.denied($q$SELECT public.save_college_discovery_config(public.firm_id(),public.current_user_id(),'general',1,'03:00')$q$);
    PERFORM pg_temp.denied($q$SELECT public.request_college_discovery(
      'a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000011','general',134097)$q$);
    IF actor IN ('test_clerk_beta_owner','test_clerk_alpha_counselor') THEN
      IF EXISTS (SELECT 1 FROM public.college_discovery_config(public.firm_id(),public.current_user_id()) WHERE can_manage)
         OR NOT EXISTS (SELECT 1 FROM public.college_discovery_requests)
         OR NOT EXISTS (SELECT 1 FROM public.college_ranking_runs WHERE origin='manual' AND diagnostics <> '[]'::jsonb)
        THEN RAISE EXCEPTION 'Incorrect reviewer access'; END IF;
    ELSE
      PERFORM pg_temp.denied('SELECT public.college_discovery_config(public.firm_id(),public.current_user_id())');
      IF EXISTS (SELECT 1 FROM public.college_discovery_requests)
         OR EXISTS (SELECT 1 FROM public.college_discovery_runs)
         OR EXISTS (SELECT 1 FROM public.college_ranking_runs)
        THEN RAISE EXCEPTION 'Discovery details leaked to portals'; END IF;
    END IF;
  END LOOP;
END $$;

RESET ROLE;
UPDATE public.firm_memberships SET role = 'firm_admin'
  WHERE firm_id = 'a0000000-0000-4000-8000-000000000001' AND user_id = 'a0000000-0000-4000-8000-000000000012';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_counselor"}',true);
SELECT public.save_college_discovery_config(public.firm_id(),public.current_user_id(),'general',2,'12:16');
SELECT public.request_college_discovery(public.firm_id(),public.current_user_id(),'general',134097);
RESET ROLE;
UPDATE public.firm_memberships SET status = 'inactive'
  WHERE firm_id = 'a0000000-0000-4000-8000-000000000001' AND user_id = 'a0000000-0000-4000-8000-000000000012';
SET LOCAL ROLE authenticated;
SELECT pg_temp.denied($q$SELECT public.save_college_discovery_config(
  'a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000012','general',5,'03:17')$q$);
ROLLBACK;
