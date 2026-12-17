-- Pixel Slay – Welt-Boss (gemeinsamer Boss aller Spieler, jede Woche neu)
-- Voraussetzung: rangliste.sql (Tabelle leaderboard mit secret_hash und max_stage)
-- Kann mehrfach ausgeführt werden.

create table if not exists public.world_boss (
  cycle       integer primary key,              -- Woche seit Start (1, 2, 3 …)
  max_hp      bigint  not null,
  damage      bigint  not null default 0,
  defeated_at timestamptz,
  created_at  timestamptz not null default now()
);

create table if not exists public.world_boss_hits (
  cycle     integer not null,
  player_id uuid    not null references public.leaderboard (player_id) on delete cascade,
  points    bigint  not null default 0,
  hits      integer not null default 0,
  day       date    not null default current_date,
  day_hits  integer not null default 0,
  last_at   timestamptz not null default now(),
  primary key (cycle, player_id)
);
create index if not exists world_boss_hits_rank_idx on public.world_boss_hits (cycle, points desc);

-- Niemand kommt direkt an die Tabellen, nur über die Funktionen unten
alter table public.world_boss enable row level security;
alter table public.world_boss_hits enable row level security;
revoke all on public.world_boss, public.world_boss_hits from anon, authenticated;

-- Aktuelle Woche (Start: Montag 14.12.2026, 00:00 UTC)
create or replace function public.ps_wb_cycle() returns integer
language sql stable set search_path = public as $$
  select greatest(1, floor(extract(epoch from now() - timestamptz '2026-12-14 00:00:00+00') / 604800)::integer + 1);
$$;
revoke execute on function public.ps_wb_cycle() from public, anon, authenticated;

-- Lebenspunkte einer Woche: wächst mit der Zahl der Spieler der Vorwoche
create or replace function public.ps_wb_hp(c integer) returns bigint
language sql stable set search_path = public as $$
  select greatest(300000, (select count(*) from public.world_boss_hits where cycle = c - 1) * 80000)::bigint;
$$;
revoke execute on function public.ps_wb_hp(integer) from public, anon, authenticated;

-- Stand einer Woche: Lebenspunkte, Top 10, eigener Beitrag
create or replace function public.world_boss_state(p_player uuid default null, p_cycle integer default null)
returns json
language plpgsql stable security definer
set search_path = public
as $$
declare
  c     integer := coalesce(p_cycle, public.ps_wb_cycle());
  b     public.world_boss;
  mine  public.world_boss_hits;
  rnk   integer;
begin
  if c < 1 or c > public.ps_wb_cycle() then c := public.ps_wb_cycle(); end if;
  select * into b from public.world_boss where cycle = c;
  if p_player is not null then
    select * into mine from public.world_boss_hits where cycle = c and player_id = p_player;
    if found then
      select 1 + count(*)::integer into rnk from public.world_boss_hits where cycle = c and points > mine.points;
    end if;
  end if;
  return json_build_object(
    'cycle', c,
    'current', public.ps_wb_cycle(),
    'max_hp', coalesce(b.max_hp, public.ps_wb_hp(c)),
    'damage', coalesce(b.damage, 0),
    'defeated', b.defeated_at is not null,
    'ends_at', extract(epoch from timestamptz '2026-12-14 00:00:00+00' + make_interval(days => 7 * c)) * 1000,
    'participants', (select count(*) from public.world_boss_hits where cycle = c),
    'top', coalesce((select json_agg(t) from (
              select l.name, h.points from public.world_boss_hits h
              join public.leaderboard l on l.player_id = h.player_id
              where h.cycle = c order by h.points desc, h.last_at limit 10) t), '[]'::json),
    'my_points', coalesce(mine.points, 0),
    'my_rank', rnk
  );
end;
$$;

-- Treffer melden. Der Server rechnet die Punkte selbst aus (Treffer × Stärke aus der Rangliste)
-- und begrenzt: höchstens 12 Treffer pro Sekunde, 400 pro Meldung, 3.000 pro Tag.
create or replace function public.world_boss_hit(p_player uuid, p_secret text, p_hits integer)
returns json
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  r      public.leaderboard;
  c      integer := public.ps_wb_cycle();
  b      public.world_boss;
  h      public.world_boss_hits;
  secs   double precision;
  n      integer;
  per    bigint;
  pts    bigint;
begin
  select * into r from public.leaderboard where player_id = p_player;
  if not found then raise exception 'Unbekannter Spieler'; end if;
  if r.secret_hash <> encode(extensions.digest(coalesce(p_secret, ''), 'sha256'), 'hex') then
    raise exception 'Falscher Schlüssel';
  end if;

  insert into public.world_boss (cycle, max_hp) values (c, public.ps_wb_hp(c)) on conflict do nothing;
  select * into b from public.world_boss where cycle = c for update;
  if b.defeated_at is not null then return public.world_boss_state(p_player, c); end if;

  insert into public.world_boss_hits (cycle, player_id, last_at) values (c, p_player, now() - interval '30 seconds')
    on conflict do nothing;
  select * into h from public.world_boss_hits where cycle = c and player_id = p_player for update;

  secs := extract(epoch from now() - h.last_at);
  if secs < 3 then return public.world_boss_state(p_player, c); end if;
  if h.day <> current_date then h.day_hits := 0; end if;

  n := least(greatest(coalesce(p_hits, 0), 0), ceil(secs * 12)::integer, 400, 3000 - h.day_hits);
  if n <= 0 then return public.world_boss_state(p_player, c); end if;

  per := 1 + floor(r.max_stage / 10);
  pts := least(n * per, b.max_hp - b.damage);

  update public.world_boss_hits set
    points = points + pts, hits = hits + n, day = current_date, day_hits = h.day_hits + n, last_at = now()
  where cycle = c and player_id = p_player;
  update public.world_boss set
    damage = damage + pts,
    defeated_at = case when damage + pts >= max_hp then now() else null end
  where cycle = c;

  return public.world_boss_state(p_player, c);
end;
$$;

revoke execute on function public.world_boss_state(uuid, integer) from public;
revoke execute on function public.world_boss_hit(uuid, text, integer) from public;
grant execute on function public.world_boss_state(uuid, integer) to anon, authenticated;
grant execute on function public.world_boss_hit(uuid, text, integer) to anon, authenticated;
