-- 0062 · Alloggi: più camere nella stessa prenotazione, ognuna con chi ci dorme e il suo codice d'accesso.
-- `rooms` (pubblico, come camera e «chi dorme qui»): [{ "k", "number", "type", "people": [uuid…] }].
-- `room_codes` (privato come i codici d'accesso della 0052): { "<k della camera>": "4821" }; con i trigger della
-- 0049/0050 finisce solo in `trip_costs` e nella riga resta vuoto.
-- Con una camera sola e senza codice della camera l'app usa ancora `room`, `room_type` e `participants`: senza questa
-- migrazione tutto funziona come prima, solo più camere (o il codice di una camera) non si possono salvare.
-- Additiva e rilanciabile.

alter table public.stays add column if not exists rooms jsonb;
alter table public.stays add column if not exists room_codes jsonb;

-- inserimento: le colonne private di sempre più i codici delle camere
drop trigger if exists costi_ins on public.stays;
create trigger costi_ins before insert on public.stays for each row
  execute function public.copia_costi('stay', 'total_cost', 'paid', 'paid_by', 'wifi_name', 'wifi_password', 'access_code',
    'split_mode', 'split_shares', 'payer_amounts', 'room_codes');

-- modifica: un trigger per la colonna nuova (gli altri restano)
drop trigger if exists costi_room_codes on public.stays;
create trigger costi_room_codes before update of room_codes on public.stays for each row
  execute function public.copia_costi('stay', 'room_codes');
