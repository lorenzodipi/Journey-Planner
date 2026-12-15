-- 0064: Google Maps Platform (luoghi, meteo) tramite la funzione «google».
-- Additiva e rilanciabile: tabelle nuove e colonne nuove, nessun dato toccato.
--
-- Condizioni di Google (Service Specific Terms, Places API B.14.3 e A.3):
--  - il place_id si può tenere senza limiti;
--  - le coordinate di Places al massimo 30 giorni: google_coords_at dice quando sono state lette,
--    la funzione «google» (azione «rinnova», chiamata ogni giorno) le rilegge prima dei 30 giorni
--    e le cancella se non riesce;
--  - nomi e indirizzi di Google non si salvano: li scrive chi usa l'app.

-- Cache delle risposte di Google (meteo, link, dettagli), solo per la funzione (service_role).
create table if not exists public.google_cache (
  key text primary key,
  value jsonb not null,
  expires_at timestamptz not null
);
alter table public.google_cache enable row level security;
revoke all on public.google_cache from anon, authenticated;
grant all on public.google_cache to service_role;
create index if not exists google_cache_expires on public.google_cache (expires_at);

-- Richieste a Google per persona e giorno: limite contro gli abusi, solo per la funzione.
create table if not exists public.google_usage (
  user_id uuid not null,
  day date not null,
  count integer not null default 0,
  primary key (user_id, day)
);
alter table public.google_usage enable row level security;
revoke all on public.google_usage from anon, authenticated;
grant all on public.google_usage to service_role;

-- Conta una richiesta e dice se la persona è ancora sotto il limite del giorno.
create or replace function public.google_conta(_user uuid, _limite integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  insert into google_usage (user_id, day, count) values (_user, current_date, 1)
  on conflict (user_id, day) do update set count = google_usage.count + 1
  returning count into n;
  return n <= _limite;
end $$;
revoke all on function public.google_conta(uuid, integer) from public, anon, authenticated;
grant execute on function public.google_conta(uuid, integer) to service_role;

alter table public.places add column if not exists google_place_id text;
alter table public.places add column if not exists google_coords_at timestamptz;
alter table public.stays add column if not exists google_place_id text;
alter table public.stays add column if not exists google_coords_at timestamptz;

-- Coordinate cambiate a mano (senza toccare google_coords_at): non sono più di Google, non si rinnovano.
create or replace function public.coordinate_proprie()
returns trigger
language plpgsql
as $$
begin
  if new.google_coords_at is not distinct from old.google_coords_at
     and (new.lat is distinct from old.lat or new.lng is distinct from old.lng) then
    new.google_coords_at := null;
  end if;
  return new;
end $$;
drop trigger if exists places_coordinate_proprie on public.places;
create trigger places_coordinate_proprie before update of lat, lng on public.places
  for each row execute function public.coordinate_proprie();
drop trigger if exists stays_coordinate_proprie on public.stays;
create trigger stays_coordinate_proprie before update of lat, lng on public.stays
  for each row execute function public.coordinate_proprie();

create index if not exists places_google_coords on public.places (google_coords_at) where google_place_id is not null;
create index if not exists stays_google_coords on public.stays (google_coords_at) where google_place_id is not null;
