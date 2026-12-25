-- Both feeds are shared public catalog jobs. Keep the scheduled/retry budget
-- separate from the smaller manual allowance, including on a same-day rerun.
ALTER TABLE public.college_discovery_runs
  ADD COLUMN origin text NOT NULL DEFAULT 'scheduled' CHECK (origin IN ('scheduled','retry','manual')),
  ADD COLUMN retry_count smallint NOT NULL DEFAULT 0 CHECK (retry_count BETWEEN 0 AND 2),
  ADD COLUMN diagnostics jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(diagnostics) = 'array' AND jsonb_array_length(diagnostics) <= 14),
  ADD CONSTRAINT discovery_manual_slot_bound CHECK (origin <> 'manual' OR slot <= 3),
  DROP CONSTRAINT college_discovery_runs_run_day_slot_key,
  DROP CONSTRAINT college_discovery_runs_scorecard_id_run_day_key;
CREATE UNIQUE INDEX discovery_auto_slot ON public.college_discovery_runs (run_day, slot) WHERE origin <> 'manual';
CREATE UNIQUE INDEX discovery_auto_campus ON public.college_discovery_runs (scorecard_id, run_day) WHERE origin <> 'manual';
CREATE UNIQUE INDEX discovery_manual_slot ON public.college_discovery_runs (run_day, slot) WHERE origin = 'manual';
CREATE UNIQUE INDEX discovery_manual_campus ON public.college_discovery_runs (scorecard_id, run_day) WHERE origin = 'manual';

ALTER TABLE public.college_ranking_runs
  ADD COLUMN origin text NOT NULL DEFAULT 'scheduled' CHECK (origin IN ('scheduled','retry','manual')),
  ADD COLUMN retry_count smallint NOT NULL DEFAULT 0 CHECK (retry_count BETWEEN 0 AND 2),
  ADD COLUMN diagnostics jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(diagnostics) = 'array' AND jsonb_array_length(diagnostics) <= 14),
  ADD CONSTRAINT ranking_manual_slot_bound CHECK (origin <> 'manual' OR slot <= 3),
  DROP CONSTRAINT college_ranking_runs_run_day_slot_key,
  DROP CONSTRAINT college_ranking_runs_scorecard_id_run_day_key;
CREATE UNIQUE INDEX ranking_auto_slot ON public.college_ranking_runs (run_day, slot) WHERE origin <> 'manual';
CREATE UNIQUE INDEX ranking_auto_campus ON public.college_ranking_runs (scorecard_id, run_day) WHERE origin <> 'manual';
CREATE UNIQUE INDEX ranking_manual_slot ON public.college_ranking_runs (run_day, slot) WHERE origin = 'manual';
CREATE UNIQUE INDEX ranking_manual_campus ON public.college_ranking_runs (scorecard_id, run_day) WHERE origin = 'manual';

-- Only an explicitly designated operator firm may control a feed. Until a
-- database administrator assigns one, the existing scheduled jobs still work.
-- NULL daily_limit uses the environment default. Zero pauses scheduled work.
CREATE TABLE public.college_discovery_settings (
  feed text PRIMARY KEY CHECK (feed IN ('general','rankings')),
  daily_limit smallint CHECK (daily_limit BETWEEN 0 AND 10),
  schedule_utc time NOT NULL CHECK (schedule_utc < time '24:00' AND extract(second FROM schedule_utc) = 0),
  operator_firm_id uuid REFERENCES public.firms(id) ON DELETE SET NULL
);
ALTER TABLE public.college_discovery_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.college_discovery_settings FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.college_discovery_settings TO service_role;
CREATE POLICY discovery_settings_worker ON public.college_discovery_settings FOR SELECT TO service_role USING (true);
INSERT INTO public.college_discovery_settings(feed, schedule_utc)
  VALUES ('general','05:17'), ('rankings','06:37');

-- A request contains no user, student, firm or arbitrary URL. The pinned
-- list mirrors src/lib/colleges/discovery/campuses.json. Update this constraint
-- in a new migration when the campus list changes. The worker also validates it.
CREATE TABLE public.college_discovery_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feed text NOT NULL REFERENCES public.college_discovery_settings(feed),
  scorecard_id integer NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  run_day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 3),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','done','failed')),
  UNIQUE (feed, run_day, slot),
  UNIQUE (feed, run_day, scorecard_id),
  CONSTRAINT manual_discovery_campus CHECK (
    (feed = 'rankings' OR scorecard_id NOT IN (174747,174792))
    AND scorecard_id IN (
      100663,100858,104151,104179,110404,110565,110583,110635,110644,110653,110662,110671,
      110680,110705,110714,111948,112260,115409,117946,120254,120883,121150,121257,121345,
      122409,122436,122612,122931,123165,123961,124292,125763,126614,126678,126775,127060,
      128328,128902,129020,129242,130590,130697,130794,130943,131159,131469,131496,131520,
      132903,133951,134097,134130,135726,137351,138600,139658,139755,139959,140553,141060,
      143084,144050,145600,145637,145725,146427,146481,146719,147767,148016,149781,150400,
      150455,151351,152080,152390,152673,153384,153603,153658,155317,156295,156408,157085,
      160755,160977,161004,161086,162928,163268,163286,163912,163976,164155,164216,164465,
      164924,164988,165015,165334,166027,166124,166629,166683,166939,167358,167835,167996,
      168148,168218,168281,168342,168421,170286,170301,170532,170976,171100,173258,173647,
      173902,174066,174747,174792,174844,178396,179159,179867,181002,182670,183044,183239,
      184348,185828,186131,186371,186380,186399,186867,189088,189097,190044,190099,190150,
      190415,190567,191241,191515,191630,193900,194824,195003,195030,195216,195526,196060,
      196079,196088,196097,196413,196592,196866,197036,197133,197708,198385,198419,198516,
      199120,199139,199193,199847,201645,202480,202523,203535,204024,204501,204796,206589,
      207500,209542,209551,209922,210401,210669,211273,211291,211440,212009,212054,212577,
      212674,212911,213251,213385,213543,214175,214777,215062,215293,216287,216339,216366,
      216524,216597,216667,217156,217882,218070,218663,218973,221351,221519,221759,221999,
      222983,223232,225511,227757,228246,228343,228723,228778,228787,228875,229267,230038,
      230959,231174,231624,232186,233374,233921,234030,234076,234085,234207,235316,236328,
      236948,237057,238333,239017,239105,240444,243744,243780,399911,445188
    )
  )
);
CREATE UNIQUE INDEX manual_discovery_pending ON public.college_discovery_requests (feed, scorecard_id)
  WHERE status IN ('pending','processing');
