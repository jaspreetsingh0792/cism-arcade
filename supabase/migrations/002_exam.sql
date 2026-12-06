-- Multi-exam: tag attempts, mock sessions and private banks with the exam they belong to.
-- Run after 001_init.sql. Existing rows were all CISM, so the default fills them.
-- Row Level Security from 001 is unchanged: every policy still limits rows to auth.uid().
-- srs_states needs no column: its card_key starts with the bank id, which is already exam-specific.

alter table public.attempts add column if not exists exam text not null default 'cism';
alter table public.sessions add column if not exists exam text not null default 'cism';
alter table public.banks add column if not exists exam text not null default 'cism';

create index if not exists attempts_user_exam_idx on public.attempts (user_id, exam, answered_at desc);
