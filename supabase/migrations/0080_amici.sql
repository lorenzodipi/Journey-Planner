-- 0080 Amici: username unico, ricerca per username esatto, richieste da accettare, inviti ai viaggi solo tra amici (niente più
-- email scritte a mano). Le tabelle nuove non si leggono né si scrivono dall'app: solo con le funzioni qui sotto.
-- Additiva e rilanciabile; nessuna riga esistente cambiata.
-- Gli errori delle funzioni nuove sono codici (username_preso, non_amico…): i testi stanno nell'app (src/lib/amici.ts).

-- ---------- 1. tabelle ----------
create table if not exists public.usernames (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  username   text not null unique,
  updated_at timestamptz not null default now(),
  constraint usernames_forma check (username ~ '^[a-z0-9][a-z0-9._-]{1,18}[a-z0-9]$')
);
-- una riga per coppia, con gli id in ordine: così due persone non possono avere due amicizie
create table if not exists public.amicizie (
  a          uuid not null references auth.users (id) on delete cascade,
  b          uuid not null references auth.users (id) on delete cascade,
  chiesta_da uuid not null,
  stato      text not null default 'in_attesa' check (stato in ('in_attesa', 'accettata', 'rifiutata')),
  creata_il  timestamptz not null default now(),
  risposta_il timestamptz,
  primary key (a, b),
  constraint amicizie_ordine check (a < b),
  constraint amicizie_chi check (chiesta_da in (a, b))
);
create index if not exists amicizie_b_idx on public.amicizie (b);
create table if not exists public.ricerche_amici (
  user_id uuid not null references auth.users (id) on delete cascade,
  giorno  date not null default current_date,
  n       integer not null default 0,
  primary key (user_id, giorno)
);
alter table public.usernames enable row level security;
alter table public.amicizie enable row level security;
alter table public.ricerche_amici enable row level security;
revoke all on table public.usernames, public.amicizie, public.ricerche_amici from public, anon, authenticated;

-- ---------- 2. funzioni interne ----------
-- come si chiama una persona, senza mai l'email: nome del profilo, nome in un viaggio, username
create or replace function public.nome_persona(_u uuid)
returns text language sql stable security definer set search_path = '' as $$
  select left(coalesce(
    (select nullif(btrim(u.raw_user_meta_data ->> 'display_name'), '') from auth.users u where u.id = _u),
    (select nullif(btrim(t.name), '') from public.trip_travelers t where t.user_id = _u and t.deleted_at is null order by t.updated_at desc limit 1),
    (select n.username from public.usernames n where n.user_id = _u),
    'Viaggiatore'), 40)
$$;
create or replace function public.sono_amici(_x uuid, _y uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.amicizie m where m.a = least(_x, _y) and m.b = greatest(_x, _y) and m.stato = 'accettata')
$$;
create or replace function public.username_riservato(_u text)
returns boolean language sql immutable set search_path = '' as $$
  select _u in ('faraway', 'faraway-travel', 'farawaytravel', 'admin', 'amministratore', 'assistenza', 'supporto', 'support', 'privacy', 'sicurezza', 'security', 'staff', 'root')
