-- 0074 Bagagli del volo: per tipo (zainetto o valigia), quanti e il peso di ciascuno, più righe per pesi diversi.
-- Esempio: [{"tipo":"zaino","n":1,"kg":7},{"tipo":"valigia","n":2,"kg":23}]. Il vecchio testo `baggage` resta («Altro sul bagaglio»).
-- Additiva e rilanciabile: una colonna con valore predefinito e un controllo sulla forma.
alter table public.flights add column if not exists bagagli jsonb not null default '[]'::jsonb;

alter table public.flights drop constraint if exists flights_bagagli_lista;
alter table public.flights add constraint flights_bagagli_lista check (jsonb_typeof(bagagli) = 'array' and jsonb_array_length(bagagli) <= 20);
