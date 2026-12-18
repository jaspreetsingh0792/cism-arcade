-- Removes the trainer cohort tables and functions added by 014_cohorts.sql. Deletes all cohorts and memberships.
begin;
drop function if exists public.cohort_domain_stats(uuid, integer);
drop function if exists public.my_cohorts();
drop function if exists public.leave_cohort(uuid);
drop function if exists public.join_cohort(text, text, boolean);
drop function if exists public.cohort_preview(text);
drop table if exists public.cohort_members;
drop table if exists public.cohorts;
notify pgrst, 'reload schema';
commit;
