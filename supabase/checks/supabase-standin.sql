-- ISOLATED TEST DATABASE ONLY. A minimal stand-in for the Supabase objects that 011 and 012 use
-- (roles, auth.users, auth.uid(), Supabase's default grants), for a plain throwaway Postgres container:
--   docker run -d --rm --name scp-verify-012 -e POSTGRES_PASSWORD=localtest -p 127.0.0.1:55432:5432 postgres:17-alpine
--   then pipe this file, 011, 012 and 012_exam_pass_hardening.verify.sql into: docker exec -i scp-verify-012 psql -U postgres -v ON_ERROR_STOP=1
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant anon, authenticated, service_role to postgres;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
-- Supabase's defaults: browser roles get table and function privileges in public unless revoked.
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
