-- Lessons for pass holders. No policies: browsers reach the text only through get_lesson.
begin;

create table if not exists public.lessons (
  exam text not null,
  id text not null,
  body jsonb not null,
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (exam, id)
);
alter table public.lessons enable row level security;
revoke all on public.lessons from public, anon, authenticated;
grant select, insert, update, delete on public.lessons to service_role;

create or replace function public.get_lesson(p_exam text, p_id text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.entitlements e where e.user_id = auth.uid()
      and e.exam in (p_exam, 'all') and e.expires_at > pg_catalog.now()
  ) then
    raise exception 'pass_required';
  end if;
  return (select l.body from public.lessons l where l.exam = p_exam and l.id = p_id);
end;
$$;

revoke all on function public.get_lesson(text, text) from public, anon, authenticated;
grant execute on function public.get_lesson(text, text) to authenticated;
commit;
