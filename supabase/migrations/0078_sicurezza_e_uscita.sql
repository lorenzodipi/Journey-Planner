-- 0078 Sicurezza: il server rifiuta da solo ciò che l'app non permette (anche con chiamate scritte a mano), e uscita dal
-- viaggio solo con i conti chiusi. Rilanciabile; nessuna riga di dati cambiata (solo la colonna nuova `left_at`, vuota).
-- Nelle funzioni dei trigger senza SECURITY DEFINER `current_user` è chi chiama: 'authenticated' = l'app; le funzioni
-- del database (inviti, uscita, passaggio di proprietà) girano come proprietario e passano.

-- ---------- 1. viaggiatori: nessuno prende il posto di un altro ----------
alter table public.trip_travelers add column if not exists left_at timestamptz;
comment on column public.trip_travelers.left_at is 'Quando la persona ha lasciato il viaggio (l''account si è scollegato). Il suo budget resta privato.';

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
  if new.deleted_at is distinct from old.deleted_at and (old.user_id is not distinct from io or not public.is_trip_owner(old.trip_id)) then
    raise exception 'Solo chi ha creato il viaggio può togliere le altre persone';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_traveler_account() from public, anon, authenticated;

-- ---------- 2. viaggio: proprietario, archivio ed eliminazione ----------
create or replace function public.proteggi_viaggio()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.owner_id is distinct from old.owner_id or new.id is distinct from old.id then
    raise exception 'La proprietà si passa solo da Viaggiatori';
  end if;
  if (new.deleted_at is distinct from old.deleted_at or new.archived_at is distinct from old.archived_at) and not public.is_trip_owner(old.id) then
    raise exception 'Solo chi ha creato il viaggio può eliminarlo o archiviarlo';
  end if;
  return new;
end;
$$;
revoke execute on function public.proteggi_viaggio() from public, anon, authenticated;
drop trigger if exists aa_proteggi_viaggio on public.trips;
create trigger aa_proteggi_viaggio before update on public.trips for each row execute function public.proteggi_viaggio();

-- ---------- 3. membri: si entra solo con un invito accettato ----------
drop policy if exists trip_members_insert on public.trip_members;
drop policy if exists trip_members_update on public.trip_members;
revoke insert, update on public.trip_members from authenticated, anon;
revoke execute on function public.add_member_by_email(uuid, text, public.member_role) from public, anon, authenticated;

alter table public.trip_invites add column if not exists traveler_id uuid references public.trip_travelers(id) on delete set null;

create or replace function public.controlla_viaggiatore_invito()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.traveler_id is not null and (new.role = 'viewer' or not public.is_trip_owner(new.trip_id) or not exists (
    select 1 from public.trip_travelers t where t.id = new.traveler_id and t.trip_id = new.trip_id and t.user_id is null and t.deleted_at is null)) then
    raise exception 'Questo viaggiatore non si può collegare';
  end if;
  return new;
end;
$$;
revoke execute on function public.controlla_viaggiatore_invito() from public, anon, authenticated;
drop trigger if exists trip_invites_viaggiatore on public.trip_invites;
create trigger trip_invites_viaggiatore before insert on public.trip_invites for each row execute function public.controlla_viaggiatore_invito();

-- le due funzioni che aggiungevano subito (anche per le versioni già installate) ora mandano un invito: serve il consenso
-- della persona, e la risposta è la stessa anche se quell'email non ha un account
create or replace function public.add_traveler_by_email(_trip uuid, _email text, _name text default null, _color text default '#c8402f', _role public.member_role default 'editor')
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_trip_owner(_trip) then raise exception 'Solo il proprietario del viaggio può aggiungere persone'; end if;
  insert into public.trip_invites (trip_id, email, role) values (_trip, lower(btrim(_email)), case when _role = 'viewer' then 'viewer' else 'editor' end::public.member_role);
  return null;
