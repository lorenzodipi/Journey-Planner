-- 0077 Chi ha caricato un documento può cambiarlo o eliminarlo, ma se esce dal viaggio (o viene tolto, o elimina l'account)
-- nessuno potrebbe più farlo. Ora il documento passa a un'altra persona del viaggio:
--   1. chi può modificare il viaggio (creatore o editor) e può vedere il documento (tutti, oppure è tra le persone scelte);
--   2. tra questi prima il creatore del viaggio, poi per ordine di ingresso nel viaggio.
-- I documenti «solo io» non passano mai a nessuno (non si apre ad altri un documento privato); quelli «scelti»
-- passano solo a una delle persone scelte. Additiva e rilanciabile: due funzioni e un trigger, nessun dato toccato.

-- Riassegna i documenti del viaggio che hanno perso il proprietario: `_lascia` è la persona che sta uscendo (null = nessuno).
create or replace function public.documenti_riassegna(_trip uuid, _lascia uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  d record;
  nuovo uuid;
  fatti int := 0;
begin
  for d in
    select x.id, x.visibility
    from public.documents x
    where x.trip_id = _trip
      and x.visibility <> 'private'
      and (x.owner_id is null
           or x.owner_id = _lascia
           or not exists (select 1 from public.trip_members m where m.trip_id = x.trip_id and m.user_id = x.owner_id))
  loop
    select m.user_id into nuovo
    from public.trip_members m
    where m.trip_id = _trip
      and m.user_id is distinct from _lascia
      and m.role in ('owner', 'editor')
      and (d.visibility = 'all'
           or exists (select 1 from public.document_access a
                      join public.trip_travelers t on t.id = a.traveler_id
                      where a.document_id = d.id and t.user_id = m.user_id))
    order by (m.role = 'owner') desc, m.created_at asc, m.user_id
    limit 1;
    if nuovo is not null then
      update public.documents set owner_id = nuovo where id = d.id;
      fatti := fatti + 1;
    end if;
  end loop;
  return fatti;
end;
$$;
revoke execute on function public.documenti_riassegna(uuid, uuid) from public, anon, authenticated;

create or replace function public.documenti_chi_esce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.documenti_riassegna(old.trip_id, old.user_id);
  return old;
end;
$$;
revoke execute on function public.documenti_chi_esce() from public, anon, authenticated;

drop trigger if exists trip_members_documenti_chi_esce on public.trip_members;
create trigger trip_members_documenti_chi_esce after delete on public.trip_members
  for each row execute function public.documenti_chi_esce();
