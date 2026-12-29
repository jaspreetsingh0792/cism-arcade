-- Deletes every shared exam result.
begin;
drop table if exists public.exam_results;
commit;
