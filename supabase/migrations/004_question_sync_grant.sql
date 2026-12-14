-- Lets the deploy's sync (service_role key) write the questions table from 003.
-- Newer Supabase projects don't grant new tables to service_role automatically.
-- Browsers (anon, authenticated) still get nothing: they only call get_question().
grant select, insert, update, delete on public.questions to service_role;
