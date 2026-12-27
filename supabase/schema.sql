-- Matinee: accounts, synced libraries, follows.
-- Paste the whole file into Supabase → SQL Editor → Run. Safe to re-run.
--
-- Privacy model, kept deliberately simple:
--   public profile  → anyone with the link can see your shelves, diary, ratings, reviews
--   private profile → only you
-- Writes are always owner-only (enforced by the row level security below).

-- ---------------------------------------------------------------- profiles

create table if not exists public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  username         text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name     text check (char_length(display_name) <= 50),
  bio              text check (char_length(bio) <= 300),
  is_public        boolean not null default true,
  goals            jsonb not null default '{}'::jsonb check (pg_column_size(goals) < 4000),
  goals_updated_at bigint not null default 0,
  created_at       timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles: read public or own" on public.profiles;
create policy "profiles: read public or own" on public.profiles
  for select using (is_public or id = auth.uid());

drop policy if exists "profiles: insert own" on public.profiles;
create policy "profiles: insert own" on public.profiles
  for insert with check (id = auth.uid());

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "profiles: delete own" on public.profiles;
create policy "profiles: delete own" on public.profiles
  for delete using (id = auth.uid());

-- ---------------------------------------------------------------- library
-- One row per film/album per user. `data` is the item exactly as the app
-- stores it locally (shelf, rating, review, diary entries...). Deleted items
-- stay as tombstones (deleted = true) so other devices learn about the delete.

create table if not exists public.library (
  user_id           uuid not null references public.profiles (id) on delete cascade,
  item_id           text not null check (char_length(item_id) <= 200),
  section           text not null check (section in ('films', 'records')),
  shelf             text check (shelf in ('want', 'now', 'done')),
  data              jsonb not null default '{}'::jsonb check (pg_column_size(data) < 60000),
  deleted           boolean not null default false,
  client_updated_at bigint not null default 0,
  updated_at        timestamptz not null default now(),
  primary key (user_id, item_id)
);

create index if not exists library_user_updated on public.library (user_id, updated_at);
create index if not exists library_feed on public.library (user_id, section, updated_at desc) where not deleted;

alter table public.library enable row level security;

drop policy if exists "library: owner all" on public.library;
create policy "library: owner all" on public.library
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "library: read public" on public.library;
create policy "library: read public" on public.library
  for select using (
    not deleted and exists (select 1 from public.profiles p where p.id = library.user_id and p.is_public)
  );

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists library_touch on public.library;
create trigger library_touch before insert or update on public.library
  for each row execute function public.touch_updated_at();

-- Batch upsert used by the app's sync. An older copy never overwrites a newer
-- one, so a slow device can't clobber an edit made elsewhere in the meantime.
-- security invoker: row level security still applies, auth.uid() is the caller.
create or replace function public.push_items(items jsonb) returns void
language plpgsql security invoker set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if jsonb_array_length(items) > 500 then
    raise exception 'too many items in one batch';
  end if;
  insert into public.library as l (user_id, item_id, section, shelf, data, deleted, client_updated_at)
  select auth.uid(),
         x ->> 'id',
         x ->> 'section',
         nullif(x ->> 'shelf', ''),
         coalesce(x -> 'data', '{}'::jsonb),
         coalesce((x ->> 'deleted')::boolean, false),
         coalesce((x ->> 'updatedAt')::bigint, 0)
  from jsonb_array_elements(items) as x
  on conflict (user_id, item_id) do update
    set section = excluded.section,
        shelf = excluded.shelf,
        data = excluded.data,
        deleted = excluded.deleted,
        client_updated_at = excluded.client_updated_at
    where l.client_updated_at <= excluded.client_updated_at;
end $$;

grant execute on function public.push_items(jsonb) to authenticated;

-- ---------------------------------------------------------------- follows

create table if not exists public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

create index if not exists follows_followee on public.follows (followee_id);

alter table public.follows enable row level security;

