-- Interview v4: stages 2 and 3 and the parent interview.
-- Additive. Released v1-v3 definitions and every saved answer stay untouched;
-- a v4 definition is a new (question_key, version) row. Stage 1 (LIST_*) and
-- the stage 2 questions whose wording did not change keep their v3 definition.
-- New keys: B8, C7 (stage 2), J7, J8 (stage 3), parent R11-R14. Retired from the
-- current interview in template.ts (definitions kept): B4, B6, E2, E6, G5, H3.
ALTER TABLE public.interview_question_definitions
 DROP CONSTRAINT interview_question_definitions_version_check,
 ADD CONSTRAINT interview_question_definitions_version_check CHECK(version IN (1,2,3,4));

-- Immutable released definitions; wording/meaning changes require a new version.
INSERT INTO public.interview_question_definitions(question_key,version,definition) VALUES
 ('B8',4,'{"key": "B8", "text": "What first got you interested in the field you want to study? What have you done to explore it since?", "stage": 2, "section": "B", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "B8"}, "help": "A few words or bullet points are enough.", "branch": {"question": "LIST_MAJOR_STATUS", "options": ["set", "few"]}}'::jsonb),
 ('B7',4,'{"key": "B7", "text": "Did anything affect your grades or activities that colleges should know about, like an illness, a family situation, a school change or a job?", "stage": 2, "section": "B", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "B7"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('C1',4,'{"key": "C1", "text": "What do you read, watch or look up on your own, when nobody assigns it?", "stage": 2, "section": "C", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "C1"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('C7',4,'{"key": "C7", "text": "Describe a conversation with someone who strongly disagreed with you. What did each of you say, and how did it end?", "stage": 2, "section": "C", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "C7"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('D1',4,'{"key": "D1", "text": "Which one or two activities matter most to you? What do you actually do in each?", "stage": 2, "section": "D", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "D1"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('D2',4,'{"key": "D2", "text": "Have you led anything, with or without a title? Describe one thing you did as the leader.", "stage": 2, "section": "D", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "D2"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('D3',4,'{"key": "D3", "text": "Have you had a job or paid work, including for a family business? What was a typical shift like?", "stage": 2, "section": "D", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "D3"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('D4',4,'{"key": "D4", "text": "What responsibilities do you have at home, like caring for family, translating or looking after siblings? About how many hours a week?", "stage": 2, "section": "D", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "D4"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('I3',4,'{"key": "I3", "text": "What problem in your school, your community or a field you care about do you want to help fix? What have you done about it so far, if anything?", "stage": 2, "section": "D", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "I3"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('E1',4,'{"key": "E1", "text": "Who do you live with, and what languages do you speak at home?", "stage": 2, "section": "E", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "E1"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('E4',4,'{"key": "E4", "text": "Did your parents or guardians go to college? What work do they do?", "stage": 2, "section": "E", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "E4"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('E5',4,'{"key": "E5", "text": "Which community are you most a part of, like a neighborhood, team, congregation or online group? What is your role in it?", "stage": 2, "section": "E", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "E5"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('F1',4,'{"key": "F1", "text": "What is the hardest thing you have had to deal with? What did you do about it? Share only as much as you want to.", "stage": 2, "section": "F", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "F1"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('F2',4,'{"key": "F2", "text": "What is something you tried that failed? What did you do next?", "stage": 2, "section": "F", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "F2"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('F3',4,'{"key": "F3", "text": "What event or realization changed how you see yourself or other people? What did you do differently afterward?", "stage": 2, "section": "F", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "F3"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('F4',4,'{"key": "F4", "text": "When did you speak up for yourself or someone else? What happened?", "stage": 2, "section": "F", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "F4"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('G1',4,'{"key": "G1", "text": "What three words would a close friend use to describe you? Give an example for one of them.", "stage": 2, "section": "G", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "G1"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('G2',4,'{"key": "G2", "text": "Which teacher knows you best, and what would they say about you?", "stage": 2, "section": "G", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "G2"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('A5',4,'{"key": "A5", "text": "If an admissions reader remembered three things about you, what should they be?", "stage": 3, "section": "REVIEW", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "A5"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('I4',4,'{"key": "I4", "text": "Which two or three stories from your answers do you most want colleges to hear?", "stage": 3, "section": "REVIEW", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "I4"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('J5',4,'{"key": "J5", "text": "Is anything off limits for your essays? Pick any.", "stage": 3, "section": "REVIEW", "version": 4, "format": "multi", "options": [{"id": "family", "label": "My family or home life"}, {"id": "health", "label": "My health or mental health"}, {"id": "money", "label": "Money"}, {"id": "identity", "label": "My identity or beliefs"}, {"id": "other", "label": "A specific event or person (name it below)"}, {"id": "flexible", "label": "Nothing is off limits"}, {"id": "undecided", "label": "I''m not sure yet"}], "source": {"document": "CounselWorks interview v4", "key": "J5"}, "help": "Your counselor and the essay tools will steer away from these. You do not need to explain why."}'::jsonb),
 ('J7',4,'{"key": "J7", "text": "How involved should your parents be in your essays?", "stage": 3, "section": "REVIEW", "version": 4, "format": "single", "options": [{"id": "every_draft", "label": "They can read every draft"}, {"id": "finished", "label": "They can read finished essays only"}, {"id": "student_shares", "label": "I''ll share essays with them when I choose to"}, {"id": "none", "label": "I''d rather they not read my essays"}], "source": {"document": "CounselWorks interview v4", "key": "J7"}, "help": "Pick what fits today. It is okay for this to change."}'::jsonb),
 ('J8',4,'{"key": "J8", "text": "Who will make the final decision about where you enroll?", "stage": 3, "section": "REVIEW", "version": 4, "format": "single", "options": [{"id": "student", "label": "I will decide"}, {"id": "together", "label": "My parents and I will decide together"}, {"id": "affordable", "label": "I will choose from the colleges my parents can afford"}, {"id": "parents", "label": "My parents will decide"}], "source": {"document": "CounselWorks interview v4", "key": "J8"}, "help": "Pick what fits today. It is okay for this to change."}'::jsonb),
 ('J6',4,'{"key": "J6", "text": "Is there anything important about you that these questions missed?", "stage": 3, "section": "REVIEW", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "J6"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('R1',4,'{"key": "R1", "text": "Which three things matter most to you in your student''s college?", "stage": 1, "section": "R", "version": 4, "format": "rank", "options": [{"id": "academics", "label": "Academics and their major"}, {"id": "social", "label": "Social life and campus feel"}, {"id": "location", "label": "Location and setting"}, {"id": "size", "label": "Size"}, {"id": "cost", "label": "Cost"}, {"id": "sports", "label": "Sports and school spirit"}, {"id": "reputation", "label": "Reputation"}, {"id": "career", "label": "Career outcomes and salaries"}, {"id": "support", "label": "Support services"}], "source": {"document": "CounselWorks interview v4", "key": "R1"}, "help": "Put the most important first. This stays separate from your student''s answer."}'::jsonb),
 ('R11',4,'{"key": "R11", "text": "About how much can your family pay per year, before loans?", "stage": 1, "section": "R", "version": 4, "format": "single", "options": [{"id": "under_15", "label": "Under $15,000"}, {"id": "15_30", "label": "$15,000 to $30,000"}, {"id": "30_50", "label": "$30,000 to $50,000"}, {"id": "50_70", "label": "$50,000 to $70,000"}, {"id": "full", "label": "Full cost, about $90,000 or more"}, {"id": "discuss", "label": "I''d rather discuss this privately with the counselor"}], "source": {"document": "CounselWorks interview v4", "key": "R11"}, "help": "A rough range is enough. Only you and the counseling team see this unless you choose to share it."}'::jsonb),
 ('R12',4,'{"key": "R12", "text": "Will your student need any of these supports at college? Pick any.", "stage": 1, "section": "R", "version": 4, "format": "multi", "options": [{"id": "accommodations", "label": "Accommodations for a learning difference or ADHD"}, {"id": "structured", "label": "A structured learning-support program"}, {"id": "mental_health", "label": "Easy access to mental health counseling"}, {"id": "accessibility", "label": "Physical accessibility"}, {"id": "medical", "label": "Medical or dietary needs"}, {"id": "flexible", "label": "None of these"}], "source": {"document": "CounselWorks interview v4", "key": "R12"}, "help": "Pick any that apply. This stays separate from your student''s answer."}'::jsonb),
 ('R2',4,'{"key": "R2", "text": "Is there anything else the college list must work around, like another child in college, a planned move or family obligations?", "stage": 1, "section": "R", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "R2"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('R3',4,'{"key": "R3", "text": "Is there a college, kind of college or location you would not support? Why?", "stage": 1, "section": "R", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "R3"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('R4',4,'{"key": "R4", "text": "Tell us about a time your student made you proud. What did they do?", "stage": 2, "section": "R", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "R4"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('R6',4,'{"key": "R6", "text": "What does your student spend time on when nobody is asking them to?", "stage": 2, "section": "R", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "R6"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('R5',4,'{"key": "R5", "text": "Has anything affected your student''s schooling or home life that colleges should know about, like a move, an illness, a job loss or family responsibilities?", "stage": 2, "section": "R", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "R5"}, "help": "A few words or bullet points are enough."}'::jsonb),
 ('R7',4,'{"key": "R7", "text": "How involved do you expect to be in your student''s essays?", "stage": 3, "section": "R", "version": 4, "format": "single", "options": [{"id": "every_draft", "label": "I''d like to read every draft"}, {"id": "finished", "label": "I''d like to read the finished essays"}, {"id": "student_shares", "label": "I''ll read what my student chooses to share"}, {"id": "none", "label": "I don''t need to read them"}], "source": {"document": "CounselWorks interview v4", "key": "R7"}, "help": "Pick what fits today. This stays separate from your student''s answer."}'::jsonb),
 ('R13',4,'{"key": "R13", "text": "Who will make the final decision about where your student enrolls?", "stage": 3, "section": "R", "version": 4, "format": "single", "options": [{"id": "student", "label": "My student will decide"}, {"id": "together", "label": "We will decide together"}, {"id": "affordable", "label": "My student will choose from the colleges we can afford"}, {"id": "parents", "label": "We as parents will decide"}], "source": {"document": "CounselWorks interview v4", "key": "R13"}, "help": "Pick what fits today. This stays separate from your student''s answer."}'::jsonb),
 ('R14',4,'{"key": "R14", "text": "Is there any family matter you want kept out of your student''s essays? Pick any.", "stage": 3, "section": "R", "version": 4, "format": "multi", "options": [{"id": "family", "label": "Our family or home life"}, {"id": "health", "label": "Health or mental health"}, {"id": "money", "label": "Money"}, {"id": "identity", "label": "Identity or beliefs"}, {"id": "other", "label": "A specific event or person (name it below)"}, {"id": "flexible", "label": "Nothing is off limits"}], "source": {"document": "CounselWorks interview v4", "key": "R14"}, "help": "Your counselor sees this beside your student''s own choices."}'::jsonb),
 ('R8',4,'{"key": "R8", "text": "Is there anything else the counselor should know? Say so if you would like to discuss it without your student.", "stage": 3, "section": "R", "version": 4, "format": "text", "options": [], "source": {"document": "CounselWorks interview v4", "key": "R8"}, "help": "A few words or bullet points are enough."}'::jsonb);

ALTER TABLE public.student_interview_answers
 DROP CONSTRAINT interview_template_version,
 ADD CONSTRAINT interview_template_version CHECK(template_version IN (1,2,3,4)),
 DROP CONSTRAINT interview_response_format,
 ADD CONSTRAINT interview_response_format CHECK (
  (template_version=1 AND structured_response IS NULL AND state IN ('answered','unsure','skip','discuss') AND NOT discussion_requested)
  OR (template_version IN (2,3,4) AND structured_response IS NOT NULL AND state IN ('answered','unsure','deferred','declined'))
 );

-- Same guard as 00073 with one change: parent keys now run R1-R14.
CREATE OR REPLACE FUNCTION public.guard_interview_answer() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE r text; d jsonb; ids jsonb; note text; importance text; rendered text; n integer; fmt text;
BEGIN
 IF current_user NOT IN ('postgres','service_role') THEN
  r:=public.work_actor(NEW.firm_id,public.current_user_id(),NEW.student_id);
  IF NEW.respondent_user_id IS DISTINCT FROM public.current_user_id()
   OR (NEW.respondent_kind='student' AND r<>'student') OR (NEW.respondent_kind='parent' AND r<>'parent_guardian')
  THEN RAISE EXCEPTION 'Only the respondent can change an interview response'; END IF;
  IF TG_OP='UPDATE' THEN
   IF (NEW.id,NEW.firm_id,NEW.student_id,NEW.respondent_user_id,NEW.respondent_kind,NEW.question_key)
    IS DISTINCT FROM (OLD.id,OLD.firm_id,OLD.student_id,OLD.respondent_user_id,OLD.respondent_kind,OLD.question_key)
    OR NEW.template_version<OLD.template_version
   THEN RAISE EXCEPTION 'Response identity cannot change'; END IF;
   IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Response changed; reload before saving'; END IF;
  ELSIF NEW.revision<>1 THEN RAISE EXCEPTION 'Invalid initial revision'; END IF;
 END IF;
 IF (NEW.respondent_kind='parent') IS DISTINCT FROM (NEW.question_key ~ '^R([1-9]|1[0-4])$') THEN RAISE EXCEPTION 'Unknown interview question'; END IF;
 -- Explicit consent can override this default. Old rows are never updated here.
 IF TG_OP='INSERT' AND NEW.audience IS NULL THEN NEW.audience:=CASE WHEN NEW.respondent_kind='student' AND NEW.template_version>=2 THEN 'family' ELSE 'counselor' END; END IF;
 IF NEW.template_version>=2 THEN
  SELECT definition INTO d FROM public.interview_question_definitions WHERE question_key=NEW.question_key AND version=NEW.template_version;
  IF d IS NULL THEN RAISE EXCEPTION 'Unknown interview question'; END IF;
  fmt:=d->>'format';
  IF jsonb_typeof(NEW.structured_response) IS DISTINCT FROM 'object'
   OR NEW.structured_response->'version' IS DISTINCT FROM '2'::jsonb
   OR jsonb_typeof(NEW.structured_response->'optionIds') IS DISTINCT FROM 'array'
   OR jsonb_typeof(NEW.structured_response->'text') IS DISTINCT FROM 'string'
   OR NEW.structured_response->>'importance' IS NULL
   OR NEW.structured_response->>'importance' NOT IN ('preference','important','requirement')
   OR NOT (NEW.structured_response ? 'importance')
   OR (SELECT count(*) FROM jsonb_object_keys(NEW.structured_response))<>4
  THEN RAISE EXCEPTION 'Invalid structured response'; END IF;
  ids:=NEW.structured_response->'optionIds';note:=btrim(NEW.structured_response->>'text');importance:=NEW.structured_response->>'importance';n:=jsonb_array_length(ids);
  IF length(note)>6000 OR n>54 OR n<>(SELECT count(DISTINCT x) FROM jsonb_array_elements(ids) x)
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(ids) x WHERE jsonb_typeof(x)<>'string')
   OR (fmt<>'colleges' AND EXISTS(SELECT 1 FROM jsonb_array_elements(ids) x WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(d->'options','[]')) o WHERE o->'id'=x)))
   OR (fmt='colleges' AND (n>15 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(ids) x WHERE x !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR NOT EXISTS(SELECT 1 FROM public.colleges c WHERE c.id=x::uuid))))
   OR (fmt IN ('single','confirm') AND n>1) OR (fmt='rank' AND n>3) OR (fmt='text' AND n>0)
   OR (d ? 'maxChoices' AND n>(d->>'maxChoices')::integer)
   OR (n>1 AND (ids ? 'flexible' OR ids ? 'undecided'))
   OR (NEW.state='answered' AND (ids ? 'undecided' OR (n=0 AND (note='' OR fmt NOT IN ('text','colleges')))))
   OR (NEW.state='answered' AND fmt='confirm' AND ids ? 'correction' AND note='')
  THEN RAISE EXCEPTION 'Invalid structured choices'; END IF;
  IF fmt='colleges' THEN
   SELECT string_agg(c.name,E'\n' ORDER BY i.ordinality) INTO rendered
    FROM jsonb_array_elements_text(ids) WITH ORDINALITY i(value,ordinality) JOIN public.colleges c ON c.id=i.value::uuid;
  ELSE
   SELECT string_agg(CASE WHEN fmt='rank' THEN i.ordinality::text||'. ' ELSE '' END||(SELECT o->>'label' FROM jsonb_array_elements(coalesce(d->'options','[]')) o WHERE o->'id'=i.value),E'\n' ORDER BY i.ordinality)
    INTO rendered FROM jsonb_array_elements(ids) WITH ORDINALITY i(value,ordinality);
  END IF;
  NEW.answer:=concat_ws(E'\n',nullif(rendered,''),nullif(note,''),CASE WHEN d ? 'criterion' AND (n>0 OR note<>'') THEN
   CASE WHEN NEW.template_version=2 THEN CASE importance WHEN 'requirement' THEN 'A requirement — please check this' WHEN 'important' THEN 'Important — worth weighing carefully' ELSE 'A preference — I can be flexible' END
   ELSE CASE importance WHEN 'requirement' THEN 'How much it matters: Deal-breaker' WHEN 'important' THEN 'How much it matters: Important' ELSE 'How much it matters: Nice to have' END END END);
 END IF;
 NEW.updated_at:=now();RETURN NEW;
END $$;
