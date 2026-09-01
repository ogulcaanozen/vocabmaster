-- Cloud-synced vocabulary decks. Run after 2026090101_vocabmaster_cloud.sql.

create table if not exists public.decks (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  learning_language text not null,
  translation_language text not null,
  name text not null,
  word_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint decks_name_not_blank check (length(trim(name)) between 1 and 60)
);

create unique index if not exists decks_user_pair_name_ci_idx
  on public.decks (user_id, learning_language, translation_language, lower(name));
create index if not exists decks_user_updated_idx
  on public.decks (user_id, updated_at);

drop trigger if exists decks_set_updated_at on public.decks;
create trigger decks_set_updated_at
before insert or update on public.decks
for each row execute function public.vocabmaster_set_updated_at();

alter table public.decks enable row level security;
alter table public.decks force row level security;

revoke all on table public.decks from anon, authenticated;
grant select, insert, update, delete on table public.decks to authenticated;

drop policy if exists "read own decks" on public.decks;
create policy "read own decks"
on public.decks for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "insert own decks" on public.decks;
create policy "insert own decks"
on public.decks for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "update own decks" on public.decks;
create policy "update own decks"
on public.decks for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "delete own decks" on public.decks;
create policy "delete own decks"
on public.decks for delete to authenticated
using ((select auth.uid()) = user_id);