$$;
-- al massimo 100 username al giorno tra ricerche e richieste, contro chi prova nomi a caso
create or replace function public.conta_ricerca(_u uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare fatte integer;
begin
  insert into public.ricerche_amici as r (user_id, giorno, n) values (_u, current_date, 1)
    on conflict (user_id, giorno) do update set n = r.n + 1 returning n into fatte;
  if fatte > 100 then raise exception 'troppe_ricerche'; end if;
  delete from public.ricerche_amici r where r.user_id = _u and r.giorno < current_date;
end;
$$;
revoke execute on function public.conta_ricerca(uuid) from public, anon, authenticated;
revoke execute on function public.nome_persona(uuid) from public, anon, authenticated;
revoke execute on function public.sono_amici(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.username_riservato(text) from public, anon, authenticated;

-- ---------- 3. username ----------
create or replace function public.mio_username()
returns text language sql stable security definer set search_path = '' as $$
  select n.username from public.usernames n where n.user_id = (select auth.uid())
$$;
create or replace function public.imposta_username(_username text)
returns text language plpgsql security definer set search_path = '' as $$
declare io uuid := (select auth.uid()); u text := lower(btrim(coalesce(_username, '')));
begin
  if io is null then raise exception 'not authenticated'; end if;
  if u !~ '^[a-z0-9][a-z0-9._-]{1,18}[a-z0-9]$' then raise exception 'username_non_valido'; end if;
  if public.username_riservato(u) then raise exception 'username_preso'; end if;
  begin
    insert into public.usernames (user_id, username) values (io, u)
      on conflict (user_id) do update set username = excluded.username, updated_at = now();
  exception when unique_violation then raise exception 'username_preso';
  end;
  return u;
end;
$$;
-- lo username scelto all'iscrizione diventa suo quando conferma l'email (così un'iscrizione mai confermata non occupa nomi).
-- Se nel frattempo è preso l'account nasce lo stesso, senza username: lo sceglie dal Profilo.
create or replace function public.username_da_iscrizione()
returns trigger language plpgsql security definer set search_path = '' as $$
declare u text := lower(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
begin
  if new.email_confirmed_at is null or (tg_op = 'UPDATE' and old.email_confirmed_at is not null) then return new; end if;
  if u ~ '^[a-z0-9][a-z0-9._-]{1,18}[a-z0-9]$' and not public.username_riservato(u) then
    insert into public.usernames (user_id, username) values (new.id, u) on conflict do nothing;
  end if;
  return new;
exception when others then return new; -- mai bloccare la conferma di un account
end;
$$;
revoke execute on function public.username_da_iscrizione() from public, anon, authenticated;
drop trigger if exists username_da_iscrizione on auth.users;
create trigger username_da_iscrizione after insert or update of email_confirmed_at on auth.users
  for each row execute function public.username_da_iscrizione();

-- account eliminato (0072: la riga di Auth resta, anonima): niente username, amicizie né inviti
create or replace function public.amici_di_chi_elimina()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.usernames where user_id = new.id;
    delete from public.amicizie where a = new.id or b = new.id;
    delete from public.ricerche_amici where user_id = new.id;
    delete from public.trip_invites where user_id = new.id;
  end if;
  return new;
end;
$$;

-- ---------- 4. amicizie ----------
create or replace function public.mie_amicizie()
returns table (user_id uuid, nome text, username text, stato text, creata_il timestamptz)
language sql stable security definer set search_path = '' as $$
  select x.altro, public.nome_persona(x.altro), n.username,
         case when x.stato = 'accettata' then 'amico' when x.chiesta_da = (select auth.uid()) then 'inviata' else 'ricevuta' end,
         x.creata_il
  from (select case when m.a = (select auth.uid()) then m.b else m.a end as altro, m.stato, m.chiesta_da, m.creata_il
        from public.amicizie m where (select auth.uid()) in (m.a, m.b) and m.stato <> 'rifiutata') x
  left join public.usernames n on n.user_id = x.altro
  order by 2
$$;

-- solo lo username intero: nessun elenco, nessun suggerimento
create or replace function public.cerca_utente(_username text)
returns table (user_id uuid, nome text, username text, stato text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare io uuid := (select auth.uid()); u text := lower(btrim(coalesce(_username, ''))); 
begin
  if io is null then raise exception 'not authenticated'; end if;
  perform public.conta_ricerca(io);
  return query
    select n.user_id,
           left(coalesce(nullif(btrim(p.raw_user_meta_data ->> 'display_name'), ''), n.username), 40),
           n.username,
           case when n.user_id = io then 'tu'
                when m.stato = 'accettata' then 'amico'
                when m.stato = 'in_attesa' and m.chiesta_da = io then 'inviata'
                when m.stato = 'in_attesa' then 'ricevuta'
                else 'nessuno' end
    from public.usernames n
    join auth.users p on p.id = n.user_id and p.deleted_at is null
    left join public.amicizie m on m.a = least(io, n.user_id) and m.b = greatest(io, n.user_id)
    where n.username = u;
end;
$$;

create or replace function public.chiedi_amicizia(_username text)
returns text language plpgsql security definer set search_path = '' as $$
declare io uuid := (select auth.uid()); lui uuid; m public.amicizie;
begin
  if io is null then raise exception 'not authenticated'; end if;
  perform public.conta_ricerca(io);
  select n.user_id into lui from public.usernames n join auth.users p on p.id = n.user_id and p.deleted_at is null
   where n.username = lower(btrim(coalesce(_username, '')));
  if lui is null then return 'non_trovato'; end if; -- non un errore: annullerebbe il conteggio qui sopra
  if lui = io then raise exception 'sei_tu'; end if;
  select * into m from public.amicizie where a = least(io, lui) and b = greatest(io, lui) for update;
  if found then
    if m.stato = 'accettata' then return 'amico'; end if;
    if m.stato = 'in_attesa' then
      if m.chiesta_da = io then return 'inviata'; end if;
      -- me l'aveva già chiesta: chiederla a mia volta vuol dire accettare
      update public.amicizie set stato = 'accettata', risposta_il = now() where a = m.a and b = m.b;
      return 'amico';
    end if;
    -- rifiutata: chi l'aveva chiesta aspetta 30 giorni, chi ha rifiutato può cambiare idea quando vuole
    if m.chiesta_da = io and m.risposta_il > now() - interval '30 days' then raise exception 'richiesta_rifiutata'; end if;
  end if;
  if (select count(*) from public.amicizie x where x.chiesta_da = io and x.stato = 'in_attesa') >= 50 then raise exception 'troppe_richieste'; end if;
  insert into public.amicizie (a, b, chiesta_da) values (least(io, lui), greatest(io, lui), io)
    on conflict (a, b) do update set chiesta_da = io, stato = 'in_attesa', creata_il = now(), risposta_il = null;
  return 'inviata';
end;
$$;

create or replace function public.rispondi_amicizia(_user uuid, _accetta boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare io uuid := (select auth.uid());
begin
  if _accetta is null then raise exception 'richiesta_non_trovata'; end if;
  update public.amicizie set stato = case when _accetta then 'accettata' else 'rifiutata' end, risposta_il = now()
   where a = least(io, _user) and b = greatest(io, _user) and io in (a, b) and stato = 'in_attesa' and chiesta_da = _user and _user <> io;
  if not found then raise exception 'richiesta_non_trovata'; end if;
end;
$$;

-- toglie un amico, o annulla una richiesta che ho mandato io (una ricevuta si rifiuta)
create or replace function public.togli_amicizia(_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare io uuid := (select auth.uid());
begin
  delete from public.amicizie
   where a = least(io, _user) and b = greatest(io, _user) and io in (a, b) and (stato = 'accettata' or (stato = 'in_attesa' and chiesta_da = io));
  if not found then raise exception 'richiesta_non_trovata'; end if;
end;
$$;

-- ---------- 5. inviti ai viaggi: a un amico, non a un'email ----------
-- l'email dell'amico non passa mai da qui: l'invito porta il suo account e il nome da mostrare
alter table public.trip_invites add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.trip_invites add column if not exists nome text;
alter table public.trip_invites alter column email drop not null;
alter table public.trip_invites drop constraint if exists trip_invites_a_chi;
alter table public.trip_invites add constraint trip_invites_a_chi check ((email is null) <> (user_id is null));
create unique index if not exists trip_invites_open_user_idx on public.trip_invites (trip_id, user_id) where status = 'inviato';
create index if not exists trip_invites_user_idx on public.trip_invites (user_id);
drop trigger if exists amici_di_chi_elimina on auth.users;
create trigger amici_di_chi_elimina after update of deleted_at on auth.users for each row execute function public.amici_di_chi_elimina();
revoke execute on function public.amici_di_chi_elimina() from public, anon, authenticated;

create or replace function public.check_trip_invite()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.email := lower(btrim(new.email));
  if tg_op = 'INSERT' then
    new.status := 'inviato';
    new.invited_by := (select auth.uid());
    new.expires_at := now() + interval '7 days';
    new.responded_at := null;
    if exists (
      select 1 from public.trip_members m join auth.users u on u.id = m.user_id
      where m.trip_id = new.trip_id and (m.user_id = new.user_id or lower(u.email::text) = new.email)
    ) then
      raise exception 'Questa persona è già nel viaggio';
    end if;
    -- gli inviti scaduti non bloccano un nuovo invito
    update public.trip_invites set status = 'scaduto'
     where trip_id = new.trip_id and (email = new.email or user_id = new.user_id) and status = 'inviato' and expires_at < now();
  end if;
  return new;
end;
$$;

-- dall'app non si scrive più un invito a mano (anche dalle versioni già installate): passa da `invita_amici`
create or replace function public.inviti_solo_amici()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then raise exception 'Ora si invitano gli amici: aggiorna l’app'; end if;
  return new;
end;
$$;
revoke execute on function public.inviti_solo_amici() from public, anon, authenticated;
drop trigger if exists aa_solo_amici on public.trip_invites;
create trigger aa_solo_amici before insert on public.trip_invites for each row execute function public.inviti_solo_amici();
create or replace function public.add_traveler_by_email(_trip uuid, _email text, _name text default null, _color text default '#c8402f', _role public.member_role default 'editor')
returns uuid language plpgsql security definer set search_path = '' as $$
begin raise exception 'Ora si invitano gli amici: aggiorna l’app'; end;
$$;
create or replace function public.link_traveler_to_email(_traveler uuid, _email text, _role public.member_role default 'editor')
returns void language plpgsql security definer set search_path = '' as $$
begin raise exception 'Ora si invitano gli amici: aggiorna l’app'; end;
$$;

-- invita uno o più amici con una chiamata sola: o tutti o nessuno
create or replace function public.invita_amici(_trip uuid, _users uuid[], _role public.member_role default 'editor')
returns void language plpgsql security definer set search_path = '' as $$
declare io uuid := (select auth.uid()); lui uuid; r public.member_role := coalesce(_role, 'editor');
begin
  if r not in ('editor', 'viewer') then raise exception 'non_permesso'; end if;
  -- come prima (0049): il creatore invita chi vuole, un partecipante solo visualizzatori
  if not (public.is_trip_owner(_trip) or (r = 'viewer' and public.can_edit_trip(_trip))) then raise exception 'non_permesso'; end if;
  if coalesce(array_length(_users, 1), 0) not between 1 and 50 then raise exception 'nessuno_scelto'; end if;
  for lui in select distinct x from unnest(_users) x loop
    if lui is null or not public.sono_amici(io, lui) then raise exception 'non_amico'; end if;
    if exists (select 1 from public.trip_invites i join auth.users u on u.id = lui
                where i.trip_id = _trip and i.status = 'inviato' and i.expires_at > now() and (i.user_id = lui or i.email = lower(u.email::text))) then
      raise exception 'gia_invitato';
    end if;
    insert into public.trip_invites (trip_id, user_id, nome, role) values (_trip, lui, public.nome_persona(lui), r);
  end loop;
end;
$$;

-- un viaggiatore senza account: chi è già nel viaggio (per esempio io, dopo un ripristino) si collega subito, un amico riceve l'invito
create or replace function public.collega_viaggiatore(_traveler uuid, _user uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare io uuid := (select auth.uid()); t uuid;
begin
  select trip_id into t from public.trip_travelers where id = _traveler and deleted_at is null and user_id is null;
  if t is null or not public.is_trip_owner(t) then raise exception 'non_permesso'; end if;
  if exists (select 1 from public.trip_members where trip_id = t and user_id = _user) then
    if exists (select 1 from public.trip_travelers where trip_id = t and user_id = _user and deleted_at is null) then raise exception 'gia_collegato'; end if;
    -- chi guarda soltanto non diventa viaggiatore da qui: prima lo si rende partecipante
    if not exists (select 1 from public.trip_members where trip_id = t and user_id = _user and role in ('owner', 'editor')) then raise exception 'non_permesso'; end if;
    update public.trip_travelers set user_id = _user where id = _traveler;
    return 'collegato';
  end if;
  if _user is null or not public.sono_amici(io, _user) then raise exception 'non_amico'; end if;
  if exists (select 1 from public.trip_invites i where i.trip_id = t and i.status = 'inviato' and i.expires_at > now() and i.user_id = _user) then raise exception 'gia_invitato'; end if;
  insert into public.trip_invites (trip_id, user_id, nome, role, traveler_id) values (t, _user, public.nome_persona(_user), 'editor', _traveler);
  return 'invitato';
end;
$$;

create or replace function public.my_invites()
returns table (id uuid, trip_id uuid, title text, destination text, start_date date, end_date date, invited_by_name text, expires_at timestamptz, role public.member_role)
language sql stable security definer set search_path = '' as $$
  select i.id, i.trip_id, t.title, t.destination, t.start_date, t.end_date,
         coalesce((select tt.name from public.trip_travelers tt where tt.trip_id = i.trip_id and tt.user_id = i.invited_by and tt.deleted_at is null limit 1),
                  public.nome_persona(i.invited_by)),
         i.expires_at, i.role
  from public.trip_invites i
  join public.trips t on t.id = i.trip_id and t.deleted_at is null
  where (i.user_id = (select auth.uid()) or i.email = public.my_email()) and i.status = 'inviato' and i.expires_at > now()
  order by i.created_at desc
$$;

create or replace function public.respond_invite(_invite uuid, _accept boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  _i public.trip_invites;
  _uid uuid := (select auth.uid());
begin
  select * into _i from public.trip_invites where id = _invite for update;
  if not found or not coalesce(_i.user_id = _uid, _i.email = public.my_email(), false) then raise exception 'Invito non trovato'; end if;
  if _i.status <> 'inviato' then raise exception 'Questo invito non è più valido'; end if;
  if _i.expires_at < now() then raise exception 'Questo invito è scaduto: chiedi di invitarti di nuovo'; end if;
  if not _accept then
    update public.trip_invites set status = 'rifiutato', responded_at = now() where id = _invite;
    return null;
  end if;
  insert into public.trip_members (trip_id, user_id, role) values (_i.trip_id, _uid, coalesce(_i.role, 'editor'))
    on conflict (trip_id, user_id) do nothing;
  if coalesce(_i.role, 'editor') <> 'viewer' then
    -- invito per un viaggiatore già in elenco senza account (0078): la persona prende quello, con le sue spese
    if _i.traveler_id is not null and not exists (select 1 from public.trip_travelers where trip_id = _i.trip_id and user_id = _uid and deleted_at is null) then
      update public.trip_travelers set user_id = _uid where id = _i.traveler_id and trip_id = _i.trip_id and user_id is null and deleted_at is null;
    end if;
    perform public.viaggiatore_per(_i.trip_id, _uid, public.nome_persona(_uid));
  end if;
  update public.trip_invites set status = 'accettato', responded_at = now() where id = _invite;
  return _i.trip_id;
end;
$$;

-- chi c'è nel viaggio: nome e username al posto dell'email (ognuno vede solo la propria)
drop function if exists public.trip_people(uuid);
create function public.trip_people(_trip uuid)
returns table (user_id uuid, email text, role public.member_role, nome text, username text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_trip_member(_trip) then raise exception 'Non sei membro di questo viaggio'; end if;
  return query
    select m.user_id, case when m.user_id = (select auth.uid()) then u.email::text end, m.role,
           case when public.is_trip_participant(_trip) or m.user_id = (select auth.uid()) then public.nome_persona(m.user_id) end,
           case when public.is_trip_participant(_trip) or m.user_id = (select auth.uid()) then n.username end
    from public.trip_members m
    join auth.users u on u.id = m.user_id
    left join public.usernames n on n.user_id = m.user_id
    where m.trip_id = _trip
    order by m.created_at;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['mio_username()', 'imposta_username(text)', 'mie_amicizie()', 'cerca_utente(text)', 'chiedi_amicizia(text)', 'rispondi_amicizia(uuid, boolean)', 'togli_amicizia(uuid)',
    'invita_amici(uuid, uuid[], public.member_role)', 'collega_viaggiatore(uuid, uuid)', 'my_invites()', 'respond_invite(uuid, boolean)', 'trip_people(uuid)', 'add_traveler_by_email(uuid, text, text, text, public.member_role)', 'link_traveler_to_email(uuid, text, public.member_role)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