-- you can see follows that involve you, or that point at a public profile
drop policy if exists "follows: read" on public.follows;
create policy "follows: read" on public.follows
  for select using (
    follower_id = auth.uid() or followee_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = follows.followee_id and p.is_public)
  );

drop policy if exists "follows: follow as yourself" on public.follows;
create policy "follows: follow as yourself" on public.follows
  for insert with check (follower_id = auth.uid());

drop policy if exists "follows: unfollow as yourself" on public.follows;
create policy "follows: unfollow as yourself" on public.follows
  for delete using (follower_id = auth.uid());

-- ---------------------------------------------------------------- grants
-- Newer Supabase projects no longer expose new tables to the API roles by
-- default. Table grants say which kinds of statement a role may attempt;
-- the row level security policies above still decide which rows.
-- Signed-out visitors (anon) can only ever read, which is what shared links need.

grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.library, public.follows to anon, authenticated;
grant insert, update, delete on public.profiles, public.library, public.follows to authenticated;
revoke execute on function public.push_items(jsonb) from public, anon;
grant execute on function public.push_items(jsonb) to authenticated;

-- ---------------------------------------------------------------- account deletion
-- Lets a signed-in user delete their own login. Everything else goes with it:
-- auth.users → profiles → library and follows all cascade. security definer
-- because auth.users isn't writable by the API roles; it can only ever touch
-- the caller's own row.

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = uid;
end $$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------- likes & comments
-- Can the caller see this entry? Same rule as the library itself: the
-- owner always, everyone else only if the owner's profile is public.
-- security definer so policies can use it without tripping over each
-- other's row level security; it only ever answers yes/no.
create or replace function public.can_see_entry(o uuid, i text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.library l
    join public.profiles p on p.id = l.user_id
    where l.user_id = o and l.item_id = i and not l.deleted
      and (p.is_public or l.user_id = auth.uid())
  )
$$;
revoke execute on function public.can_see_entry(uuid, text) from public;
grant execute on function public.can_see_entry(uuid, text) to anon, authenticated;

create table if not exists public.review_likes (
  owner_id   uuid not null,
  item_id    text not null,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, item_id, user_id),
  foreign key (owner_id, item_id) references public.library (user_id, item_id) on delete cascade
);

create table if not exists public.review_comments (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null,
  item_id    text not null,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  foreign key (owner_id, item_id) references public.library (user_id, item_id) on delete cascade
);
create index if not exists review_comments_entry on public.review_comments (owner_id, item_id, created_at);

alter table public.review_likes enable row level security;
alter table public.review_comments enable row level security;

drop policy if exists "likes: read if entry visible" on public.review_likes;
create policy "likes: read if entry visible" on public.review_likes
  for select using (public.can_see_entry(owner_id, item_id));
drop policy if exists "likes: like as yourself" on public.review_likes;
create policy "likes: like as yourself" on public.review_likes
  for insert with check (user_id = auth.uid() and public.can_see_entry(owner_id, item_id));
drop policy if exists "likes: unlike your own" on public.review_likes;
create policy "likes: unlike your own" on public.review_likes
  for delete using (user_id = auth.uid());

drop policy if exists "comments: read if entry visible" on public.review_comments;
create policy "comments: read if entry visible" on public.review_comments
  for select using (public.can_see_entry(owner_id, item_id));
drop policy if exists "comments: post as yourself" on public.review_comments;
create policy "comments: post as yourself" on public.review_comments
  for insert with check (author_id = auth.uid() and public.can_see_entry(owner_id, item_id));
-- your own comments, or any comment on your own entry
drop policy if exists "comments: delete own or on your entry" on public.review_comments;
create policy "comments: delete own or on your entry" on public.review_comments
  for delete using (author_id = auth.uid() or owner_id = auth.uid());

grant select on public.review_likes, public.review_comments to anon, authenticated;
grant insert, delete on public.review_likes, public.review_comments to authenticated;
