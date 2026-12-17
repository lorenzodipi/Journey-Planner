-- 0068 Premium: chi ha l'abbonamento. Additiva e rilanciabile.
-- Serve per le funzioni che costano a ogni uso (oggi i tempi veri con i mezzi pubblici, Google Routes; poi l'Assistente).
-- Una riga = una persona con il premium; `fino` vuoto = senza scadenza, altrimenti vale fino a quella data.
-- Le righe le scrive solo chi ha la chiave del server (a mano, e poi il collegamento con lo store o con Stripe): l'app non scrive niente.
-- L'app chiede solo «sono premium?» (sono_premium) e la funzione `google` controlla da sé, sul server.

create table if not exists public.premium (
  user_id uuid primary key references auth.users (id) on delete cascade,
  fino timestamptz,
  nota text not null default '',
  creato_il timestamptz not null default now()
);
alter table public.premium enable row level security;
revoke all on public.premium from public, anon, authenticated;
grant all on public.premium to service_role;

create or replace function public.sono_premium()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.premium p
     where p.user_id = auth.uid() and (p.fino is null or p.fino > now())
  );
$$;
revoke execute on function public.sono_premium() from public, anon;
grant execute on function public.sono_premium() to authenticated, service_role;
