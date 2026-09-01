-- Unique usernames for VocabMaster accounts.
-- Run after 2026090101_vocabmaster_cloud.sql.

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (
    username = lower(username)
    and username ~ '^[a-z][a-z0-9_]{2,23}$'
  )
);

create or replace function public.vocabmaster_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
begin
  if requested_username !~ '^[a-z][a-z0-9_]{2,23}$' then
    raise exception 'A valid username is required';
  end if;

  insert into public.profiles (user_id, username)
  values (new.id, requested_username);
  return new;
exception
  when unique_violation then
    raise exception 'Username is already taken';
end;
$$;

drop trigger if exists vocabmaster_on_auth_user_created on auth.users;
create trigger vocabmaster_on_auth_user_created
after insert on auth.users
for each row execute function public.vocabmaster_handle_new_user();

create or replace function public.is_username_available(candidate text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    lower(trim(candidate)) ~ '^[a-z][a-z0-9_]{2,23}$'
    and not exists (
      select 1
      from public.profiles
      where username = lower(trim(candidate))
    );
$$;

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

revoke all on table public.profiles from anon, authenticated;
grant select, insert on table public.profiles to authenticated;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile"
on public.profiles for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "claim own username" on public.profiles;
create policy "claim own username"
on public.profiles for insert to authenticated
with check ((select auth.uid()) = user_id);

revoke all on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon, authenticated;
revoke all on function public.vocabmaster_handle_new_user() from public;
