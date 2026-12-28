begin;
drop function if exists public.save_lesson_progress(uuid, jsonb);
drop table if exists public.lesson_progress;
commit;
