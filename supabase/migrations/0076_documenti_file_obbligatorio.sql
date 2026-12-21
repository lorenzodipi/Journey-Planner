-- 0076 Un documento ha sempre un file: il percorso non può essere vuoto, deve stare nella cartella del viaggio e,
-- quando si sostituisce il file, il nuovo deve esistere davvero nello Storage. Il blocco vero sta qui, sul server.
-- Additiva e rilanciabile: un vincolo (i dati di oggi lo rispettano già) e un trigger.

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'documents_file_path_nonvuoto' and conrelid = 'public.documents'::regclass) then
    alter table public.documents add constraint documents_file_path_nonvuoto check (length(btrim(file_path)) > 0);
  end if;
end $$;

create or replace function public.documento_file_valido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.file_path is null or length(btrim(new.file_path)) = 0 then
    raise exception 'documento_senza_file' using errcode = 'P0001';
  end if;
  if new.file_path not like new.trip_id::text || '/%' then
    raise exception 'documento_file_fuori_viaggio' using errcode = 'P0001';
  end if;
  -- sostituzione: il file nuovo deve essere già stato caricato (chi chiama il server, senza utente, non è toccato)
  if tg_op = 'UPDATE' and new.file_path is distinct from old.file_path and auth.uid() is not null
     and not exists (select 1 from storage.objects o where o.bucket_id = 'bookings' and o.name = new.file_path) then
    raise exception 'documento_file_mancante' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.documento_file_valido() from public, anon;

drop trigger if exists documents_file_valido on public.documents;
create trigger documents_file_valido before insert or update of file_path, trip_id on public.documents
  for each row execute function public.documento_file_valido();
