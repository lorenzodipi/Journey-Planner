-- 0066 Sicurezza (report del 14/12, punti 2 e 3). Additiva e rilanciabile.
--
-- 1. Funzioni SECURITY DEFINER: nessuna si chiama più senza aver fatto l'accesso (ruolo anon, /rest/v1/rpc/…).
--    Di default Postgres dà EXECUTE a PUBLIC, quindi anche ad anon: lo togliamo e lo ridiamo solo a chi serve.
--    - RPC dell'app e funzioni usate dalle regole RLS: restano per authenticated (e service_role).
--    - Funzioni dei trigger: nessuno le chiama da fuori (i trigger girano lo stesso: Postgres non controlla
--      EXECUTE quando scatta un trigger, solo quando lo si crea).
--    Una funzione SECURITY DEFINER nuova va aggiunta qui sotto (o revocata nella sua migrazione): il test SQL
--    «nessuna funzione SECURITY DEFINER si chiama da anon» la segnala.
do $$
declare
  f text;
  rpc text[] := array[
    'public.balance_version(uuid)',
    'public.can_change_file(text)',
    'public.can_edit_expense(uuid)',
    'public.can_read_file(text)',
    'public.can_see_document(uuid)',
    'public.cancel_settlement(uuid)',
    'public.decide_settlement(uuid,boolean,text)',
    'public.declare_settlements(uuid,jsonb)',
    'public.dispute_settlement(uuid)',
    'public.is_document_owner(uuid)',
    'public.is_traveler_user(uuid)',
    'public.is_trip_participant(uuid)',
    'public.my_confirmed_settlements()'
  ];
  trig text[] := array[
    'public.check_expense_category_delete()',
    'public.check_trip_invite()',
    'public.checklist_fissa_per_chi()',
    'public.copia_costi()',
    'public.log_activity()',
    'public.togli_costi()',
    'public.rls_auto_enable()'
  ];
begin
  foreach f in array rpc loop
    if to_regprocedure(f) is not null then
      execute format('revoke execute on function %s from public, anon', f);
      execute format('grant execute on function %s to authenticated, service_role', f);
    end if;
  end loop;
  foreach f in array trig loop
    if to_regprocedure(f) is not null then
      execute format('revoke execute on function %s from public, anon, authenticated', f);
    end if;
  end loop;
end $$;

-- 2. Bucket dei file (prenotazioni, documenti, carte d'imbarco, scontrini): stessi limiti dell'app anche sul
--    server, così non si carica altro chiamando l'API a mano. L'app accetta solo PDF e immagini fino a 10 MB
--    (MAX_FILE_BYTES in src/lib/bookingFiles.ts).
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'storage' and table_name = 'buckets' and column_name = 'allowed_mime_types') then
    update storage.buckets
       set file_size_limit = 10 * 1024 * 1024,
           allowed_mime_types = array['application/pdf', 'image/*']
     where id = 'bookings';
  end if;
end $$;
