-- 0063 · Rimborso su una spesa (per esempio il tax free): una percentuale o un importo fisso, con un motivo facoltativo.
-- Lo scontrino (`amount`) resta quello pagato; l'app toglie il rimborso nei conti. Lo incassa chi ha pagato e si divide
-- come la spesa. `refund_value` è la percentuale (fino a 100) o l'importo nella valuta della spesa.
-- Le spese le leggono solo i partecipanti (0049): non servono i trigger dei costi privati.
-- Senza questa migrazione l'app funziona come prima, solo il rimborso non si può salvare. Additiva e rilanciabile.

alter table public.expenses add column if not exists refund_mode text;
alter table public.expenses add column if not exists refund_value numeric;
alter table public.expenses add column if not exists refund_note text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'expenses_refund_check') then
    alter table public.expenses add constraint expenses_refund_check check (
      (refund_mode is null and refund_value is null)
      or (refund_mode = 'percent' and refund_value > 0 and refund_value <= 100)
      or (refund_mode = 'fixed' and refund_value > 0)
    );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'expenses_refund_note_check') then
    alter table public.expenses add constraint expenses_refund_note_check check (refund_note is null or char_length(refund_note) <= 120);
  end if;
end $$;