end;
$$;
create or replace function public.link_traveler_to_email(_traveler uuid, _email text, _role public.member_role default 'editor')
returns void language plpgsql security definer set search_path = '' as $$
declare _trip uuid; _uid uuid;
begin
  select trip_id into _trip from public.trip_travelers where id = _traveler and deleted_at is null and user_id is null;
  if _trip is null or not public.is_trip_owner(_trip) then raise exception 'Solo il proprietario del viaggio può collegare un account'; end if;
  -- chi è già nel viaggio (per esempio io, dopo un ripristino da file) si collega subito; gli altri con un invito
  select m.user_id into _uid from public.trip_members m join auth.users u on u.id = m.user_id where m.trip_id = _trip and lower(u.email) = lower(btrim(_email));
  if _uid is not null then
    if exists (select 1 from public.trip_travelers where trip_id = _trip and user_id = _uid and deleted_at is null) then
      raise exception 'Questo account è già collegato a un altro viaggiatore';
    end if;
    update public.trip_travelers set user_id = _uid where id = _traveler;
    return;
  end if;
  insert into public.trip_invites (trip_id, email, role, traveler_id) values (_trip, lower(btrim(_email)), 'editor', _traveler);
end;
$$;

create or replace function public.respond_invite(_invite uuid, _accept boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  _i public.trip_invites;
  _uid uuid := (select auth.uid());
begin
  select * into _i from public.trip_invites where id = _invite for update;
  if not found or _i.email is distinct from public.my_email() then raise exception 'Invito non trovato'; end if;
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
    perform public.viaggiatore_per(_i.trip_id, _uid, split_part(_i.email, '@', 1));
  end if;
  update public.trip_invites set status = 'accettato', responded_at = now() where id = _invite;
  return _i.trip_id;
end;
$$;

-- ---------- 4. niente eliminazioni definitive: l'app usa solo il cestino ----------
drop policy if exists trip_travelers_delete on public.trip_travelers;
do $$
declare t text;
begin
  foreach t in array array['trip_travelers','days','day_items','places','categories','stays','transports','flights','bookings','expenses','budget_items','expense_categories','checklist_items'] loop
    execute format('revoke delete on public.%I from authenticated, anon', t);
  end loop;
end $$;
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;

-- ---------- 5. chi firma una spesa, un rimborso, una ricevuta è chi la scrive ----------
create or replace function public.firma_autore()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then new.created_by := (select auth.uid()); else new.created_by := old.created_by; end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.firma_autore() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['expenses','settlements','expense_files'] loop
    execute format('drop trigger if exists aa_firma_autore on public.%I', t);
    execute format('create trigger aa_firma_autore before insert or update on public.%I for each row execute function public.firma_autore()', t);
  end loop;
end $$;

-- ---------- 6. chi non è più nel viaggio non decide più rimborsi ----------
create or replace function public.is_traveler_user(_traveler uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trip_travelers t join public.trip_members m on m.trip_id = t.trip_id and m.user_id = t.user_id
    where t.id = _traveler and t.user_id = (select auth.uid()) and m.role in ('owner', 'editor'))
$$;
create or replace function public.cancel_settlement(_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.settlements;
begin
  select * into r from public.settlements where id = _id for update;
  if not found or not public.is_trip_participant(r.trip_id) or not (public.is_traveler_user(r.from_traveler) or r.created_by = (select auth.uid())) then
    raise exception 'Rimborso non trovato' using errcode = 'P0001';
  end if;
  if r.status = 'annullato' then return; end if;
  if r.status = 'in_attesa' and public.is_traveler_user(r.from_traveler) then
    update public.settlements set status = 'annullato', decided_by = (select auth.uid()), decided_at = now() where id = _id;
  elsif r.status = 'confermato' and r.created_by = (select auth.uid()) then
    update public.settlements set status = 'annullato', decided_by = (select auth.uid()), decided_at = now()
     where status = 'confermato' and (id = _id or (r.group_id is not null and group_id = r.group_id));
  else
    raise exception 'Il rimborso è già stato %', replace(r.status, '_', ' ') using errcode = 'P0001';
  end if;
end
$$;

-- il budget di chi è uscito resta privato (prima, senza account, lo leggevano tutti)
create or replace function public.can_see_traveler_budget(_traveler uuid, _trip uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_trip_participant(_trip) and exists (
    select 1 from public.trip_travelers t
    where t.id = _traveler and t.trip_id = _trip and t.deleted_at is null
      and (t.user_id = (select auth.uid()) or (t.user_id is null and t.left_at is null and public.can_edit_trip(_trip))));
$$;

-- ---------- 7. file dei documenti: senza la riga del documento non li legge nessuno, tranne chi li ha caricati ----------
create or replace function public.can_read_file(_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.documents d where d.file_path = _name)
      then exists (select 1 from public.documents d where d.file_path = _name and public.can_see_document(d.id))
    when (storage.foldername(_name))[2] = 'doc' then false
    else public.is_trip_participant(((storage.foldername(_name))[1])::uuid)
      or (public.is_trip_member(((storage.foldername(_name))[1])::uuid) and exists (select 1 from public.ticket_codes c where c.file_path = _name))
  end
$$;
drop policy if exists bookings_files_select on storage.objects;
create policy bookings_files_select on storage.objects for select to authenticated using (
  bucket_id = 'bookings' and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and (public.can_read_file(name) or (owner_id = (select auth.uid())::text and public.is_trip_participant(((storage.foldername(name))[1])::uuid))));

-- ---------- 8. importi, valute, testi, link e percorsi dei file ----------
create or replace function public.importo_ok(_v numeric, _anche_zero boolean default true)
returns boolean language sql immutable set search_path = '' as $$
  select _v is null or (_v <> 'NaN'::numeric and _v < 1e12 and (_v > 0 or (_anche_zero and _v = 0)))
$$;
create or replace function public.costi_ok(_d jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select public.importo_ok((_d ->> 'cost')::numeric) and public.importo_ok((_d ->> 'total_cost')::numeric)
     and public.importo_ok((_d ->> 'est_cost')::numeric) and public.importo_ok((_d ->> 'budget_limit')::numeric)
     and not jsonb_path_exists(_d, '$.payer_amounts[*].amount ? (@.type() != "number" || @ < 0)')
     and not jsonb_path_exists(_d, '$.split_shares[*].* ? (@.type() == "number" && @ < 0)')
$$;
do $$
declare r record;
begin
  for r in select * from (values
    ('expenses', 'importo_ok', 'public.importo_ok(amount, false) and (fx_rate is null or (fx_rate > 0 and fx_rate < 1e7)) and public.importo_ok(refund_value)'),
    ('expense_payers', 'importo_ok', 'public.importo_ok(amount)'),
    ('expense_shares', 'importo_ok', 'public.importo_ok(amount) and public.importo_ok(weight)'),
    ('settlements', 'importo_ok', 'public.importo_ok(amount, false)'),
    ('bookings', 'importo_ok', 'public.costi_ok(jsonb_build_object(''cost'', cost, ''payer_amounts'', payer_amounts, ''split_shares'', split_shares))'),
    ('budget_items', 'importo_ok', 'public.importo_ok(amount)'),
    ('expense_categories', 'importo_ok', 'public.importo_ok(planned)'),
    ('traveler_budgets', 'importo_ok', 'public.importo_ok(amount, false)'),
    ('traveler_category_planned', 'importo_ok', 'public.importo_ok(amount)'),
    ('trips', 'importo_ok', 'fx_rate is null or (fx_rate > 0 and fx_rate < 1e7)'),
    ('trip_countries', 'importo_ok', 'fx_rate is null or (fx_rate > 0 and fx_rate < 1e7)'),
    -- i costi privati passano da qui: le colonne di origine si svuotano (0050)
    ('trip_costs', 'importo_ok', 'public.costi_ok(data)'),
    ('expenses', 'valuta_ok', 'currency ~ ''^[A-Z]{3}$'''), ('settlements', 'valuta_ok', 'currency ~ ''^[A-Z]{3}$'''),
    ('bookings', 'valuta_ok', 'currency ~ ''^[A-Z]{3}$'''), ('stays', 'valuta_ok', 'currency ~ ''^[A-Z]{3}$'''),
    ('transports', 'valuta_ok', 'currency ~ ''^[A-Z]{3}$'''), ('flights', 'valuta_ok', 'currency ~ ''^[A-Z]{3}$'''),
    ('budget_items', 'valuta_ok', 'currency ~ ''^[A-Z]{3}$'''), ('trip_countries', 'valuta_ok', 'currency ~ ''^([A-Z]{3})?$'''),
    ('trips', 'valuta_ok', 'base_currency ~ ''^[A-Z]{3}$'' and (local_currency is null or local_currency ~ ''^[A-Z]{3}$'')')
  ) v(tab, nome, regola) loop
    if not exists (select 1 from pg_constraint where conrelid = ('public.' || r.tab)::regclass and conname = r.tab || '_' || r.nome) then
      execute format('alter table public.%I add constraint %I check (%s)', r.tab, r.tab || '_' || r.nome, r.regola);
    end if;
  end loop;
end $$;

create or replace function public.dati_validi()
returns trigger language plpgsql set search_path = '' as $$
declare
  r jsonb := to_jsonb(new);
  k text; v text; viaggio text := r ->> 'trip_id';
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if length(r::text) > 100000 then raise exception 'I dati sono troppo lunghi: accorcia i testi e riprova'; end if;
  for k, v in select e.key, e.value #>> '{}' from jsonb_each(r) e where jsonb_typeof(e.value) = 'string' loop
    if length(v) > (case when k in ('name', 'title', 'label', 'city', 'category', 'unit', 'icon', 'color', 'text') then 500 else 10000 end) then
      raise exception 'Un testo è troppo lungo: accorcialo e riprova';
    end if;
    -- solo indirizzi del web (il browser ignora spazi e a capo dentro lo schema: si tolgono prima di guardare)
    if k in ('url', 'maps_url', 'website') and regexp_replace(v, '[[:space:][:cntrl:]]', '', 'g') ~* '^(javascript|data|vbscript|file|blob|intent):' then
      raise exception 'Il link non è valido: usa un indirizzo che comincia con https://';
    end if;
    if k = 'file_path' and viaggio is not null and v not like viaggio || '/%' then raise exception 'Il file non appartiene a questo viaggio'; end if;
  end loop;
  if tg_table_name = 'bookings' and exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(r -> 'extra_files') = 'array' then r -> 'extra_files' else '[]'::jsonb end) f where f not like viaggio || '/%') then
    raise exception 'Il file non appartiene a questo viaggio';
  end if;
  return new;
end;
$$;
revoke execute on function public.dati_validi() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['trips','trip_travelers','trip_countries','trip_invites','days','day_items','places','categories','stays','transports','flights','flight_legs','bookings','budget_items','expense_categories','expenses','expense_files','settlements','ticket_codes','documents','checklist_items','user_place_categories'] loop
    execute format('drop trigger if exists aa_dati_validi on public.%I', t);
    execute format('create trigger aa_dati_validi before insert or update on public.%I for each row execute function public.dati_validi()', t);
  end loop;
end $$;

-- ---------- 9. iscrizione: username ed età controllati anche qui ----------
create or replace function public.controlla_codice_invito()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  scritto text := upper(btrim(coalesce(new.raw_user_meta_data ->> 'codice_invito', '')));
begin
  if new.raw_user_meta_data ? 'codice_invito' then new.raw_user_meta_data := new.raw_user_meta_data - 'codice_invito'; end if;
  if new.invited_at is not null or new.email_confirmed_at is not null then return new; end if;
  if exists (select 1 from public.codici_invito where attivo)
     and (scritto = '' or not exists (select 1 from public.codici_invito where attivo and upper(codice) = scritto)) then
    raise exception 'iscrizione_non_riuscita' using errcode = 'P0001';
  end if;
  if coalesce(new.raw_user_meta_data ->> 'username', '') !~ '^[a-z0-9][a-z0-9._-]{1,18}[a-z0-9]$'
     or coalesce(new.raw_user_meta_data ->> 'eta_minima', '') <> 'true'
     or btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')) = ''
     or length(new.raw_user_meta_data::text) > 4000 then
    raise exception 'iscrizione_non_riuscita' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.controlla_codice_invito() from public, anon, authenticated;
do $$ begin
  if to_regprocedure('public.coordinate_proprie()') is not null then execute 'alter function public.coordinate_proprie() set search_path = '''''; end if;
end $$;

-- ---------- 10. le spese di chi esce passano al creatore del viaggio ----------
-- (come i documenti, 0077: prima restavano modificabili da nessuno). Il cambio di firma non va nel registro.
create or replace function public.log_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r jsonb; t uuid; act text;
begin
  if tg_op = 'DELETE' then r := to_jsonb(old); else r := to_jsonb(new); end if;
  t := (r ->> 'trip_id')::uuid;
  if t is null then return coalesce(new, old); end if;
  if tg_op = 'DELETE' and not exists (select 1 from public.trips where id = t) then return old; end if;
  if tg_table_name = 'checklist_items' and (r ->> 'owner_id') is not null then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'updated_at' - 'created_by') = (to_jsonb(old) - 'updated_at' - 'created_by') then return new; end if;
    if to_jsonb(old) ->> 'deleted_at' is null and r ->> 'deleted_at' is not null then act := 'delete';
    elsif to_jsonb(old) ->> 'deleted_at' is not null and r ->> 'deleted_at' is null then act := 'restore';
    else act := 'update'; end if;
  else
    act := lower(tg_op);
  end if;
  insert into public.activity_log (trip_id, table_name, row_id, action, actor, summary)
  values (t, tg_table_name, (r ->> 'id')::uuid, act, (select auth.uid()),
          case when tg_table_name = 'settlements' then '{}'::jsonb
               else jsonb_build_object('title', coalesce(r ->> 'title', r ->> 'name', r ->> 'label', r ->> 'text', r ->> 'from_label', r ->> 'city', '')) end);
  return coalesce(new, old);
end;
$$;
create or replace function public.documenti_chi_esce()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.documenti_riassegna(old.trip_id, old.user_id);
  update public.expenses e set created_by = t.owner_id
    from public.trips t where t.id = old.trip_id and e.trip_id = t.id and e.created_by = old.user_id and t.owner_id <> old.user_id;
  return old;
end;
$$;
revoke execute on function public.documenti_chi_esce() from public, anon, authenticated;

-- ---------- 11. uscita solo con i conti chiusi ----------
-- Saldo di una persona nella valuta del viaggio (> 0 da ricevere), con le stesse regole dell'app (src/lib/spese.ts,
-- budget.ts, divisioneVoce.ts, rimborsoSpesa.ts): spese registrate e voci pagate, meno le quote, più i rimborsi confermati.
-- `src/lib/saldoServer.test.ts` confronta i due calcoli.
create or replace function public.saldo_viaggiatore(_trip uuid, _tv uuid)
returns numeric language plpgsql stable security definer set search_path = '' as $$
declare
  tr public.trips; tutti uuid[]; netto numeric := 0; x record;
  chi uuid[]; tot numeric; cambio numeric; base numeric; pag jsonb; div jsonb; somma numeric; versato numeric; quota numeric; ids uuid[];
begin
  select * into tr from public.trips where id = _trip;
  select coalesce(array_agg(id order by position, id), '{}') into tutti from public.trip_travelers where trip_id = _trip and deleted_at is null;
  for x in
    select e.amount as lordo, trim(e.currency) as cur, e.fx_rate as fx, e.split_mode as modo, true as registrata, 'total' as ambito,
           null::uuid[] as per, e.paid_by, null::uuid[] as piu, null::jsonb as versamenti,
           (select jsonb_agg(jsonb_build_object('travelerId', p.traveler_id, 'amount', p.amount)) from public.expense_payers p where p.expense_id = e.id) as paganti,
           (select jsonb_agg(jsonb_build_object('travelerId', s.traveler_id, 'weight', s.weight, 'percent', s.percent, 'amount', s.amount)) from public.expense_shares s where s.expense_id = e.id and s.deleted_at is null) as quote,
           case e.refund_mode when 'percent' then e.amount * e.refund_value / 100 when 'fixed' then e.refund_value end as reso
    from public.expenses e where e.trip_id = _trip and e.deleted_at is null
    union all
    select (c.data ->> v.campo)::numeric, v.cur, null, c.data ->> 'split_mode', false, v.ambito, v.per, (c.data ->> 'paid_by')::uuid,
           case when jsonb_typeof(c.data -> 'payer_ids') = 'array' then (select array_agg(p.value::uuid) from jsonb_array_elements_text(c.data -> 'payer_ids') p) end,
           c.data -> 'payer_amounts', null, c.data -> 'split_shares', null
    from (select 'stay' as kind, s.id, trim(s.currency) as cur, 'total' as ambito, s.for_travelers as per, 'total_cost' as campo, 'paid' as fatto from public.stays s where s.trip_id = _trip and s.deleted_at is null
          union all select 'flight', f.id, trim(f.currency), f.scope::text, f.for_travelers, 'cost', 'paid' from public.flights f where f.trip_id = _trip and f.deleted_at is null
          union all select 'transport', t.id, trim(t.currency), t.scope::text, t.for_travelers, 'cost', 'bought' from public.transports t where t.trip_id = _trip and t.deleted_at is null) v
    join public.trip_costs c on c.kind = v.kind and c.ref_id = v.id
    where c.data ->> v.campo is not null and (c.data ->> v.fatto)::boolean
      and not exists (select 1 from public.expenses e where e.trip_id = _trip and e.deleted_at is null and e.source_kind = v.kind and e.source_id = v.id)
    union all
    select b.cost, trim(b.currency), null, b.split_mode, false, coalesce(b.scope::text, 'per_person'), b.for_travelers,
           coalesce(b.paid_by, case when cardinality(b.payer_ids) = 1 then b.payer_ids[1] end), b.payer_ids, b.payer_amounts, null, b.split_shares, null
    from public.bookings b where b.trip_id = _trip and b.deleted_at is null and b.cost is not null
      and not exists (select 1 from public.expenses e where e.trip_id = _trip and e.deleted_at is null and e.source_kind = 'booking' and e.source_id = b.id)
  loop
    chi := case when coalesce(cardinality(x.per), 0) > 0 then x.per else tutti end;
    tot := case when x.ambito = 'per_person' then round(x.lordo * greatest(1, cardinality(chi)), 2) else x.lordo end;
    if coalesce(tot, 0) = 0 then continue; end if;
    cambio := case when x.cur = trim(tr.base_currency) then 1 when x.fx is not null then x.fx
                   when x.cur = trim(tr.local_currency) and tr.fx_rate is not null then tr.fx_rate
                   else nullif(tr.fx_rates ->> x.cur, '')::numeric end;
    if cambio is null or cambio <= 0 then continue; end if; -- senza cambio l'app non la conta
    base := round((tot - least(tot, greatest(0, coalesce(x.reso, 0)))) * cambio, 2);
    -- chi ha pagato
    if x.registrata then
      pag := coalesce(x.paganti, case when x.paid_by is not null then jsonb_build_array(jsonb_build_object('travelerId', x.paid_by, 'amount', tot)) end);
    else
      pag := null;
      if jsonb_typeof(x.versamenti) = 'array' then
        select jsonb_agg(p.value), sum((p.value ->> 'amount')::numeric) into pag, somma from jsonb_array_elements(x.versamenti) p where (p.value ->> 'travelerId')::uuid = any (tutti);
        if coalesce(jsonb_array_length(pag), 0) < 2 or abs(somma - tot) >= 0.011 then pag := null; end if;
      end if;
      if pag is null then
        select array_agg(distinct p) into ids from unnest(x.piu) p where p = any (tutti);
        if cardinality(ids) >= 2 then select jsonb_agg(jsonb_build_object('travelerId', p, 'amount', tot / cardinality(ids))) into pag from unnest(ids) p;
        elsif x.paid_by is not null then pag := jsonb_build_array(jsonb_build_object('travelerId', x.paid_by, 'amount', tot)); end if;
      end if;
    end if;
    if pag is null then continue; end if; -- senza pagante non entra nei saldi
    if jsonb_array_length(pag) = 1 then versato := case when (pag -> 0 ->> 'travelerId')::uuid = _tv then 1 else 0 end;
    else select coalesce(sum((p.value ->> 'amount')::numeric) filter (where (p.value ->> 'travelerId')::uuid = _tv), 0) / nullif(sum((p.value ->> 'amount')::numeric), 0) into versato from jsonb_array_elements(pag) p; end if;
    -- la sua quota
    div := case when jsonb_typeof(x.quote) = 'array' and jsonb_array_length(x.quote) > 0 then x.quote end;
    if x.registrata and div is null then chi := tutti; end if;
    if div is not null and x.modo in ('percent', 'fixed') and (x.registrata or cardinality(chi) > 1) then
      select coalesce(sum(coalesce((s.value ->> case x.modo when 'percent' then 'percent' else 'amount' end)::numeric, 0)) filter (where (s.value ->> 'travelerId')::uuid = _tv), 0)
             / case x.modo when 'percent' then 100 else tot end into quota
        from jsonb_array_elements(div) s where x.registrata or (s.value ->> 'travelerId')::uuid = any (chi);
    elsif x.registrata and div is not null then
      select coalesce(coalesce(sum((s.value ->> 'weight')::numeric) filter (where (s.value ->> 'travelerId')::uuid = _tv), 0) / nullif(sum((s.value ->> 'weight')::numeric), 0), 0) into quota from jsonb_array_elements(div) s;
    else
      quota := case when _tv = any (chi) then 1.0 / cardinality(chi) else 0 end;
    end if;
    netto := netto + base * (coalesce(versato, 0) - coalesce(quota, 0));
  end loop;
  select netto + coalesce(sum(case when r.from_traveler = _tv then r.amount when r.to_traveler = _tv then -r.amount else 0 end), 0)
    into netto from public.my_confirmed_settlements() r where r.trip_id = _trip;
  return round(netto, 2);
end;
$$;
revoke execute on function public.saldo_viaggiatore(uuid, uuid) from public, anon, authenticated;

create or replace function public.esci_dal_viaggio(_trip uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  io uuid := auth.uid();
  mio public.member_role;
  tv uuid;
begin
  if io is null then raise exception 'non_autenticato' using errcode = '28000'; end if;
  select role into mio from public.trip_members where trip_id = _trip and user_id = io;
  if mio is null then raise exception 'Non fai parte di questo viaggio'; end if;
  if mio = 'owner' then raise exception 'Prima passa la proprietà a un altro partecipante'; end if;
  select id into tv from public.trip_travelers where trip_id = _trip and user_id = io and deleted_at is null;
  if tv is not null and mio <> 'viewer' then
    if exists (select 1 from public.settlements where trip_id = _trip and status = 'in_attesa' and tv in (from_traveler, to_traveler))
       -- mezzo euro di tolleranza: gli arrotondamenti dei centesimi non devono tenere dentro nessuno
       or abs(public.saldo_viaggiatore(_trip, tv)) > 0.5 then
      raise exception 'Hai ancora dei conti aperti in questo viaggio: chiudili in Spese prima di uscire';
    end if;
  end if;
  -- niente si cancella: il viaggiatore resta con nome, spese e rimborsi, si scollega solo l'account
  delete from public.trip_members where trip_id = _trip and user_id = io;
  update public.trip_travelers set user_id = null where trip_id = _trip and user_id = io;
end;
$$;
revoke execute on function public.esci_dal_viaggio(uuid) from public, anon;
grant execute on function public.esci_dal_viaggio(uuid) to authenticated;
