-- 0070 — Iscrizioni solo con un codice d'invito (per ora: le iscrizioni non sono ancora aperte a tutti).
-- Il codice è generato qui, a caso: non sta su Git e l'app non può leggerlo. Lo legge solo chi ha accesso al database:
--   select codice from public.codici_invito where attivo;
-- Chi si iscrive dall'app lo scrive nel modulo e arriva qui come `codice_invito` nei dati dell'utente; il controllo è
-- sul server, prima che l'utente esista, quindi non si salta chiamando Supabase direttamente. Il codice non resta
-- salvato nell'utente. Valgono maiuscole o minuscole e spazi ai lati.
-- Non serve il codice: a chi è invitato da Supabase (`invited_at`) o creato già confermato dal pannello.
-- Per aprire le iscrizioni a tutti: update public.codici_invito set attivo = false;  (senza codici attivi non si chiede).
-- Va tenuta accesa «Confirm email» in Supabase: le iscrizioni dall'app nascono non confermate.

create table if not exists public.codici_invito (
  codice text primary key,
  attivo boolean not null default true,
  nota text,
  creato_il timestamptz not null default now()
);
alter table public.codici_invito enable row level security;
revoke all on table public.codici_invito from public, anon, authenticated;

insert into public.codici_invito (codice, nota)
select 'FARAWAY-' || upper(substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 8)), 'primo codice (0070)'
where not exists (select 1 from public.codici_invito);

create or replace function public.controlla_codice_invito()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  scritto text := upper(btrim(coalesce(new.raw_user_meta_data ->> 'codice_invito', '')));
begin
  -- il codice scritto non si tiene nell'utente
  if new.raw_user_meta_data ? 'codice_invito' then
    new.raw_user_meta_data := new.raw_user_meta_data - 'codice_invito';
  end if;
  if new.invited_at is not null or new.email_confirmed_at is not null then
    return new;
  end if;
  if not exists (select 1 from public.codici_invito where attivo) then
    return new;
  end if;
  if scritto = '' or not exists (select 1 from public.codici_invito where attivo and upper(codice) = scritto) then
    raise exception 'codice_invito_non_valido' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.controlla_codice_invito() from public, anon, authenticated;

drop trigger if exists controlla_codice_invito on auth.users;
create trigger controlla_codice_invito
  before insert on auth.users
  for each row execute function public.controlla_codice_invito();
