-- VocabMaster cloud schema. Run this file once in the Supabase SQL Editor.
-- The desktop app only uses the publishable key; Row-Level Security isolates every account.

create table if not exists public.vocab_items (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  learning_language text not null,
  translation_language text not null,
  normalized_word text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, learning_language, translation_language, normalized_word)
);

create table if not exists public.quiz_events (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id uuid not null references public.vocab_items(id) on delete cascade,
  session_id text not null,
  question_type text not null default 'fill_blank',
  correct boolean not null,
  answered_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists vocab_items_user_updated_idx
  on public.vocab_items (user_id, updated_at);
create index if not exists quiz_events_user_updated_idx
  on public.quiz_events (user_id, updated_at);

create or replace function public.vocabmaster_set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.vocabmaster_set_updated_at() from public;

drop trigger if exists vocab_items_set_updated_at on public.vocab_items;
create trigger vocab_items_set_updated_at
before insert or update on public.vocab_items
for each row execute function public.vocabmaster_set_updated_at();

drop trigger if exists quiz_events_set_updated_at on public.quiz_events;
create trigger quiz_events_set_updated_at
before insert or update on public.quiz_events
for each row execute function public.vocabmaster_set_updated_at();

drop trigger if exists user_preferences_set_updated_at on public.user_preferences;
create trigger user_preferences_set_updated_at
before insert or update on public.user_preferences
for each row execute function public.vocabmaster_set_updated_at();

alter table public.vocab_items enable row level security;
alter table public.quiz_events enable row level security;
alter table public.user_preferences enable row level security;
alter table public.vocab_items force row level security;
alter table public.quiz_events force row level security;
alter table public.user_preferences force row level security;

revoke all on table public.vocab_items from anon, authenticated;
revoke all on table public.quiz_events from anon, authenticated;
revoke all on table public.user_preferences from anon, authenticated;
grant select, insert, update, delete on table public.vocab_items to authenticated;
grant select, insert, update, delete on table public.quiz_events to authenticated;
grant select, insert, update, delete on table public.user_preferences to authenticated;

drop policy if exists "read own vocabulary" on public.vocab_items;
create policy "read own vocabulary"
on public.vocab_items for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "insert own vocabulary" on public.vocab_items;
create policy "insert own vocabulary"
on public.vocab_items for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "update own vocabulary" on public.vocab_items;
create policy "update own vocabulary"
on public.vocab_items for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "delete own vocabulary" on public.vocab_items;
create policy "delete own vocabulary"
on public.vocab_items for delete to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "read own quiz events" on public.quiz_events;
create policy "read own quiz events"
on public.quiz_events for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "insert own quiz events" on public.quiz_events;
create policy "insert own quiz events"
on public.quiz_events for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.vocab_items
    where vocab_items.id = quiz_events.word_id
      and vocab_items.user_id = (select auth.uid())
  )
);

drop policy if exists "update own quiz events" on public.quiz_events;
create policy "update own quiz events"
on public.quiz_events for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "delete own quiz events" on public.quiz_events;
create policy "delete own quiz events"
on public.quiz_events for delete to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "read own preferences" on public.user_preferences;
create policy "read own preferences"
on public.user_preferences for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "insert own preferences" on public.user_preferences;
create policy "insert own preferences"
on public.user_preferences for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "update own preferences" on public.user_preferences;
create policy "update own preferences"
on public.user_preferences for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "delete own preferences" on public.user_preferences;
create policy "delete own preferences"
on public.user_preferences for delete to authenticated
using ((select auth.uid()) = user_id);
