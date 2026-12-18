-- Eliminazione dell'account (richiesta dall'utente, art. 17 GDPR): logica e anonimizzante.
-- La riga di Auth resta (serve a non rompere i riferimenti dei viaggi condivisi) ma senza nulla di personale:
-- email sostituita, nome e metadati tolti, password e accessi tolti, account disattivato.
-- Additiva e rilanciabile: solo funzioni nuove, nessun dato toccato finché non le chiama un utente.

-- 1. File da togliere dallo Storage PRIMA dell'eliminazione (l'app li cancella con la sessione ancora valida):
--    tutti i file dei viaggi in cui l'utente è l'unico partecipante, più i suoi documenti non condivisi negli altri viaggi.
create or replace function public.account_file_da_togliere()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  with io as (select auth.uid() as uid),
  soli as (
    select m.trip_id
    from public.trip_members m, io
    where m.user_id = io.uid
      and not exists (select 1 from public.trip_members x where x.trip_id = m.trip_id and x.user_id <> io.uid)
  ),
  percorsi as (
    select d.file_path as p from public.documents d where d.trip_id in (select trip_id from soli)
    union select d.file_path from public.documents d, io where d.owner_id = io.uid and d.visibility <> 'all'
    union select f.file_path from public.expense_files f where f.trip_id in (select trip_id from soli)
    union select b.file_path from public.bookings b where b.trip_id in (select trip_id from soli)
    union select k.file_path from public.ticket_codes k where k.trip_id in (select trip_id from soli)
  )
  select coalesce(array_agg(p), '{}') from percorsi where p is not null and p <> ''
$$;

-- 2. L'eliminazione vera e propria.
create or replace function public.elimina_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  io uuid := auth.uid();
  vecchia_email text;
  t record;
  nuovo uuid;
begin
  if io is null then
    raise exception 'non_autenticato' using errcode = '28000';
  end if;
  select lower(email) into vecchia_email from auth.users where id = io;

  for t in select distinct m.trip_id from public.trip_members m where m.user_id = io loop
    select m.user_id into nuovo
    from public.trip_members m
    where m.trip_id = t.trip_id and m.user_id <> io
    order by (m.role in ('owner', 'editor')) desc, m.created_at asc, m.user_id
    limit 1;

    if nuovo is null then
      -- viaggio solo suo: si cancella (i file sono già stati tolti dall'app)
      delete from public.trips where id = t.trip_id;
    else
      -- viaggio condiviso: se non resta nessun altro amministratore, passa al primo entrato (di preferenza chi può modificare)
      if not exists (select 1 from public.trip_members m where m.trip_id = t.trip_id and m.user_id <> io and m.role = 'owner') then
        update public.trip_members set role = 'owner' where trip_id = t.trip_id and user_id = nuovo;
      end if;
      update public.trips tr
         set owner_id = (select m.user_id from public.trip_members m where m.trip_id = t.trip_id and m.user_id <> io and m.role = 'owner' order by m.created_at, m.user_id limit 1)
       where tr.id = t.trip_id and tr.owner_id = io;
      delete from public.trip_members where trip_id = t.trip_id and user_id = io;
      -- il suo nome resta come viaggiatore senza account (serve agli altri per le spese)
      update public.trip_travelers set user_id = null where trip_id = t.trip_id and user_id = io;
    end if;
  end loop;

  -- viaggi in cui risultava solo come creatore ma non era più membro: nessuno deve restare legato all'account
  update public.trip_travelers set user_id = null where user_id = io;

  -- dati solo suoi
  delete from public.documents where owner_id = io and visibility <> 'all';
  update public.documents set owner_id = null where owner_id = io;
  delete from public.checklist_items where owner_id = io;
  delete from public.user_place_categories where user_id = io;
  delete from public.place_prefs where user_id = io;
  delete from public.settlement_seen where user_id = io;
  delete from public.premium where user_id = io;
  if vecchia_email is not null then
    delete from public.trip_invites where lower(email) = vecchia_email;
  end if;

  -- anonimizzazione e disattivazione dell'account
  delete from auth.identities where user_id = io;
  delete from auth.sessions where user_id = io;
  delete from auth.one_time_tokens where user_id = io;
  delete from auth.mfa_factors where user_id = io;
  update auth.users
     set email = 'eliminato-' || io::text || '@account-eliminato.invalid',
         encrypted_password = null,
         phone = null,
         raw_user_meta_data = jsonb_build_object('account_eliminato', true),
         raw_app_meta_data = '{}'::jsonb,
         banned_until = 'infinity',
         deleted_at = now(),
         updated_at = now()
   where id = io;
end;
$$;

revoke execute on function public.account_file_da_togliere() from public, anon;
revoke execute on function public.elimina_account() from public, anon;
grant execute on function public.account_file_da_togliere() to authenticated;
grant execute on function public.elimina_account() to authenticated;
