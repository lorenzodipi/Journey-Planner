-- 0065 — Rinnovo automatico delle coordinate di Google (Termini di Maps Platform: al massimo 30 giorni).
-- Ogni notte pg_cron chiama la funzione `google` con l'azione `rinnova`, che rilegge le coordinate
-- più vecchie di 25 giorni e cancella quelle che non riesce a rinnovare oltre i 29.
-- La funzione riconosce la chiamata con un segreto casuale generato qui nel database:
-- non sta su Git, l'app non lo legge (nessun permesso), lo legge solo la funzione (service_role).
-- Rilanciabile. Dove pg_cron o pg_net non ci sono (test locali) si crea solo la tabella.

create table if not exists public.google_segreti (
  nome text primary key,
  valore text not null
);
alter table public.google_segreti enable row level security;
revoke all on public.google_segreti from public, anon, authenticated;
grant select on public.google_segreti to service_role;

insert into public.google_segreti (nome, valore)
values ('cron', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (nome) do nothing;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
    -- cron.schedule con lo stesso nome sostituisce il lavoro: si può rilanciare
    perform cron.schedule(
      'google-rinnova-coordinate',
      '17 3 * * *',
      $job$
        select net.http_post(
          url := 'https://gyueznmtkfpqjcegcokh.supabase.co/functions/v1/google',
          headers := jsonb_build_object(
            'content-type', 'application/json',
            'x-cron-secret', (select valore from public.google_segreti where nome = 'cron')
          ),
          body := '{"azione":"rinnova"}'::jsonb,
          timeout_milliseconds := 150000
        );
      $job$
    );
  end if;
end
$$;
