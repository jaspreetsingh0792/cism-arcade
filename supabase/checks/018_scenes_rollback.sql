-- Restore the pre-scenes site and deploy workflow first. Removes RPCs (and anon/authenticated grants), synced copies and counters.
begin;
drop function if exists public.get_scene(text, text);
drop function if exists public.list_scenes(text);
drop table if exists public.scene_hits;
drop table if exists public.scenes;
commit;
