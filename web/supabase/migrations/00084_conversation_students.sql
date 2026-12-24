-- Which students a conversation is about. A parent may write about one
-- child, several, or the household in general, so conversations.student_id
-- alone cannot say it.
--
--   * conversation_students lists every student the conversation is about.
--     None, with conversations.family_id set, means the whole family.
--   * conversations.student_id stays the single student a conversation is
--     filed under (its attachments join that student's documents). It is
--     NULL when the conversation is about several students or none.
--
-- This decides which assigned staff find the conversation in their inbox and
-- how it is labeled. Portal readers still need to be participants
-- (src/lib/auth/authorize.ts).
--
-- The surrogate key is deliberate: PostgREST treats a table keyed by its two
-- foreign keys as a many-to-many link, which would make the existing
-- conversations -> students embed ambiguous for the running application.
CREATE TABLE public.conversation_students (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    firm_id         uuid NOT NULL REFERENCES public.firms(id) ON DELETE CASCADE,
    conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    student_id      uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (conversation_id, student_id)
);
CREATE INDEX idx_conversation_students_firm_student
    ON public.conversation_students(firm_id, student_id);

GRANT SELECT, INSERT ON public.conversation_students TO authenticated;
GRANT ALL ON public.conversation_students TO service_role;

ALTER TABLE public.conversation_students ENABLE ROW LEVEL SECURITY;

CREATE POLICY conversation_students_member_read ON public.conversation_students
    FOR SELECT TO authenticated USING (firm_id = public.firm_id());
CREATE POLICY conversation_students_member_insert ON public.conversation_students
    FOR INSERT TO authenticated WITH CHECK (
        firm_id = public.firm_id()
        AND EXISTS (SELECT 1 FROM public.conversations c
                    WHERE c.id = conversation_students.conversation_id
                      AND c.firm_id = public.firm_id())
        AND EXISTS (SELECT 1 FROM public.students s
                    WHERE s.id = conversation_students.student_id
                      AND s.firm_id = public.firm_id())
    );

-- Every conversation filed under one student is also about that student,
-- whichever code path creates it.
CREATE FUNCTION public.link_conversation_student() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
    INSERT INTO public.conversation_students (firm_id, conversation_id, student_id)
    VALUES (NEW.firm_id, NEW.id, NEW.student_id)
    ON CONFLICT (conversation_id, student_id) DO NOTHING;
    RETURN NULL;
END $$;
CREATE TRIGGER conversations_link_student
    AFTER INSERT ON public.conversations
    FOR EACH ROW WHEN (NEW.student_id IS NOT NULL)
    EXECUTE FUNCTION public.link_conversation_student();

INSERT INTO public.conversation_students (firm_id, conversation_id, student_id)
SELECT firm_id, id, student_id FROM public.conversations WHERE student_id IS NOT NULL
ON CONFLICT (conversation_id, student_id) DO NOTHING;
