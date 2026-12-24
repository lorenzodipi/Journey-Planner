-- 0084 La categoria di un documento è obbligatoria: i nuovi senza categoria sono rifiutati, e a quelli che ce l'hanno non si
-- può togliere. I documenti caricati prima restano come sono (la chiede l'app alla prima modifica). Rilanciabile.
-- Vale per chi usa l'app; non per le azioni del database (eliminare un viaggio azzera i collegamenti prima di cancellare).
create or replace function public.documento_con_categoria()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.category_id is null then
    if tg_op = 'INSERT' or old.category_id is not null then
      raise exception 'Scegli una categoria. Se non la trovi nel foglio, aggiorna l’app' using errcode = 'P0001';
    end if;
  elsif (tg_op = 'INSERT' or new.category_id is distinct from old.category_id)
    and not exists (select 1 from public.expense_categories c where c.id = new.category_id and c.trip_id = new.trip_id and c.deleted_at is null) then
    raise exception 'Questa categoria non c’è più: scegline un’altra' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.documento_con_categoria() from public, anon, authenticated;
drop trigger if exists documento_con_categoria on public.documents;
create trigger documento_con_categoria before insert or update of category_id on public.documents
  for each row execute function public.documento_con_categoria();

-- una spesa senza categoria non toglie quella del documento
create or replace function public.categoria_documento_da_spesa()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.source_kind = 'document' and new.deleted_at is null and new.category_id is not null then
    update public.documents set category_id = new.category_id
     where id = new.source_id and trip_id = new.trip_id and category_id is distinct from new.category_id;
  end if;
  return null;
end;
$$;
revoke execute on function public.categoria_documento_da_spesa() from public, anon, authenticated;
