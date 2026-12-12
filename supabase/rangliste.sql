-- =========================================================
-- PIXEL SLAY – Online-Rangliste (Supabase)
-- Einmal im Supabase-Dashboard unter "SQL Editor" ausführen.
-- Die Tabelle ist für das Spiel nicht direkt lesbar/schreibbar;
-- alles läuft über die drei Funktionen unten, die Werte prüfen.
-- =========================================================

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.leaderboard (
  player_id   uuid primary key,
  secret_hash text not null,                       -- Geheimnis des Spielers (nur als Hash)
  name        text not null,
  max_stage   integer not null default 1,
  dps         double precision not null default 0,
  prestige    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Zeilensicherheit an, ohne Regeln: niemand kommt direkt an die Tabelle
alter table public.leaderboard enable row level security;
create index if not exists leaderboard_rank_idx on public.leaderboard (max_stage desc, dps desc);

-- Punkte melden (neuer Spieler oder Update). Unplausible Sprünge werden gekappt.
create or replace function public.submit_score(
  p_player uuid, p_secret text, p_name text,
  p_stage integer, p_dps double precision, p_prestige integer
) returns void
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  r      public.leaderboard;
  h      text := encode(extensions.digest(coalesce(p_secret, ''), 'sha256'), 'hex');
  n      text := trim(left(regexp_replace(coalesce(p_name, ''), '[^[:alnum:] _.!?ÄÖÜäöüß-]', '', 'g'), 16));
  secs   double precision;
  stage  integer;
  prest  integer;
begin
  if char_length(n) < 2 then raise exception 'Name zu kurz'; end if;
  if char_length(coalesce(p_secret, '')) < 20 then raise exception 'Ungültiger Schlüssel'; end if;
  if p_stage is null or p_stage < 1 or p_dps is null or p_dps < 0 or p_prestige is null or p_prestige < 0 then
    raise exception 'Ungültige Werte';
  end if;

  select * into r from public.leaderboard where player_id = p_player;

  if not found then
    insert into public.leaderboard (player_id, secret_hash, name, max_stage, dps, prestige)
    values (p_player, h, n, least(p_stage, 1000), least(p_dps, 1e60), least(p_prestige, 100));
    return;
  end if;

  if r.secret_hash <> h then raise exception 'Falscher Schlüssel'; end if;

  secs := extract(epoch from now() - r.updated_at);
  if secs < 10 then return; end if;                -- höchstens alle 10 Sekunden

  -- großzügige Obergrenzen: höchstens 1 Stufe pro 4 Sekunden, 1 Sternenkern pro Minute
  stage := least(p_stage, r.max_stage + 5 + floor(secs / 4)::integer);
  prest := least(p_prestige, r.prestige + 1 + floor(secs / 60)::integer);

  update public.leaderboard set
    name       = n,
    max_stage  = greatest(r.max_stage, stage),
    dps        = least(p_dps, 1e60),
    prestige   = greatest(r.prestige, prest),
    updated_at = now()
  where player_id = p_player;
end;
$$;

-- Die besten Spieler (ohne geheime Spalten)
create or replace function public.get_top(p_limit integer default 50)
returns table (name text, max_stage integer, dps double precision, prestige integer)
language sql stable security definer
set search_path = public
as $$
  select name, max_stage, dps, prestige
  from public.leaderboard
  order by max_stage desc, dps desc, created_at
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

-- Eigener Platz in der Rangliste
create or replace function public.get_rank(p_player uuid)
returns integer
language sql stable security definer
set search_path = public
as $$
  select 1 + count(*)::integer
  from public.leaderboard o, public.leaderboard me
  where me.player_id = p_player
    and (o.max_stage > me.max_stage or (o.max_stage = me.max_stage and o.dps > me.dps));
$$;

grant execute on function public.submit_score(uuid, text, text, integer, double precision, integer) to anon, authenticated;
grant execute on function public.get_top(integer) to anon, authenticated;
grant execute on function public.get_rank(uuid) to anon, authenticated;
