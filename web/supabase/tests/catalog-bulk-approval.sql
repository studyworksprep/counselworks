\set ON_ERROR_STOP on
-- Run after the two-firm fixtures. Everything rolls back.
BEGIN;
UPDATE public.college_discovery_settings SET operator_firm_id = 'a0000000-0000-4000-8000-000000000001';
UPDATE public.college_catalog_settings SET auto_approve_types = '{}';
DELETE FROM public.college_discrepancy_flags;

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

INSERT INTO public.colleges (id, name, slug, city, website_url, state_region, scorecard_id) VALUES
  ('c0000000-0000-4000-8000-0000000000a1','Bulk One','bulk-one',NULL,'https://one.edu','PA',990001),
  ('c0000000-0000-4000-8000-0000000000a2','Bulk Two','bulk-two','West Point',NULL,'NY',990002),
  ('c0000000-0000-4000-8000-0000000000a3','Bulk Three','bulk-three','Edited City',NULL,NULL,990003),
  ('c0000000-0000-4000-8000-0000000000a4','Bulk Four','bulk-four',NULL,NULL,NULL,NULL);

INSERT INTO public.college_discrepancy_flags
  (id, college_id, kind, field_name, current_value, proposed_value, proposed_scorecard_id, claude_classification, created_at) VALUES
  -- ready to fill, already filled in (double space), edited since
  ('f0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-0000000000a1','field_diff','city',NULL,'Oneville',NULL,'meaningful',now() - interval '1 day'),
  ('f0000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-0000000000a2','field_diff','city',NULL,'West  Point',NULL,NULL,now() - interval '1 day'),
  ('f0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-0000000000a3','field_diff','city',NULL,'Threeville',NULL,'meaningful',now() - interval '1 day'),
  -- same field name, other effects
  ('f0000000-0000-4000-8000-000000000004','c0000000-0000-4000-8000-0000000000a1','field_diff','website_url','https://one.edu','https://one.edu/',NULL,'cosmetic',now() - interval '1 day'),
  ('f0000000-0000-4000-8000-000000000005','c0000000-0000-4000-8000-0000000000a1','field_diff','name','Bulk One','Bulk One University',NULL,NULL,now() - interval '1 day'),
  -- arrived after the counts were read
  ('f0000000-0000-4000-8000-000000000006','c0000000-0000-4000-8000-0000000000a4','field_diff','city',NULL,'Fourville',NULL,'meaningful',now() + interval '1 minute'),
  -- two claims on one college, then a claim on a record already in use
  ('f0000000-0000-4000-8000-000000000007','c0000000-0000-4000-8000-0000000000a4','potential_duplicate',NULL,'Bulk Four','Bulk Four',990004,NULL,now() - interval '2 days'),
  ('f0000000-0000-4000-8000-000000000008','c0000000-0000-4000-8000-0000000000a4','potential_duplicate',NULL,'Bulk Four','Bulk Four',990005,NULL,now() - interval '1 day'),
  -- a column outside the allowlist
  ('f0000000-0000-4000-8000-000000000009','c0000000-0000-4000-8000-0000000000a1','field_diff','slug',NULL,'hijacked',NULL,NULL,now() - interval '1 day');

SET LOCAL ROLE anon;
SELECT pg_temp.denied('SELECT public.catalog_review_config(NULL, NULL)');
SELECT pg_temp.denied('SELECT public.approve_catalog_types(NULL, NULL, NULL, NULL)');
SELECT pg_temp.denied('SELECT public.save_catalog_auto_approval(NULL, NULL, NULL)');
SELECT pg_temp.denied('SELECT public.auto_approve_catalog_flag(NULL)');

