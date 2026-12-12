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
  updated_at  timestamptz not null default now(),
  origin_hash text                                 -- Hash der IP (nur für Anmelde-Limit, nie lesbar)
);
alter table public.leaderboard add column if not exists origin_hash text;
create index if not exists leaderboard_origin_idx on public.leaderboard (origin_hash, created_at);

-- Zeilensicherheit an, ohne Regeln: niemand kommt direkt an die Tabelle
alter table public.leaderboard enable row level security;
revoke all on public.leaderboard from anon, authenticated;   -- auch kein TRUNCATE o. Ä.
create index if not exists leaderboard_name_lower_idx on public.leaderboard (lower(name));
create index if not exists leaderboard_rank_idx on public.leaderboard (max_stage desc, dps desc);

-- Namensfilter (Deutsch/Englisch), gleiche Liste wie im Spiel
create or replace function public.ps_simplify(t text) returns text
language sql immutable set search_path = public as $f$
  select regexp_replace(regexp_replace(translate(
    replace(replace(replace(replace(lower(coalesce(t, '')), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'),
    '0@41!35$7', 'oaaiiesst'), '[^a-z ]', '', 'g'), '(.)\1+', '\1', 'g');
$f$;
create or replace function public.ps_name_bad(t text) returns boolean
language sql immutable set search_path = public as $f$
  with s as (select public.ps_simplify(t) as simple),
       j as (select simple, replace(simple, ' ', '') as joined from s)
  select exists (select 1 from j, unnest(array['arschloch','arschgeige','arschgesicht','wichser','wixer','wichs','hurensohn',
      'hurenkind','fotze','schlampe','missgeburt','mistgeburt','spast','schwuchtel','nutte','fick','bastard','drecksau',
      'kanake','neger','nigger','nigga','scheisse','scheiss','kacke','pisser','spacko','behindert','vollidiot','hitler','nazi',
      'siegheil','fuck','shit','bitch','cunt','whore','slut','fagot','retard','asshole','dickhead','motherf','pussy','penis',
      'vagina','porn','dildo','wanker','twat','bollocks']) w where position(public.ps_simplify(w) in j.joined) > 0)
  or exists (select 1 from j, unnest(string_to_array(j.simple, ' ') || j.joined) x
      where x = any (select public.ps_simplify(w) from unnest(array['arsch','hure','sau','depp','idiot','opfer','mongo',
        'penner','dick','cock','ass','fag','kkk','sex']) w));
$f$;
revoke execute on function public.ps_simplify(text) from public, anon, authenticated;
revoke execute on function public.ps_name_bad(text) from public, anon, authenticated;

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
  n      text := left(trim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[^[:alnum:] _.!?ÄÖÜäöüß-]', '', 'g'), '\s+', ' ', 'g')), 16);
  secs   double precision;
  stage  integer;
  prest  integer;
  ip     text;
  ohash  text;
  maxdps double precision;
begin
  if char_length(coalesce(p_secret, '')) < 20 then raise exception 'Ungültiger Schlüssel'; end if;
  if p_stage is null or p_stage < 1 or p_dps is null or p_dps < 0 or p_prestige is null or p_prestige < 0 then
    raise exception 'Ungültige Werte';
  end if;

  select * into r from public.leaderboard where player_id = p_player;

  if not found then
    -- Name nur beim Anlegen prüfen; danach ist er fest
    if char_length(n) < 2 then raise exception 'Name zu kurz'; end if;
    if public.ps_name_bad(p_name) or public.ps_name_bad(n) then raise exception 'Name nicht erlaubt'; end if;
    -- Jeder Name nur einmal (Groß-/Kleinschreibung egal); Sperre verhindert gleichzeitige Doppel-Anmeldung
    perform pg_advisory_xact_lock(hashtext('pixel-slay-name:' || lower(n)));
    if exists (select 1 from public.leaderboard where lower(name) = lower(n)) then
      raise exception 'Name schon vergeben';
    end if;
    -- Neue Spieler: höchstens 5 pro Internetanschluss und Tag (gegen Massen-Fake-Einträge)
    -- cf-connecting-ip setzt Cloudflare selbst (nicht fälschbar); x-forwarded-for nur als Ersatz
    ip := split_part(coalesce(current_setting('request.headers', true)::json ->> 'cf-connecting-ip',
                              current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1);
    ohash := encode(extensions.digest('pixel-slay:' || trim(ip), 'sha256'), 'hex');
    if trim(ip) <> '' and (select count(*) from public.leaderboard
        where origin_hash = ohash and created_at > now() - interval '1 day') >= 5 then
      raise exception 'Zu viele neue Spieler von diesem Anschluss';
    end if;
    -- Start-Werte begrenzen: wer neu einsteigt, steigt von hier aus mit der Zeit weiter auf
    stage := least(p_stage, 50);
    insert into public.leaderboard (player_id, secret_hash, name, max_stage, dps, prestige, origin_hash)
    values (p_player, h, n, stage, least(p_dps, 12 * power(1.35, least(stage, 2000) - 1) * 1000), least(p_prestige, 2), ohash);
    return;
  end if;

  if r.secret_hash <> h then raise exception 'Falscher Schlüssel'; end if;

  secs := extract(epoch from now() - r.updated_at);
  if secs < 10 then return; end if;                -- höchstens alle 10 Sekunden

  -- großzügige Obergrenzen: höchstens 1 Stufe pro 4 Sekunden, 1 Sternenkern pro Minute
  stage := least(p_stage, r.max_stage + 5 + floor(secs / 4)::integer);
  prest := least(p_prestige, r.prestige + 1 + floor(secs / 60)::integer);

  stage := greatest(r.max_stage, stage);
  -- Schaden pro Sekunde muss zur Stufe passen (höchstens 1000 Gegnerleben pro Sekunde)
  maxdps := 12 * power(1.35, least(stage, 2000) - 1) * 1000;

  -- Der Name ist fest: Updates ändern ihn nicht
  update public.leaderboard set
    max_stage  = stage,
    dps        = least(p_dps, maxdps),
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
    and (o.max_stage > me.max_stage or (o.max_stage = me.max_stage and o.dps > me.dps))
  having exists (select 1 from public.leaderboard where player_id = p_player);   -- unbekannt -> null
$$;

-- Nur die Spiel-Rollen dürfen die Funktionen aufrufen
revoke execute on function public.submit_score(uuid, text, text, integer, double precision, integer) from public;
revoke execute on function public.get_top(integer) from public;
revoke execute on function public.get_rank(uuid) from public;

grant execute on function public.submit_score(uuid, text, text, integer, double precision, integer) to anon, authenticated;
grant execute on function public.get_top(integer) to anon, authenticated;
grant execute on function public.get_rank(uuid) to anon, authenticated;
