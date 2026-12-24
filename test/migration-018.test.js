import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = readFileSync('supabase/migrations/018_scenes.sql','utf8');
const rollback = readFileSync('supabase/checks/018_scenes_rollback.sql','utf8');
const verify = readFileSync('supabase/checks/018_scenes.verify.sql','utf8');
test('018 protects both tables, serves only free sample to non-pass callers and rate-limits before lookups', () => {
  for (const table of ['scenes','scene_hits']) {
    assert.ok(sql.includes('alter table public.'+table+' enable row level security'));
    assert.ok(sql.includes('revoke all on public.'+table+' from public, anon, authenticated'));
    assert.ok(rollback.includes('drop table if exists public.'+table));
  }
  assert.match(sql,/grant select, insert, update, delete on public.scenes to service_role/);
  assert.doesNotMatch(sql,/create policy|public\.attempts/i);
  for (const fn of ['list_scenes(text)','get_scene(text, text)']) {
    assert.ok(sql.includes('revoke all on function public.'+fn+' from public, anon, authenticated'));
    assert.ok(sql.includes('grant execute on function public.'+fn+' to anon, authenticated'));
    assert.ok(rollback.includes('drop function if exists public.'+fn));
    const body = sql.split('function public.'+fn.split('(')[0])[1].split('$$;')[0];
    assert.match(body,/security definer\s+set search_path = ''/);
    assert.doesNotMatch(body,/\bstable\b/);
    assert.match(body,/per_minute > 60 or per_day > 1500/);
    assert.match(body,/insert into public.scene_hits/);
    assert.ok(body.indexOf('rate_limited') < body.indexOf('from public.entitlements'));
    assert.ok(body.indexOf('from public.entitlements') < body.indexOf('from public.scenes'));
    assert.match(body,/auth\.uid\(\) is not null and exists/);
    assert.match(body,/e.user_id = auth.uid\(\)\s+and e.exam in \(p_exam, 'all'\) and e.expires_at > pg_catalog.now\(\)/);
    assert.ok(body.includes("s.body->'free' = 'true'::jsonb"));
  }
  const getBody = sql.split('function public.get_scene')[1].split('$$;')[0];
  assert.match(getBody,/if result is null and not has_pass then\s+raise exception 'pass_required'/);
  const listBody = sql.split('function public.list_scenes')[1].split('$$;')[0];
  assert.match(listBody,/where s\.exam = p_exam and \(has_pass or s\.body->'free' = 'true'::jsonb\)/);
  assert.match(sql,/returns table \(id text, title text, domain integer, topic text, free boolean\)/);
  assert.match(sql,/s.exam = p_exam and s.id = p_id/);
  assert.doesNotMatch(sql,/question_hits/);
  assert.match(verify,/fixture-free/);
  assert.match(verify,/anon minute limit list/);
  assert.match(verify,/anon daily limit list/);
  assert.match(verify,/rollback;\s*$/);
});

test('018 enforces one CISM-only free slot on inserts and updates', () => {
  assert.match(sql,/check \(exam = 'cism' or body->'free' is distinct from 'true'::jsonb\)/);
  assert.match(sql,/create unique index if not exists scenes_one_free on public.scenes \(exam\)\s+where body->'free' = 'true'::jsonb/);
  assert.match(verify,/when check_violation/);
  assert.match(verify,/when unique_violation/);
});
