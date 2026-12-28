-- Run after 021 on a test database. Changes nothing: everything is rolled back.
begin;
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'a1@verify.test'), ('00000000-0000-4000-8000-0000000000b2', 'b2@verify.test');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true),
       set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true);
do $$
declare
  a uuid := '00000000-0000-4000-8000-0000000000a1';
  b uuid := '00000000-0000-4000-8000-0000000000b2';
  r public.lesson_progress;
begin
  perform public.save_lesson_progress(a, '[{"exam":"cism","lesson":"roles","step":5,"done":true,"known":2,"total":3,"at":2000}]');
  perform public.save_lesson_progress(a, '[{"exam":"cism","lesson":"roles","step":3,"done":false,"at":1000}]');
  select * into r from public.lesson_progress;
  if r.step <> 5 or not r.done or r.known <> 2 then raise exception 'an older save must not win: %', r; end if;
  perform public.save_lesson_progress(a, '[{"exam":"cism","lesson":"roles","step":7,"done":false,"at":3000}]');
  select * into r from public.lesson_progress;
  if r.step <> 7 or not r.done or r.known <> 2 or r.total <> 3 then raise exception 'newer place, still finished: %', r; end if;
  perform public.save_lesson_progress(a, '[{"exam":"cism","lesson":"roles","step":8,"done":false,"at":99999999999999}]');
  select * into r from public.lesson_progress;
  if r.updated_at > now() then raise exception 'a fast clock must not win for ever: %', r; end if;
  begin
    perform public.save_lesson_progress(b, '[{"exam":"cism","lesson":"roles","step":1,"done":false,"at":1000}]');
    raise exception 'wrote for someone else';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true),
       set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000b2', true);
do $$ begin
  if exists (select 1 from public.lesson_progress) then raise exception 'read someone else''s rows'; end if;
end $$;
set local role anon;
do $$ begin
  perform 1 from public.lesson_progress;
  raise exception 'a guest could read';
exception when insufficient_privilege then null;
end $$;
select '021 ok' as result;
rollback;