ALTER TABLE public.college_discovery_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.college_discovery_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.college_discovery_requests TO authenticated, service_role;
GRANT INSERT, UPDATE (status) ON public.college_discovery_requests TO service_role;
CREATE POLICY discovery_requests_read ON public.college_discovery_requests FOR SELECT TO authenticated
  USING ((SELECT public.current_member_role()) IN ('firm_owner','firm_admin','counselor'));

-- Bind to the active Clerk user (or the actor supplied by the trusted server)
-- before resolving any feed. The private predicate is never an API entry point.
CREATE FUNCTION private.is_discovery_manager(p_firm uuid, p_actor uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.firm_memberships m
    JOIN public.firms f ON f.id = m.firm_id AND f.status = 'active'
    WHERE m.firm_id = p_firm AND m.user_id = p_actor
      AND m.status = 'active' AND m.role IN ('firm_owner','firm_admin')
  );
$$;
REVOKE ALL ON FUNCTION private.is_discovery_manager(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Reviewers see the public job schedule and their own access only. They
-- cannot query or change the identity of the operator firm through the API.
CREATE FUNCTION public.college_discovery_config(p_firm uuid, p_actor uuid)
RETURNS TABLE(feed text, daily_limit smallint, schedule_utc time, can_manage boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.require_college_source_member(p_firm, p_actor, true);
  RETURN QUERY
    SELECT s.feed, s.daily_limit, s.schedule_utc,
           coalesce(s.operator_firm_id = p_firm, false) AND private.is_discovery_manager(p_firm, p_actor)
      FROM public.college_discovery_settings s ORDER BY s.feed;
END $$;
REVOKE ALL ON FUNCTION public.college_discovery_config(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.college_discovery_config(uuid, uuid) TO authenticated, service_role;

CREATE FUNCTION public.save_college_discovery_config(
  p_firm uuid, p_actor uuid, p_feed text, p_daily_limit integer, p_schedule_utc text
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.require_college_source_member(p_firm, p_actor, true);
  IF p_feed IS NULL OR p_feed NOT IN ('general','rankings')
     OR p_daily_limit IS NULL OR p_daily_limit NOT BETWEEN 0 AND 10
     OR p_schedule_utc IS NULL OR p_schedule_utc !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Invalid discovery schedule' USING ERRCODE = '22023';
  END IF;
  UPDATE public.college_discovery_settings
    SET daily_limit = p_daily_limit, schedule_utc = p_schedule_utc::time
    WHERE feed = p_feed AND operator_firm_id = p_firm AND private.is_discovery_manager(p_firm, p_actor);
  IF NOT FOUND THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.save_college_discovery_config(uuid, uuid, text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_college_discovery_config(uuid, uuid, text, integer, text)
  TO authenticated, service_role;

CREATE FUNCTION public.request_college_discovery(
  p_firm uuid, p_actor uuid, p_feed text, p_scorecard_id integer
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  today date := (now() AT TIME ZONE 'UTC')::date;
  free_slot smallint;
  request_id uuid;
BEGIN
  PERFORM private.require_college_source_member(p_firm, p_actor, true);
  IF p_feed IS NULL OR p_feed NOT IN ('general','rankings') OR p_scorecard_id IS NULL THEN
    RAISE EXCEPTION 'Invalid discovery request' USING ERRCODE = '22023';
  END IF;
  -- Serialize manual reservations per feed. Neither a failed job nor a
  -- repeated click can free a slot. Unique indexes also cover service calls.
  PERFORM 1 FROM public.college_discovery_settings
    WHERE feed = p_feed AND operator_firm_id = p_firm AND private.is_discovery_manager(p_firm, p_actor)
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.college_discovery_requests
             WHERE feed = p_feed AND scorecard_id = p_scorecard_id
               AND (run_day = today OR status IN ('pending','processing'))) THEN
    RAISE EXCEPTION 'Campus already requested' USING ERRCODE = '23505';
  END IF;
  SELECT n INTO free_slot FROM generate_series(1,3) n
    WHERE NOT EXISTS (SELECT 1 FROM public.college_discovery_requests
                      WHERE feed = p_feed AND run_day = today AND slot = n)
    ORDER BY n LIMIT 1;
  IF free_slot IS NULL THEN
    RAISE EXCEPTION 'Daily manual discovery limit reached' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.college_discovery_requests(feed, scorecard_id, run_day, slot)
    VALUES (p_feed, p_scorecard_id, today, free_slot) RETURNING id INTO request_id;
  RETURN request_id;
EXCEPTION WHEN check_violation THEN
  RAISE EXCEPTION 'Invalid discovery campus' USING ERRCODE = '22023';
END $$;
REVOKE ALL ON FUNCTION public.request_college_discovery(uuid, uuid, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_college_discovery(uuid, uuid, text, integer)
  TO authenticated, service_role;
