-- The student's own rating and questions share the private save's author,
-- row-level policy and revision guard (00077). Never seed them from staff data.
ALTER TABLE public.student_saved_colleges
  ADD COLUMN private_interest smallint CHECK (private_interest BETWEEN 1 AND 5),
  ADD COLUMN open_questions text NOT NULL DEFAULT '' CHECK (length(open_questions) <= 2000);

GRANT UPDATE (private_interest, open_questions) ON public.student_saved_colleges
  TO authenticated, service_role;
