-- 0081 Amici: i limiti che mancavano sul server. Si può rilanciare.
-- 1) Provare a prendere uno username dice se esiste: conta come una ricerca (100 al giorno in tutto). «Già preso» torna come
--    null e non come errore, perché un errore annullerebbe anche il conteggio.
-- 2) Al massimo 100 inviti al giorno a persona, contati a parte: annullare un invito non azzera il conto.
alter table public.ricerche_amici add column if not exists inviti integer not null default 0;

create or replace function public.conta_inviti(_u uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare fatti integer;
begin
  insert into public.ricerche_amici as r (user_id, giorno, inviti) values (_u, current_date, 1)
    on conflict (user_id, giorno) do update set inviti = r.inviti + 1 returning inviti into fatti;
  if fatti > 100 then raise exception 'troppi_inviti'; end if;
end;
$$;
revoke execute on function public.conta_inviti(uuid) from public, anon, authenticated;

-- vale per ogni invito, da qualunque funzione arrivi
create or replace function public.limite_inviti()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null then perform public.conta_inviti((select auth.uid())); end if;
  return null;
end;
$$;
revoke execute on function public.limite_inviti() from public, anon, authenticated;
drop trigger if exists limite_inviti on public.trip_invites;
create trigger limite_inviti after insert on public.trip_invites for each row execute function public.limite_inviti();

create or replace function public.imposta_username(_username text)
returns text language plpgsql security definer set search_path = '' as $$
declare io uuid := (select auth.uid()); u text := lower(btrim(coalesce(_username, '')));
begin
  if io is null then raise exception 'not authenticated'; end if;
  if u !~ '^[a-z0-9][a-z0-9._-]{1,18}[a-z0-9]$' then raise exception 'username_non_valido'; end if;
  perform public.conta_ricerca(io);
  if public.username_riservato(u) then return null; end if;
  begin
    insert into public.usernames (user_id, username) values (io, u)
      on conflict (user_id) do update set username = excluded.username, updated_at = now();
  exception when unique_violation then return null;
  end;
  return u;
end;
$$;
revoke execute on function public.imposta_username(text) from public, anon;
grant execute on function public.imposta_username(text) to authenticated;
