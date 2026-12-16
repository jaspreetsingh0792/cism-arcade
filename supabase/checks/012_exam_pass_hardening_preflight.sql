-- READ-ONLY preflight for 012_exam_pass_hardening.sql. Safe to run on production: it only selects.
-- If it returns any row, 012 would fail to validate (and change nothing). Decide what to do with
-- those rows by hand first; 012 never deletes or rewrites them.

select 'entitlements' as table_name, user_id, exam, expires_at, created_at
from public.entitlements
where not (exam = any (array[
  'cism', 'cisa', 'cissp', 'crisc', 'cgeit', 'cdpse', 'ccoa', 'aaism', 'aaia', 'cc', 'sscp',
  'ccsp', 'csslp', 'cgrc', 'issap', 'issep', 'issmp', 'secplus', 'cysa', 'pentest', 'securityx',
  'all'
]::text[]))
union all
select 'pass_waitlist', user_id, exam, null, created_at
from public.pass_waitlist
where not (exam = any (array[
  'cism', 'cisa', 'cissp', 'crisc', 'cgeit', 'cdpse', 'ccoa', 'aaism', 'aaia', 'cc', 'sscp',
  'ccsp', 'csslp', 'cgrc', 'issap', 'issep', 'issmp', 'secplus', 'cysa', 'pentest', 'securityx'
]::text[]))
order by 1, 3;
