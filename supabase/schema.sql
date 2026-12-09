-- OTT Finder: Supabase schema. Run once in the Supabase SQL editor.
-- Auth uses Supabase Auth (email + password). All tables use Row Level Security.

-- 1) Watchlist / favourites / recently viewed ------------------------------------------
create table if not exists public.library_items (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('watchlist', 'favourite', 'recent')),
  media_type text not null check (media_type in ('movie', 'tv')),
  tmdb_id    integer not null check (tmdb_id > 0),
  title      text not null check (char_length(title) <= 300),
  poster     text check (poster is null or poster like 'https://image.tmdb.org/%'),
  year       integer,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, media_type, tmdb_id)
);
create index if not exists library_items_user_kind_idx on public.library_items (user_id, kind, updated_at desc);

alter table public.library_items enable row level security;
create policy "library: read own"   on public.library_items for select using (auth.uid() = user_id);
create policy "library: insert own" on public.library_items for insert with check (auth.uid() = user_id);
create policy "library: update own" on public.library_items for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "library: delete own" on public.library_items for delete using (auth.uid() = user_id);

-- 2) Member ratings (user-submitted, shown separately from IMDb/RT/Metacritic/TMDB) ----
create table if not exists public.ratings (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  media_type text not null check (media_type in ('movie', 'tv')),
  tmdb_id    integer not null check (tmdb_id > 0),
  rating     smallint not null check (rating between 1 and 10),
  updated_at timestamptz not null default now(),
  primary key (user_id, media_type, tmdb_id)
);
create index if not exists ratings_title_idx on public.ratings (media_type, tmdb_id);

alter table public.ratings enable row level security;
create policy "ratings: read own"   on public.ratings for select using (auth.uid() = user_id);
create policy "ratings: insert own" on public.ratings for insert with check (auth.uid() = user_id);
create policy "ratings: update own" on public.ratings for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "ratings: delete own" on public.ratings for delete using (auth.uid() = user_id);

-- Aggregate only (individual votes stay private).
create or replace function public.title_rating_stats(p_media_type text, p_tmdb_id integer)
returns table (average numeric, count bigint)
language sql stable security definer set search_path = public as $$
  select round(avg(rating)::numeric, 1), count(*) from public.ratings
  where media_type = p_media_type and tmdb_id = p_tmdb_id;
$$;

-- 3) Trending searches -------------------------------------------------------------------
-- Stores only the normalised search term and a time, never who searched.
create table if not exists public.search_log (
  id          bigint generated always as identity primary key,
  term        text not null check (char_length(term) between 2 and 80),
  searched_at timestamptz not null default now()
);
create index if not exists search_log_recent_idx on public.search_log (searched_at desc);
alter table public.search_log enable row level security;
-- No direct table policies: access only through the functions below.

create or replace function public.log_search(p_term text)
returns void language plpgsql security definer set search_path = public as $$
declare t text := lower(regexp_replace(trim(p_term), '\s+', ' ', 'g'));
begin
  if char_length(t) < 2 or char_length(t) > 80 then return; end if;
  insert into public.search_log (term) values (t);
end $$;

create or replace function public.trending_searches(n integer default 8)
returns table (term text)
language sql stable security definer set search_path = public as $$
  select term from public.search_log
  where searched_at > now() - interval '7 days'
  group by term
  having count(*) >= 2
  order by count(*) desc, max(searched_at) desc
  limit least(greatest(n, 1), 20);
$$;

grant execute on function public.title_rating_stats(text, integer) to anon, authenticated;
grant execute on function public.log_search(text)                  to anon, authenticated;
grant execute on function public.trending_searches(integer)        to anon, authenticated;
