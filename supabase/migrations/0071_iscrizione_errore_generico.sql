-- 0071 — Il rifiuto di un'iscrizione senza codice d'invito valido (0070) non dice più il perché: il messaggio era
-- «codice_invito_non_valido», ora è un generico «iscrizione_non_riuscita». Supabase Auth risponde comunque solo
-- «Database error saving new user», ma così nemmeno i log o un errore inoltrato rivelano che cosa non andava.
-- L'app mostra lo stesso messaggio per codice sbagliato, email già presente e ogni altro rifiuto. Rilanciabile.

create or replace function public.controlla_codice_invito()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  scritto text := upper(btrim(coalesce(new.raw_user_meta_data ->> 'codice_invito', '')));
begin
  -- il codice scritto non si tiene nell'utente
  if new.raw_user_meta_data ? 'codice_invito' then
    new.raw_user_meta_data := new.raw_user_meta_data - 'codice_invito';
  end if;
  if new.invited_at is not null or new.email_confirmed_at is not null then
    return new;
  end if;
  if not exists (select 1 from public.codici_invito where attivo) then
    return new;
  end if;
  if scritto = '' or not exists (select 1 from public.codici_invito where attivo and upper(codice) = scritto) then
    raise exception 'iscrizione_non_riuscita' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.controlla_codice_invito() from public, anon, authenticated;
