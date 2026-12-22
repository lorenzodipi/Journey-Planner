-- 0079 Togliere una persona dal viaggio (solo chi lo ha creato). Prima la persona spariva dai viaggiatori: nelle spese e nei
-- rimborsi restava «—» e le voci divise tra tutti si ridividevano senza di lei. Ora:
--   1. con dei conti aperti il server si ferma, a meno che il creatore scelga «Togli comunque» (`_comunque`);
--   2. chi ha spese, rimborsi o voci del viaggio perde l'accesso ma resta in elenco («Ha lasciato il viaggio», `left_at`);
--   3. chi non ha lasciato niente sparisce come prima (`deleted_at`).
-- Si passa solo da questa funzione: né i membri né i viaggiatori si tolgono più con una chiamata diretta.
-- Additiva e rilanciabile; nessun dato toccato.

-- La persona compare da qualche parte (spese, rimborsi, voci del viaggio)?
create or replace function public.viaggiatore_ha_tracce(_trip uuid, _tv uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.settlements s where s.trip_id = _trip and _tv in (s.from_traveler, s.to_traveler))
      or exists (select 1 from public.expenses e where e.trip_id = _trip and (
           e.paid_by = _tv
           or exists (select 1 from public.expense_payers p where p.expense_id = e.id and p.traveler_id = _tv)
           or exists (select 1 from public.expense_shares x where x.expense_id = e.id and x.traveler_id = _tv)
           or not exists (select 1 from public.expense_shares x where x.expense_id = e.id)))
      -- costi delle voci: suoi, oppure divisi tra tutti (nessuna persona scelta)
      or exists (select 1 from public.trip_costs c where c.trip_id = _trip and c.data::text like '%' || _tv::text || '%')
      or exists (select 1 from public.trip_costs c
                 join (select 'stay' as kind, s.id, s.for_travelers as per from public.stays s where s.trip_id = _trip
                       union all select 'flight', f.id, f.for_travelers from public.flights f where f.trip_id = _trip
                       union all select 'transport', t.id, t.for_travelers from public.transports t where t.trip_id = _trip) v
                   on v.kind = c.kind and v.id = c.ref_id
                 where coalesce(cardinality(v.per), 0) = 0 and coalesce(c.data ->> 'total_cost', c.data ->> 'cost') is not null)
      or exists (select 1 from public.bookings b where b.trip_id = _trip
                 and ((b.cost is not null and coalesce(cardinality(b.for_travelers), 0) = 0) or to_jsonb(b)::text like '%' || _tv::text || '%'))
      -- passeggeri, camere e partecipanti scelti per nome
      or exists (select 1 from public.stays s where s.trip_id = _trip and to_jsonb(s)::text like '%' || _tv::text || '%')
      or exists (select 1 from public.flights f where f.trip_id = _trip and to_jsonb(f)::text like '%' || _tv::text || '%')
      or exists (select 1 from public.transports t where t.trip_id = _trip and to_jsonb(t)::text like '%' || _tv::text || '%')
$$;
revoke execute on function public.viaggiatore_ha_tracce(uuid, uuid) from public, anon, authenticated;

create or replace function public.togli_viaggiatore(_trip uuid, _traveler uuid, _comunque boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
declare
  io uuid := auth.uid();
  p public.trip_travelers;
  tracce boolean;
begin
  if io is null then raise exception 'non_autenticato' using errcode = '28000'; end if;
  if not public.is_trip_owner(_trip) then raise exception 'Solo chi ha creato il viaggio può togliere le altre persone'; end if;
  select * into p from public.trip_travelers where id = _traveler and trip_id = _trip and deleted_at is null for update;
  if not found then raise exception 'Questa persona non è nel viaggio'; end if;
  if p.user_id is not null and (p.user_id = io or exists (select 1 from public.trip_members m where m.trip_id = _trip and m.user_id = p.user_id and m.role = 'owner')) then
    raise exception 'Chi ha creato il viaggio non si può togliere';
  end if;
  tracce := public.viaggiatore_ha_tracce(_trip, _traveler);
  if p.left_at is not null and p.user_id is null then
    if tracce then raise exception 'Questa persona ha spese o rimborsi nel viaggio: resta in elenco'; end if;
  elsif not coalesce(_comunque, false) and (
       exists (select 1 from public.settlements s where s.trip_id = _trip and s.status = 'in_attesa' and _traveler in (s.from_traveler, s.to_traveler))
       or abs(public.saldo_viaggiatore(_trip, _traveler)) > 0.5) then
    raise exception 'Questa persona ha ancora dei conti aperti';
  end if;
  if p.user_id is not null then
    -- i suoi documenti e le sue spese passano a chi resta (trigger della 0077 e della 0078)
    delete from public.trip_members where trip_id = _trip and user_id = p.user_id;
  end if;
  if tracce then
    update public.trip_travelers set user_id = null, left_at = coalesce(left_at, now()) where id = _traveler;
    return 'uscito';
  end if;
  update public.trip_travelers set user_id = null, deleted_at = now() where id = _traveler;
  return 'tolto';
end;
$$;
revoke execute on function public.togli_viaggiatore(uuid, uuid, boolean) from public, anon;
grant execute on function public.togli_viaggiatore(uuid, uuid, boolean) to authenticated;

-- Con una chiamata diretta si toglie solo un visualizzatore (creatore e partecipanti, come prima)
drop policy if exists trip_members_delete on public.trip_members;
create policy trip_members_delete on public.trip_members for delete to authenticated using (
  role = 'viewer' and (public.is_trip_owner(trip_id) or public.can_edit_trip(trip_id))
);

-- come la 0078, ma dall'app nessuno toglie più un viaggiatore a mano: si passa da `togli_viaggiatore`
create or replace function public.check_traveler_account()
returns trigger language plpgsql set search_path = '' as $$
declare io uuid := (select auth.uid());
begin
  if current_user not in ('authenticated', 'anon') then
    if tg_op = 'UPDATE' then
      if old.user_id is not null and new.user_id is null then new.left_at := now();
      elsif new.user_id is not null then new.left_at := null; end if;
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    -- dall'app si crea solo il proprio viaggiatore; gli altri entrano con un invito
    if new.user_id is distinct from io then raise exception 'Le altre persone entrano nel viaggio con un invito'; end if;
    if not public.can_edit_trip(new.trip_id) then raise exception 'La persona non è membro del viaggio: invitala con la sua email'; end if;
    new.left_at := null;
    return new;
  end if;
  if new.user_id is distinct from old.user_id or new.trip_id is distinct from old.trip_id or new.id is distinct from old.id or new.left_at is distinct from old.left_at then
    raise exception 'L''account di un viaggiatore non si può cambiare';
  end if;
  if not public.is_trip_owner(old.trip_id) and old.user_id is distinct from io then
    raise exception 'Solo chi ha creato il viaggio può modificare gli altri viaggiatori';
  end if;
  if new.deleted_at is distinct from old.deleted_at then
    raise exception 'Le persone si tolgono solo da Viaggiatori';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_traveler_account() from public, anon, authenticated;