SET LOCAL ROLE authenticated;
DO $$
DECLARE actor text;
BEGIN
  FOREACH actor IN ARRAY ARRAY['test_clerk_beta_owner','test_clerk_alpha_counselor','test_clerk_alpha_parent1','test_clerk_alpha_student'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', actor)::text, true);
    PERFORM pg_temp.denied($q$SELECT public.approve_catalog_types(public.firm_id(), public.current_user_id(), ARRAY['city:fill'], now())$q$);
    PERFORM pg_temp.denied($q$SELECT public.save_catalog_auto_approval(public.firm_id(), public.current_user_id(), ARRAY['city:fill'])$q$);
    -- Naming the operator's owner does not help.
    PERFORM pg_temp.denied($q$SELECT public.approve_catalog_types(
      'a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000011', ARRAY['city:fill'], now())$q$);
    IF actor IN ('test_clerk_beta_owner','test_clerk_alpha_counselor') THEN
      IF public.catalog_review_config(public.firm_id(), public.current_user_id()) <> '{"canManage": false}'::jsonb
        THEN RAISE EXCEPTION 'Catalog settings leaked to %', actor; END IF;
    ELSE
      PERFORM pg_temp.denied('SELECT public.catalog_review_config(public.firm_id(), public.current_user_id())');
    END IF;
  END LOOP;
END $$;

SELECT set_config('request.jwt.claims','{"sub":"test_clerk_alpha_owner"}',true);
SELECT pg_temp.denied('SELECT * FROM public.college_catalog_settings');
SELECT pg_temp.denied($q$SELECT public.auto_approve_catalog_flag('f0000000-0000-4000-8000-000000000001')$q$);
SELECT pg_temp.denied($q$SELECT public.approve_catalog_types(public.firm_id(), public.current_user_id(), '{}', now())$q$,'22023');
SELECT pg_temp.denied($q$SELECT public.save_catalog_auto_approval(public.firm_id(), public.current_user_id(), ARRAY['duplicate_link'])$q$,'23514');
SELECT pg_temp.denied($q$SELECT public.save_catalog_auto_approval(public.firm_id(), public.current_user_id(), ARRAY['slug:fill'])$q$,'23514');
SELECT pg_temp.denied($q$SELECT public.save_catalog_auto_approval(public.firm_id(), public.current_user_id(), ARRAY[NULL]::text[])$q$,'23514');

DO $$
DECLARE
  config jsonb := public.catalog_review_config(public.firm_id(), public.current_user_id());
  result jsonb;
BEGIN
  IF NOT config->'pending' @> '[{"type":"city:fill","ready":2,"current":1,"changed":1},
      {"type":"website_url:formatting","ready":1,"current":0,"changed":0},
      {"type":"name:change","ready":1,"current":0,"changed":0},
      {"type":"duplicate_link","ready":2,"current":0,"changed":0},
      {"type":"slug:fill","ready":0,"current":0,"changed":1}]'::jsonb
    THEN RAISE EXCEPTION 'Wrong counts: %', config; END IF;

  result := public.approve_catalog_types(public.firm_id(), public.current_user_id(),
    ARRAY['city:fill','slug:fill'], (config->>'asOf')::timestamptz);
  IF result <> '{"applied":1,"current":1,"changed":2}'::jsonb THEN RAISE EXCEPTION 'Wrong bulk result: %', result; END IF;
  result := public.approve_catalog_types(public.firm_id(), public.current_user_id(), ARRAY['duplicate_link'], now());
  IF result <> '{"applied":1,"current":0,"changed":1}'::jsonb THEN RAISE EXCEPTION 'Wrong link result: %', result; END IF;
  PERFORM public.save_catalog_auto_approval(public.firm_id(), public.current_user_id(), ARRAY['website_url:formatting']);
  IF public.catalog_review_config(public.firm_id(), public.current_user_id())->'autoApproveTypes' <> '["website_url:formatting"]'::jsonb
    THEN RAISE EXCEPTION 'Auto-approval choice was not saved'; END IF;
END $$;

SET LOCAL ROLE service_role;
DO $$
BEGIN
  IF NOT public.auto_approve_catalog_flag('f0000000-0000-4000-8000-000000000004')
     OR public.auto_approve_catalog_flag('f0000000-0000-4000-8000-000000000004')
     OR public.auto_approve_catalog_flag('f0000000-0000-4000-8000-000000000005')
    THEN RAISE EXCEPTION 'Auto-approval ignored the chosen types'; END IF;
END $$;
RESET ROLE;

DO $$
BEGIN
  IF (SELECT array_agg(coalesce(city,'-') || '|' || coalesce(website_url,'-') || '|' || name || '|' || slug || '|' || coalesce(scorecard_id,0) ORDER BY id)
        FROM public.colleges WHERE slug LIKE 'bulk-%') <> ARRAY[
      'Oneville|https://one.edu/|Bulk One|bulk-one|990001',
      'West Point|-|Bulk Two|bulk-two|990002',
      'Edited City|-|Bulk Three|bulk-three|990003',
      '-|-|Bulk Four|bulk-four|990004']
    THEN RAISE EXCEPTION 'Catalog has the wrong values'; END IF;
  IF (SELECT string_agg(right(id::text,1) || status || (reviewed_by_user_id IS NOT NULL)::int || (applied_at IS NOT NULL)::int || auto_approved::int, ',' ORDER BY id)
        FROM public.college_discrepancy_flags) <>
     '1approved110,2approved100,3pending000,4approved011,5pending000,6pending000,7approved110,8pending000,9pending000'
    THEN RAISE EXCEPTION 'Suggestions closed incorrectly'; END IF;
END $$;
ROLLBACK;
