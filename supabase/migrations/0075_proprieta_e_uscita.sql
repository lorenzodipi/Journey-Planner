-- 0075 · Passare la proprietà del viaggio e uscire dal viaggio.
-- Additiva e rilanciabile: solo due funzioni nuove, nessun dato e nessuna policy toccati (niente da salvare nello schema backup).

-- 1) Il creatore passa la proprietà a un altro partecipante (non a un visualizzatore): lui diventa partecipante, l'altro creatore.
create or replace function public.trasferisci_proprieta(_trip uuid, _user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare io uuid := auth.uid();
begin
  if io is null then
    raise exception 'non_autenticato' using errcode = '28000';
  end if;
  if not public.is_trip_owner(_trip) then
    raise exception 'Solo chi ha creato il viaggio può passare la proprietà';
  end if;
  if _user is null or _user = io then
    raise exception 'Scegli un''altra persona';
  end if;
  if not exists (select 1 from public.trip_members where trip_id = _trip and user_id = _user and role = 'editor') then
    raise exception 'La proprietà si passa solo a un partecipante del viaggio';
  end if;
  update public.trip_members set role = 'owner' where trip_id = _trip and user_id = _user;
  update public.trip_members set role = 'editor' where trip_id = _trip and user_id = io;
  update public.trips set owner_id = _user where id = _trip;
end;
$$;

-- 2) Chi fa parte del viaggio può uscirne; il creatore prima passa la proprietà.
--    Il suo nome resta tra i viaggiatori senza account (le spese già divise restano nei conti), come in elimina_account.
create or replace function public.esci_dal_viaggio(_trip uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  io uuid := auth.uid();
  mio public.member_role;
begin
  if io is null then
    raise exception 'non_autenticato' using errcode = '28000';
  end if;
  select role into mio from public.trip_members where trip_id = _trip and user_id = io;
  if mio is null then
    raise exception 'Non fai parte di questo viaggio';
  end if;
  if mio = 'owner' then
    raise exception 'Prima passa la proprietà a un altro partecipante';
  end if;
  delete from public.trip_members where trip_id = _trip and user_id = io;
  update public.trip_travelers set user_id = null where trip_id = _trip and user_id = io;
end;
$$;

revoke execute on function public.trasferisci_proprieta(uuid, uuid) from public, anon;
revoke execute on function public.esci_dal_viaggio(uuid) from public, anon;
grant execute on function public.trasferisci_proprieta(uuid, uuid) to authenticated;
grant execute on function public.esci_dal_viaggio(uuid) to authenticated;
