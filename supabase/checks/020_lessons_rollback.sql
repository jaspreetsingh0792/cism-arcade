-- The text is kept in the private banks repository, so nothing is lost.
begin;
drop function if exists public.get_lesson(text, text);
drop table if exists public.lessons;
commit;
