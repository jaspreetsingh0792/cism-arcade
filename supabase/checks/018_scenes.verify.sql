-- Isolated local database only, after 018. Run with ON_ERROR_STOP.
begin;
insert into auth.users (id,email) values
  ('00000000-0000-4000-8000-000000000018','scene@verify.invalid');
set local role service_role;
insert into public.scenes (exam,id,body) values
  ('cism','fixture-free','{"title":"Free Placeholder","domain":4,"topic":"Free Example","free":true,"extra":7}'),
  ('cism','fixture','{"title":"Placeholder","domain":1,"topic":"Example","free":false,"extra":42}'),
  ('cism','fixture-str','{"title":"String Free","domain":2,"topic":"Other","free":"true","extra":9}');
do $$
begin
  begin
    insert into public.scenes (exam,id,body) values ('cisa','other','{"free":true}');
    raise exception 'free outside CISM';
  exception when check_violation then null; end;
  begin
    update public.scenes set body = '{"free":true}' where exam = 'cism' and id = 'fixture';
    raise exception 'second free scene';
  exception when unique_violation then null; end;
end $$;
reset role;
select set_config('request.headers','{"cf-connecting-ip":"192.0.2.18"}',true);
set local role anon;
do $$
declare item text;
begin
  begin perform 1 from public.scenes; raise exception 'anon direct read';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.scene_hits; raise exception 'anon counter read';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.list_scenes('cism')) <> 1
    or (select to_jsonb(s) from public.list_scenes('cism') s)
      is distinct from '{"id":"fixture-free","title":"Free Placeholder","domain":4,"topic":"Free Example","free":true}'::jsonb
    or exists (select 1 from public.list_scenes('cisa'))
    or public.get_scene('cism','fixture-free')->>'extra' is distinct from '7' then
    raise exception 'anon free sample';
  end if;
  foreach item in array array['fixture','fixture-str','missing'] loop
    begin perform public.get_scene('cism',item); raise exception 'anon locked or missing';
    exception when raise_exception then if sqlerrm <> 'pass_required' then raise; end if; end;
  end loop;
end $$;
reset role;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000018","role":"authenticated"}',true);
set local role authenticated;
do $$
declare item text;
begin
  begin perform 1 from public.scenes; raise exception 'direct read';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.scene_hits; raise exception 'counter read';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.list_scenes('cism')) <> 1
    or (select id from public.list_scenes('cism')) is distinct from 'fixture-free'
    or public.get_scene('cism','fixture-free')->>'extra' is distinct from '7' then
    raise exception 'list without pass';
  end if;
  foreach item in array array['fixture','fixture-str','missing'] loop
    begin perform public.get_scene('cism',item); raise exception 'get without pass';
    exception when raise_exception then if sqlerrm <> 'pass_required' then raise; end if; end;
  end loop;
end $$;
reset role;
insert into public.entitlements(user_id,exam,expires_at) values
  (auth.uid(),'cism',now()), (auth.uid(),'cisa',now()+interval '1 day');
set local role authenticated;
do $$
declare item text;
begin
  if (select count(*) from public.list_scenes('cism')) <> 1
    or (select id from public.list_scenes('cism')) is distinct from 'fixture-free'
    or exists (select 1 from public.list_scenes('cisa'))
    or public.get_scene('cism','fixture-free')->>'extra' is distinct from '7' then
    raise exception 'expired or wrong pass sample';
  end if;
  foreach item in array array['fixture','fixture-str','missing'] loop
    begin perform public.get_scene('cism',item); raise exception 'expired or wrong pass';
    exception when raise_exception then if sqlerrm <> 'pass_required' then raise; end if; end;
  end loop;
end $$;
reset role;
update public.entitlements set expires_at = now()+interval '1 day' where user_id=auth.uid() and exam='cism';
set local role authenticated;
do $$
begin
  if (select count(*) from public.list_scenes('cism')) <> 3
    or (select to_jsonb(s) from public.list_scenes('cism') s where id='fixture')
      is distinct from '{"id":"fixture","title":"Placeholder","domain":1,"topic":"Example","free":false}'::jsonb
    or (select to_jsonb(s) from public.list_scenes('cism') s where id='fixture-free')
      is distinct from '{"id":"fixture-free","title":"Free Placeholder","domain":4,"topic":"Free Example","free":true}'::jsonb
    or (select free from public.list_scenes('cism') where id='fixture-str') is distinct from false
    or public.get_scene('cism','fixture')->>'extra' is distinct from '42'
    or public.get_scene('cism','fixture-free')->>'extra' is distinct from '7'
    or public.get_scene('cism','missing') is not null then raise exception 'active pass'; end if;
end $$;
reset role;
update public.entitlements set exam='all' where user_id=auth.uid() and exam='cism';
set local role authenticated;
do $$
begin
  if public.get_scene('cism','fixture') is null
    or (select count(*) from public.list_scenes('cism')) <> 3 then raise exception 'all pass'; end if;
end $$;
reset role;
do $$
declare used integer;
begin
  select coalesce(sum(n), 0) into used from public.scene_hits where ip = '192.0.2.18';
  perform set_config('app.used', used::text, true);
end $$;
set local role authenticated;
do $$
declare item text;
begin
  for i in (current_setting('app.used')::integer + 1)..60 loop
    perform public.get_scene('cism','fixture');
  end loop;
  foreach item in array array['fixture','fixture-free','missing'] loop
    begin perform public.get_scene('cism',item); raise exception 'minute limit get';
    exception when raise_exception then if sqlerrm <> 'rate_limited' then raise; end if; end;
  end loop;
  begin perform public.list_scenes('cism'); raise exception 'minute limit list';
  exception when raise_exception then if sqlerrm <> 'rate_limited' then raise; end if; end;
end $$;
reset role;
set local role anon;
do $$
declare item text;
begin
  foreach item in array array['fixture-free','fixture','missing'] loop
    begin perform public.get_scene('cism',item); raise exception 'anon minute limit get';
    exception when raise_exception then if sqlerrm <> 'rate_limited' then raise; end if; end;
  end loop;
  begin perform public.list_scenes('cism'); raise exception 'anon minute limit list';
  exception when raise_exception then if sqlerrm <> 'rate_limited' then raise; end if; end;
end $$;
reset role;
update public.scene_hits set n=1500, bucket=now()-interval '1 hour' where ip='192.0.2.18';
set local role anon;
do $$
declare item text;
begin
  foreach item in array array['fixture-free','fixture','missing'] loop
    begin perform public.get_scene('cism',item); raise exception 'anon daily limit get';
    exception when raise_exception then if sqlerrm <> 'rate_limited' then raise; end if; end;
  end loop;
  begin perform public.list_scenes('cism'); raise exception 'anon daily limit list';
  exception when raise_exception then if sqlerrm <> 'rate_limited' then raise; end if; end;
end $$;
reset role;
set local role authenticated;
do $$
begin
  begin perform public.get_scene('cism','fixture'); raise exception 'daily limit get';
  exception when raise_exception then if sqlerrm <> 'rate_limited' then raise; end if; end;
  begin perform public.list_scenes('cism'); raise exception 'daily limit list';
  exception when raise_exception then if sqlerrm <> 'rate_limited' then raise; end if; end;
end $$;
rollback;
