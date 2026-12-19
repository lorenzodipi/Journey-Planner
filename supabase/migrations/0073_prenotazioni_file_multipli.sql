-- 0073 File multipli nelle prenotazioni: oltre a `file_path` (il primo) si possono aggiungere altri file in `extra_files`.
-- Limite per prenotazione: 2 file in tutto per chi non ha il premium, 5 per chi lo ha (0068). Il blocco vero sta qui, sul server.
-- Additiva e rilanciabile: una colonna nuova con valore predefinito, un trigger, la funzione dell'eliminazione account riscritta con i file in più.

alter table public.bookings add column if not exists extra_files text[] not null default '{}';

create or replace function public.limite_file_prenotazione()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  n int := coalesce(cardinality(new.extra_files), 0) + (case when new.file_path is null then 0 else 1 end);
  vecchi int := case when tg_op = 'UPDATE'
    then coalesce(cardinality(old.extra_files), 0) + (case when old.file_path is null then 0 else 1 end) else 0 end;
  massimo int;
begin
  if auth.uid() is null or n <= 2 or n <= vecchi then return new; end if; -- server, o già dentro il limite, o non aumenta
  massimo := case when public.sono_premium() then 5 else 2 end;
  if n > massimo then
    raise exception 'limite_file_prenotazione' using errcode = 'P0001', detail = massimo::text;
  end if;
  return new;
end;
$$;
revoke execute on function public.limite_file_prenotazione() from public, anon;

drop trigger if exists bookings_limite_file on public.bookings;
create trigger bookings_limite_file before insert or update of file_path, extra_files on public.bookings
  for each row execute function public.limite_file_prenotazione();

-- i file in più contano anche quando si elimina l'account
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
    union select x from public.bookings b, unnest(b.extra_files) x where b.trip_id in (select trip_id from soli)
    union select k.file_path from public.ticket_codes k where k.trip_id in (select trip_id from soli)
  )
  select coalesce(array_agg(p), '{}') from percorsi where p is not null and p <> ''
$$;

