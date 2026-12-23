-- 0082 Categoria (facoltativa) di un documento, con la sua icona, come nei luoghi. Additiva e rilanciabile.
-- Sostituita dalla 0083: la categoria ora è una di quelle di spesa del viaggio.
-- Sta sul documento e non in un elenco del viaggio: la categoria di un documento privato («Visto», «Salute») non deve
-- vedersi da chi non vede il documento. La cambia solo chi l'ha caricato (policy «documents_update» della 0030).
alter table public.documents add column if not exists category text;
alter table public.documents add column if not exists category_icon text;
alter table public.documents drop constraint if exists documents_categoria_valida;
alter table public.documents add constraint documents_categoria_valida
  check (category is null or (category = btrim(category) and length(category) between 1 and 40));
alter table public.documents drop constraint if exists documents_icona_valida;
alter table public.documents add constraint documents_icona_valida
  check (category_icon is null or (category is not null and category_icon ~ '^[a-z]{1,20}$'));
