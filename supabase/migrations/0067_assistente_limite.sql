-- 0067 Assistente: tetto di spesa per persona (report sicurezza del 14/12, punto 7). Additiva e rilanciabile.
-- La funzione `assistente` chiede prima se si può (assistente_inizia) e dopo la risposta segna quanto è costata
-- (assistente_costo). Conti e valori dei limiti in supabase/functions/assistente/costo.ts.
-- L'app non legge né scrive queste righe: solo la funzione sul server (service_role).

create table if not exists public.assistente_uso (
  user_id uuid not null,
  mese date not null,                       -- primo giorno del mese (UTC)
  costo_micro bigint not null default 0,    -- milionesimi di dollaro spesi nel mese
  domande integer not null default 0,       -- domande del mese
  giorno date not null default current_date,
  domande_giorno integer not null default 0,
  primary key (user_id, mese)
);
alter table public.assistente_uso enable row level security;
revoke all on public.assistente_uso from public, anon, authenticated;
grant all on public.assistente_uso to service_role;

-- Prima della domanda: 'ok' (e la conta), 'mese' se il tetto del mese è finito, 'giorno' se le domande di oggi sono finite.
create or replace function public.assistente_inizia(_user uuid, _tetto_mese_micro bigint, _max_giorno integer)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  m date := date_trunc('month', now() at time zone 'utc')::date;
  oggi date := (now() at time zone 'utc')::date;
  r public.assistente_uso;
begin
  insert into assistente_uso (user_id, mese, giorno) values (_user, m, oggi)
  on conflict (user_id, mese) do nothing;
  select * into r from assistente_uso where user_id = _user and mese = m for update;
  if r.giorno <> oggi then
    r.giorno := oggi;
    r.domande_giorno := 0;
  end if;
  if r.costo_micro >= _tetto_mese_micro then
    update assistente_uso set giorno = r.giorno, domande_giorno = r.domande_giorno where user_id = _user and mese = m;
    return 'mese';
  end if;
  if r.domande_giorno >= _max_giorno then
    update assistente_uso set giorno = r.giorno, domande_giorno = r.domande_giorno where user_id = _user and mese = m;
    return 'giorno';
  end if;
  update assistente_uso
     set giorno = r.giorno, domande_giorno = r.domande_giorno + 1, domande = domande + 1
   where user_id = _user and mese = m;
  return 'ok';
end $$;

-- Dopo la risposta: aggiunge il costo vero (dai token che Anthropic dice di aver usato).
create or replace function public.assistente_costo(_user uuid, _micro bigint)
returns void
language sql
security definer
set search_path = public
as $$
  update assistente_uso set costo_micro = costo_micro + greatest(_micro, 0)
   where user_id = _user and mese = date_trunc('month', now() at time zone 'utc')::date;
$$;

revoke all on function public.assistente_inizia(uuid, bigint, integer) from public, anon, authenticated;
revoke all on function public.assistente_costo(uuid, bigint) from public, anon, authenticated;
grant execute on function public.assistente_inizia(uuid, bigint, integer) to service_role;
grant execute on function public.assistente_costo(uuid, bigint) to service_role;
