-- 0069 — Iscrizioni non confermate: dopo 24 ore senza aver aperto il link dell'email l'account si cancella,
-- come se l'iscrizione non fosse mai avvenuta (lo stesso indirizzo può iscriversi di nuovo).
-- Un account non confermato non può accedere, quindi non ha viaggi né altri dati: si cancella solo la riga di Auth
-- (con le sue identità). Ogni ora, con pg_cron. Rilanciabile; dove pg_cron non c'è (test locali) si crea solo la funzione.

create or replace function public.cancella_account_non_confermati()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  delete from auth.users u
  where u.email_confirmed_at is null
    and u.phone_confirmed_at is null
    and u.last_sign_in_at is null
    and coalesce(u.confirmation_sent_at, u.created_at) < now() - interval '24 hours';
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.cancella_account_non_confermati() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- cron.schedule con lo stesso nome sostituisce il lavoro: si può rilanciare
    perform cron.schedule('cancella-account-non-confermati', '41 * * * *', 'select public.cancella_account_non_confermati()');
  end if;
end;
$$;
