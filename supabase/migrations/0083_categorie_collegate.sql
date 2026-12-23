-- 0083 Una sola lista di categorie per spese, documenti e prenotazioni: quella delle spese (`expense_categories`).
-- Documenti e prenotazioni puntano alla categoria (non al nome): rinominandola cambia ovunque. Rilanciabile.
-- Sostituisce la categoria scritta a mano sul documento della 0082 (poche ore prima, mai usata): se qualcuno l'ha usata, si converte.
alter table public.documents add column if not exists category_id uuid;
alter table public.bookings  add column if not exists category_id uuid;
alter table public.documents drop constraint if exists documents_category_fk;
alter table public.documents add constraint documents_category_fk foreign key (category_id, trip_id)
  references public.expense_categories (id, trip_id) on delete set null (category_id);
alter table public.bookings drop constraint if exists bookings_category_fk;
alter table public.bookings add constraint bookings_category_fk foreign key (category_id, trip_id)
  references public.expense_categories (id, trip_id) on delete set null (category_id);
create index if not exists documents_category_idx on public.documents (category_id);
create index if not exists bookings_category_idx on public.bookings (category_id);

do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'documents' and column_name = 'category') then
    insert into public.expense_categories (trip_id, label, icon, position)
      select distinct on (d.trip_id, lower(d.category)) d.trip_id, d.category, d.category_icon, 100000
      from public.documents d
      where d.category is not null and not exists (
        select 1 from public.expense_categories c where c.trip_id = d.trip_id and c.deleted_at is null and lower(c.label) = lower(d.category));
    update public.documents d set category_id = c.id
      from public.expense_categories c
      where d.category is not null and d.category_id is null and c.trip_id = d.trip_id and c.deleted_at is null and lower(c.label) = lower(d.category);
    alter table public.documents drop constraint if exists documents_icona_valida, drop constraint if exists documents_categoria_valida;
    alter table public.documents drop column if exists category_icon, drop column category;
  end if;
end $$;

-- il costo di un documento è una spesa: la categoria della spesa è anche quella del documento, da qualunque foglio si cambi
create or replace function public.categoria_documento_da_spesa()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.source_kind = 'document' and new.deleted_at is null then
    update public.documents set category_id = new.category_id
     where id = new.source_id and trip_id = new.trip_id and category_id is distinct from new.category_id;
  end if;
  return null;
end;
$$;
revoke execute on function public.categoria_documento_da_spesa() from public, anon, authenticated;
drop trigger if exists categoria_documento_da_spesa on public.expenses;
create trigger categoria_documento_da_spesa after insert or update of category_id, deleted_at on public.expenses
  for each row execute function public.categoria_documento_da_spesa();

-- una categoria non si elimina finché la usa qualcosa: ora anche documenti e prenotazioni
create or replace function public.check_expense_category_delete()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  ns integer;
  nb integer;
begin
  if new.deleted_at is not null and old.deleted_at is null then
    select count(*) into ns from public.expenses e where e.category_id = new.id and e.deleted_at is null;
    select count(*) into nb from public.budget_items b where b.category_id = new.id and b.deleted_at is null;
    if ns > 0 then
      raise exception 'Usata da % %: spostale prima o archiviala', ns, case when ns = 1 then 'spesa' else 'spese' end using errcode = 'P0001';
    end if;
    if nb > 0 then
      raise exception 'Ha % %: spostali in un''altra categoria prima di eliminarla', nb, case when nb = 1 then 'costo previsto' else 'costi previsti' end using errcode = 'P0001';
    end if;
    -- senza dire quanti né quali: un documento può essere privato
    if exists (select 1 from public.documents d where d.category_id = new.id)
       or exists (select 1 from public.bookings b where b.category_id = new.id and b.deleted_at is null) then
      raise exception 'La usano documenti o prenotazioni: cambia prima la loro categoria' using errcode = 'P0001';
    end if;
  end if;
  return new;
end
$$;
revoke execute on function public.check_expense_category_delete() from public, anon, authenticated;
