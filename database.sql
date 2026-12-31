-- Notch's database. Paste all of this into Supabase's SQL Editor and click Run.
-- It makes three tables, and the rules that keep each person's rows private.

-- One row per thing you track.
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 28),
  target smallint not null default 3 check (target between 1 and 7), -- days a week
  note text not null default '' check (char_length(note) <= 140),    -- note to self
  color smallint not null default 0 check (color between 0 and 5),   -- blue, yellow, teal, purple, coral, pink
  started date not null default current_date,
  created_at timestamptz not null default now(),
  place double precision not null default extract(epoch from now()), -- order on Today: lowest first, new ones last
  share_id uuid unique,                        -- the code in your share link; empty means not shared
  share_note boolean not null default false,   -- whether the link also shows your note
  unique (id, user_id)
);

-- One row per day you did it.
create table public.ticks (
  activity_id uuid not null,
  user_id uuid not null default auth.uid(),
  day date not null,
  primary key (activity_id, day), -- so a day can never be counted twice
  foreign key (activity_id, user_id) references public.activities (id, user_id) on delete cascade
);

-- One row per person: what Notch calls you, and the quote you see when you open it.
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 30),
  quote text not null default '' check (char_length(quote) <= 100)
);

-- Indexes: the database goes straight to your rows, however many people use Notch.
create index activities_by_person on public.activities (user_id);
create index ticks_by_person on public.ticks (user_id, day);

-- Privacy: signed-in people can reach the tables, but only their own rows.
alter table public.activities enable row level security;
alter table public.ticks enable row level security;
alter table public.profiles enable row level security;

create policy "Only your own activities" on public.activities for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Only your own ticks" on public.ticks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Only your own profile" on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.activities, public.ticks, public.profiles from anon, authenticated;
grant select, insert, update, delete on public.activities to authenticated;
grant select, insert, delete on public.ticks to authenticated;
grant select, insert, update on public.profiles to authenticated;

-- What a share link shows: one activity's current week, and nothing else.
create function public.shared_week(share uuid, monday date) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'name', a.name, 'target', a.target, 'color', a.color,
    'note', case when a.share_note then a.note else '' end,
    'days', coalesce((
      select json_agg(t.day order by t.day) from public.ticks t
      where t.activity_id = a.id and t.day between monday and monday + 6), '[]'::json))
  from public.activities a
  where a.share_id = share
    and monday between current_date - 7 and current_date + 1; -- older weeks stay private
$$;
revoke all on function public.shared_week(uuid, date) from public;
grant execute on function public.shared_week(uuid, date) to anon, authenticated;
