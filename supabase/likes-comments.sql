-- Likes and comments on entries (a user's review/diary for one film or album).
-- Also appended to schema.sql; this file exists so an existing project can
-- add just this part. Safe to re-run.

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
