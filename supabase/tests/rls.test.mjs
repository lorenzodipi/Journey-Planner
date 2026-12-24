// Test della sicurezza (RLS) dello schema, su un Postgres locale in memoria (PGlite).
// Simula ruoli e funzioni di Supabase (auth.uid, storage.foldername). Esegui: npm run test:sql
import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'

const db = new PGlite()
const A = '11111111-1111-1111-1111-111111111111'
const B = '22222222-2222-2222-2222-222222222222'
const C = '33333333-3333-3333-3333-333333333333'

// --- stub di ciò che Supabase fornisce già ---
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (id uuid default gen_random_uuid() primary key, bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
  grant usage on schema auth, storage to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  insert into auth.users values ('${A}','a@test.it'),('${B}','b@test.it'),('${C}','c@test.it');
`)

const runMigration = (file) => db.exec(fs.readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'))
for (const file of ['0001_init.sql', '0002_trip_fx.sql', '0003_service_role_import.sql', '0004_stays_dinner.sql', '0005_transport_coords.sql', '0006_traveler_accounts.sql', '0007_checklist_quantity_done.sql']) {
  await runMigration(file)
}

// dati "vecchi" (categorie a testo libero) presenti PRIMA della 0008: la migrazione deve recuperarli
const legacyTrip = (await db.query(`insert into trips (title, owner_id, timezone, theme) values ('Vecchio','${A}','Asia/Tokyo','japan') returning id`)).rows[0].id
await db.query(`insert into expenses (trip_id,label,category,amount,currency) values
  ($1,'Ramen','Cibo',10,'JPY'), ($1,'Sushi',' cibo ',20,'JPY'), ($1,'Treno','Trasporti',30,'JPY'), ($1,'Senza',null,5,'JPY')`, [legacyTrip])
await db.query(`insert into budget_items (trip_id,label,category,amount,currency) values ($1,'Cene','CIBO',100,'EUR')`, [legacyTrip])

await runMigration('0008_expense_categories.sql')
await runMigration('0012_trip_fx_rates.sql')
await runMigration('0012_trip_fx_rates.sql') // si può rilanciare
await runMigration('0013_trip_budget_limit.sql')
await runMigration('0013_trip_budget_limit.sql') // si può rilanciare
await runMigration('0014_trip_origin.sql')
await runMigration('0014_trip_origin.sql') // si può rilanciare
await runMigration('0015_visit_duration.sql')
await runMigration('0015_visit_duration.sql') // si può rilanciare
await runMigration('0016_checklist_url.sql')
// una tappa «fatta» prima della 0017 deve diventare «Fatta»
{
  const day = (await db.query(`insert into days (trip_id, date) values ($1, '2026-11-22') returning id`, [legacyTrip])).rows[0].id
  await db.query(`insert into day_items (trip_id, day_id, title, done) values ($1, $2, 'Vecchia fatta', true)`, [legacyTrip, day])
}
await runMigration('0017_tappe_stati.sql')
await runMigration('0017_tappe_stati.sql') // si può rilanciare
await runMigration('0018_luoghi_orari.sql')
await runMigration('0018_luoghi_orari.sql') // si può rilanciare
await runMigration('0019_spese_previsto_paganti.sql')
await runMigration('0019_spese_previsto_paganti.sql') // si può rilanciare
await runMigration('0020_trip_countries.sql')
await runMigration('0020_trip_countries.sql') // si può rilanciare
await runMigration('0021_voli_carta.sql')
await runMigration('0021_voli_carta.sql') // si può rilanciare
await runMigration('0022_trasporti_biglietto.sql')
await runMigration('0022_trasporti_biglietto.sql') // si può rilanciare
await runMigration('0023_ticket_codes.sql')
await runMigration('0023_ticket_codes.sql') // si può rilanciare
await runMigration('0024_alloggi_biglietto.sql')
await runMigration('0024_alloggi_biglietto.sql') // si può rilanciare
await runMigration('0025_prenotazioni_tipi.sql')
await runMigration('0025_prenotazioni_tipi.sql') // si può rilanciare
await runMigration('0026_checklist_personale.sql')
await runMigration('0026_checklist_personale.sql') // si può rilanciare
await runMigration('0027_inviti.sql')
await runMigration('0027_inviti.sql') // si può rilanciare
await runMigration('0028_spese_avanzate.sql')
await runMigration('0028_spese_avanzate.sql') // si può rilanciare
await runMigration('0029_rimborsi.sql')
await runMigration('0029_rimborsi.sql') // si può rilanciare
await runMigration('0030_documenti.sql')
await runMigration('0030_documenti.sql') // si può rilanciare
await runMigration('0031_prenotazioni_tappe.sql')
await runMigration('0031_prenotazioni_tappe.sql') // si può rilanciare
await runMigration('0032_orari_vincolati.sql')
await runMigration('0032_orari_vincolati.sql') // si può rilanciare
await runMigration('0033_margini_alloggio_giorno.sql')
await runMigration('0033_margini_alloggio_giorno.sql') // si può rilanciare
await runMigration('0034_alloggi_ospiti_contatti.sql')
await runMigration('0034_alloggi_ospiti_contatti.sql') // si può rilanciare
await runMigration('0035_trasporti_terminal.sql')
await runMigration('0035_trasporti_terminal.sql') // si può rilanciare
await runMigration('0036_viaggi_archiviati.sql')
await runMigration('0036_viaggi_archiviati.sql') // si può rilanciare
await runMigration('0037_registro_modifiche.sql')
await runMigration('0037_registro_modifiche.sql') // si può rilanciare
await runMigration('0038_luoghi_account.sql')
await runMigration('0038_luoghi_account.sql') // si può rilanciare
await runMigration('0042_rimborso_spesa.sql')
await runMigration('0047_pagamenti_senza_conferma.sql')
await runMigration('0047_pagamenti_senza_conferma.sql') // si può rilanciare
await runMigration('0048_pagamenti_spese_cancellate.sql')
await runMigration('0048_pagamenti_spese_cancellate.sql') // si può rilanciare
for (const f of ['0039_voli_trasporti_piu_paganti.sql', '0040_spesa_da_documento.sql', '0041_icona_categorie.sql', '0043_categoria_messaggio.sql', '0044_checklist_per_chi.sql', '0045_spostamenti.sql']) await runMigration(f)
await runMigration('0049_visualizzatori_costi_privati.sql')
await runMigration('0049_visualizzatori_costi_privati.sql') // si può rilanciare
console.log('MIGRAZIONE OK')

const asUser = async (uid, role = 'authenticated') => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false); set role ${role};`)
}
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { (cond ? pass++ : fail++); console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`) }
const throws = async (name, fn) => { try { await fn(); check(name, false, '(nessun errore)') } catch (e) { check(name, true, `→ ${String(e.message).slice(0, 70)}`) } }

{
const st = (await db.query(`select status from day_items where title = 'Vecchia fatta'`)).rows[0]?.status
check('0017 porta le tappe fatte allo stato «done»', st === 'done', String(st))
const col = (await db.query(`select data_type from information_schema.columns where table_name = 'places' and column_name = 'opening_spec'`)).rows[0]?.data_type
check('0018 aggiunge gli orari strutturati ai luoghi', col === 'jsonb', String(col))
const cols19 = (await db.query(`select table_name, column_name from information_schema.columns where column_name in ('planned', 'paid_by', 'for_travelers') and table_name in ('expense_categories', 'stays', 'flights', 'transports', 'bookings')`)).rows.length
check('0019 aggiunge previsto per categoria e «pagato da / per chi»', cols19 === 9, String(cols19))
const cols21 = (await db.query(`select 1 from information_schema.columns where (table_name='flight_legs' and column_name in ('terminal','gate','boarding_time','seats_by')) or (table_name='flights' and column_name in ('baggage','policy','checkin_at'))`)).rows.length
const cols22 = (await db.query(`select 1 from information_schema.columns where table_name='transports' and column_name in ('title','stops','operator','platform','baggage','policy','checkin_at')`)).rows.length
check('0022 aggiunge nome, fermate, operatore, binario, bagaglio e politiche ai trasporti', cols22 === 7, String(cols22))
check('0021 aggiunge gate, terminal, imbarco, posti per persona e i dati del volo', cols21 === 7, String(cols21))
}
{
const legacyCats = (await db.query(`select label from expense_categories where trip_id=$1 order by label`, [legacyTrip])).rows.map((r) => r.label)
check('0008 recupera le categorie a testo libero (una per nome, senza badare alle maiuscole)', legacyCats.length === 2 && legacyCats.includes('Trasporti'), JSON.stringify(legacyCats))
check('0008 collega le spese esistenti alla categoria', (await db.query(
  `select count(distinct e.category_id)::int n from expenses e where e.trip_id=$1 and e.category_id is not null`, [legacyTrip])).rows[0].n === 2)
check('0008 lascia senza categoria le spese senza testo', (await db.query(`select category_id from expenses where label='Senza'`)).rows[0].category_id === null)
check('0008 collega le voci di budget', (await db.query(`select b.category_id = e.category_id as same from budget_items b, expenses e where b.label='Cene' and e.label='Ramen'`)).rows[0].same === true)

}

// A crea un viaggio
await asUser(A)
const t = (await db.query(`insert into trips (title, timezone, theme) values ('Giappone','Asia/Tokyo','japan') returning id`)).rows[0].id
const m = (await db.query(`select role from trip_members where trip_id=$1 and user_id=$2`, [t, A])).rows
check('owner aggiunto in automatico', m.length === 1 && m[0].role === 'owner')

const d1 = (await db.query(`insert into days (trip_id, date, city) values ($1,'2026-11-22','Tokyo') returning id`, [t])).rows[0].id
await db.query(`insert into day_items (trip_id, day_id, title) values ($1,$2,'Senso-ji')`, [t, d1])
const f = (await db.query(`insert into flights (trip_id, title) values ($1,'Andata') returning id`, [t])).rows[0].id
await db.query(`insert into flight_legs (trip_id, flight_id, seq, from_airport, to_airport, depart_at, arrive_at, from_tz, to_tz)
  values ($1,$2,1,'MXP','PEK','2026-11-21T12:30:00+01','2026-11-22T05:35:00+08','Europe/Rome','Asia/Shanghai')`, [t, f])
check('A scrive giorni, tappe, voli', true)

// B non è membro
await asUser(B)
check('B non vede il viaggio', (await db.query(`select 1 from trips`)).rows.length === 0)
check('B non vede i giorni', (await db.query(`select 1 from days`)).rows.length === 0)
await throws('B non può scrivere nel viaggio di A', () => db.query(`insert into days (trip_id, date) values ($1,'2026-11-23')`, [t]))
await throws('B non può aggiungersi come membro', () => db.query(`insert into trip_members (trip_id,user_id,role) values ($1,$2,'owner')`, [t, B]))
await throws('B non può usare add_member_by_email', () => db.query(`select add_member_by_email($1,'b@test.it','editor')`, [t]))

// A aggiunge B come editor
await asUser(A)
await db.query(`select add_member_by_email($1,'b@test.it','editor')`, [t])
await asUser(B)
check('B ora vede il viaggio', (await db.query(`select 1 from trips`)).rows.length === 1)
check('B ora vede le tappe', (await db.query(`select 1 from day_items`)).rows.length === 1)
await db.query(`insert into days (trip_id, date, city) values ($1,'2026-11-23','Tokyo')`, [t])
check('B (editor) può scrivere', true)
await throws('B (editor) non può eliminare il viaggio', async () => {
  const r = await db.query(`delete from trips where id=$1 returning id`, [t]); if (r.rows.length === 0) throw new Error('0 righe eliminate')
})

// C estraneo e anonimo
await asUser(C)
check('C non vede nulla', (await db.query(`select 1 from trips`)).rows.length === 0)
await asUser('', 'anon')
await throws('anon non legge i viaggi', () => db.query(`select 1 from trips`))
check('anon legge health (keep-alive)', (await db.query(`select ok from health`)).rows[0].ok === true)
await throws('anon non scrive health', () => db.query(`update health set ok=false`))
await throws('anon non chiama add_member_by_email', () => db.query(`select add_member_by_email($1,'c@test.it','viewer')`, [t]))

// coerenza tra viaggi (FK composite)
await asUser(A)
const t2 = (await db.query(`insert into trips (title) values ('Altro') returning id`)).rows[0].id
await throws('tappa non può puntare a un giorno di un altro viaggio', () =>
  db.query(`insert into day_items (trip_id, day_id, title) values ($1,$2,'x')`, [t2, d1]))

// viewer in sola lettura
await db.query(`select add_member_by_email($1,'c@test.it','viewer')`, [t])
await asUser(C)
check('viewer legge', (await db.query(`select 1 from days`)).rows.length >= 1)
await throws('viewer non scrive', () => db.query(`insert into days (trip_id, date) values ($1,'2026-12-01')`, [t]))

// vincoli
await asUser(A)
await throws('date viaggio incoerenti', () => db.query(`insert into trips (title,start_date,end_date) values ('x','2026-12-01','2026-11-01')`))
await throws('arrivo prima della partenza', () => db.query(
  `insert into flight_legs (trip_id, flight_id, seq, from_airport, to_airport, depart_at, arrive_at, from_tz, to_tz)
   values ($1,$2,2,'PEK','HND','2026-11-22T11:45:00+08','2026-11-22T10:00:00+09','Asia/Shanghai','Asia/Tokyo')`, [t, f]))

// updated_at
await db.exec(`reset role`)
const before = (await db.query(`select updated_at from days where id=$1`, [d1])).rows[0].updated_at
await new Promise(r => setTimeout(r, 15))
await asUser(A)
await db.query(`update days set title='Arrivo' where id=$1`, [d1])
await db.exec(`reset role`)
const after = (await db.query(`select updated_at from days where id=$1`, [d1])).rows[0].updated_at
check('updated_at aggiornato dal trigger', after > before)

// --- Sprint 1: le stesse operazioni che esegue l'app (creazione viaggio, viaggiatori, giorni) ---
await asUser(A)
const s1 = (await db.query(
  `insert into trips (title,destination,start_date,end_date,timezone,theme,base_currency,local_currency,center_lat,center_lng)
   values ('Giappone 2026','Giappone','2026-11-21','2026-12-09','Asia/Tokyo','japan','EUR','JPY',35.68,139.76) returning id`)).rows[0].id
await db.query(`insert into trip_travelers (trip_id,name,color,position,user_id) values ($1,'Anna','#c8402f',1000,$2)`, [s1, A])
await db.query(`select add_traveler_by_email($1,'b@test.it','Luca','#264653')`, [s1])
await db.query(`insert into days (trip_id,date) select $1, d::date from generate_series('2026-11-21'::date,'2026-12-09'::date,'1 day') d`, [s1])
check('giorni generati dalle date (19)', (await db.query(`select 1 from days where trip_id=$1`, [s1])).rows.length === 19)
await throws('stessa data due volte nello stesso viaggio', () => db.query(`insert into days (trip_id,date) values ($1,'2026-11-21')`, [s1]))

// restringere le date: i giorni si nascondono, non si cancellano; poi tornano
const dTail = (await db.query(`select id from days where trip_id=$1 and date='2026-12-09'`, [s1])).rows[0].id
await db.query(`update days set title='Ritorno', deleted_at=now() where id=$1`, [dTail])
await db.query(`update days set deleted_at=null where id=$1`, [dTail])
check('giorno nascosto e ripristinato conserva i dati',
  (await db.query(`select title from days where id=$1`, [dTail])).rows[0].title === 'Ritorno')

// viaggiatore rimosso = soft delete
const luca = (await db.query(`select id from trip_travelers where trip_id=$1 and name='Luca'`, [s1])).rows[0].id
await db.query(`update trip_travelers set deleted_at=now() where id=$1`, [luca])
check('viaggiatore rimosso resta in tabella ma con deleted_at',
  (await db.query(`select 1 from trip_travelers where id=$1 and deleted_at is not null`, [luca])).rows.length === 1)

// un viewer non può modificare giorni né viaggiatori (nessun errore, ma 0 righe toccate)
await db.query(`select add_member_by_email($1,'c@test.it','viewer')`, [s1])
await asUser(C)
check('viewer non modifica i giorni', (await db.query(`update days set city='x' where trip_id=$1 returning id`, [s1])).rows.length === 0)
check('viewer non modifica i viaggiatori', (await db.query(`update trip_travelers set name='x' where trip_id=$1 returning id`, [s1])).rows.length === 0)
check('viewer non elimina (soft) il viaggio', (await db.query(`update trips set deleted_at=now() where id=$1 returning id`, [s1])).rows.length === 0)

// l'owner elimina il viaggio (soft delete) e lo può ancora leggere
await asUser(A)
check('owner elimina il viaggio (soft delete)', (await db.query(`update trips set deleted_at=now() where id=$1 returning id`, [s1])).rows.length === 1)

// --- Sprint 2: categorie, luoghi, tappe (le operazioni dell'app) ---
await asUser(A)
const s2 = (await db.query(`insert into trips (title) values ('Test S2') returning id`)).rows[0].id
const other = (await db.query(`insert into trips (title) values ('Altro viaggio') returning id`)).rows[0].id
const cat = (await db.query(`insert into categories (trip_id,label,position) values ($1,'Tempio',1000) returning id`, [s2])).rows[0].id
await throws('categoria duplicata nello stesso viaggio (trovata per nome)', () =>
  db.query(`insert into categories (trip_id,label,position) values ($1,'Tempio',2000)`, [s2]))
const catOther = (await db.query(`insert into categories (trip_id,label,position) values ($1,'Cibo',1000) returning id`, [other])).rows[0].id
await throws('luogo non può usare la categoria di un altro viaggio', () =>
  db.query(`insert into places (trip_id,name,category_id) values ($1,'x',$2)`, [s2, catOther]))
const pl = (await db.query(
  `insert into places (trip_id,category_id,name,name_local,city,lat,lng,status) values ($1,$2,'Senso-ji','浅草寺','Taito',35.7148,139.7967,'idea') returning id`, [s2, cat])).rows[0].id
await throws('coordinate fuori intervallo rifiutate', () => db.query(`insert into places (trip_id,name,lat,lng) values ($1,'x',95,10)`, [s2]))
check('luogo senza coordinate ammesso (si aggiusta dopo)', (await db.query(`insert into places (trip_id,name) values ($1,'Senza pin') returning id`, [s2])).rows.length === 1)

const dd = (await db.query(`insert into days (trip_id,date) values ($1,'2026-11-22') returning id`, [s2])).rows[0].id
const it = (await db.query(
  `insert into day_items (trip_id,day_id,place_id,kind,title,start_time,position) values ($1,$2,$3,'visit','Senso-ji','09:30',1000) returning id`, [s2, dd, pl])).rows[0].id
await db.query(`update day_items set position=1500 where id=$1`, [it])
check('tappa riordinata (position frazionaria)', (await db.query(`select position from day_items where id=$1`, [it])).rows[0].position === 1500)
await throws('il tempo di permanenza del luogo deve essere maggiore di zero', () => db.query(`update places set visit_minutes = 0 where id=$1`, [pl]))
await throws('la durata della tappa deve essere maggiore di zero', () => db.query(`update day_items set duration_minutes = -5 where id=$1`, [it]))
await db.query(`update places set visit_minutes = 90 where id=$1`, [pl])
await db.query(`update day_items set duration_minutes = 30 where id=$1`, [it])
check('permanenza del luogo e durata della tappa si salvano', (await db.query(`select p.visit_minutes v, i.duration_minutes d from places p, day_items i where p.id=$1 and i.id=$2`, [pl, it])).rows[0].v === 90)
await db.query(`update day_items set duration_minutes = null where id=$1`, [it])
check('la durata della tappa si toglie (torna a seguire il luogo)', (await db.query(`select duration_minutes d from day_items where id=$1`, [it])).rows[0].d === null)
await db.query(`update day_items set deleted_at=now() where id=$1`, [it])
await db.query(`update day_items set deleted_at=null where id=$1`, [it])
check('tappa eliminata e ripristinata (annulla)', (await db.query(`select 1 from day_items where id=$1 and deleted_at is null`, [it])).rows.length === 1)
await throws('tappa non può puntare a un luogo di un altro viaggio', async () => {
  const foreign = (await db.query(`insert into places (trip_id,name) values ($1,'Estraneo') returning id`, [other])).rows[0].id
  await db.query(`insert into day_items (trip_id,day_id,place_id,title) values ($1,$2,$3,'x')`, [s2, dd, foreign])
})
await asUser(B)
check('B non vede luoghi e tappe del viaggio di A', (await db.query(`select 1 from places where trip_id=$1`, [s2])).rows.length === 0 &&
  (await db.query(`select 1 from day_items where trip_id=$1`, [s2])).rows.length === 0)
await throws('B non può creare luoghi nel viaggio di A', () => db.query(`insert into places (trip_id,name) values ($1,'x')`, [s2]))
await asUser(A)

// ---- soldi: tasso di cambio, budget e spese ----
await throws('tasso di cambio zero o negativo rifiutato', () => db.query(`update trips set fx_rate = 0 where id=$1`, [s2]))
await db.query(`update trips set fx_rate = 0.00562 where id=$1`, [s2])
check('A imposta il tasso di cambio del viaggio', Number((await db.query(`select fx_rate from trips where id=$1`, [s2])).rows[0].fx_rate) === 0.00562)
await throws('i cambi delle valute extra devono essere un oggetto', () => db.query(`update trips set fx_rates = '[1,2]' where id=$1`, [s2]))
await db.query(`update trips set fx_rates = '{"KRW":0.00065,"THB":0.026}' where id=$1`, [s2])
check('A imposta i cambi delle valute extra', Number((await db.query(`select fx_rates->>'KRW' as k from trips where id=$1`, [s2])).rows[0].k) === 0.00065)
await throws('il budget massimo deve essere maggiore di zero', () => db.query(`update trips set budget_limit = 0 where id=$1`, [s2]))
await db.query(`update trips set budget_limit = 3000 where id=$1`, [s2])
check('A imposta il budget massimo', Number((await db.query(`select budget_limit from trips where id=$1`, [s2])).rows[0].budget_limit) === 3000)
await db.query(`update trips set budget_limit = null where id=$1`, [s2])
check('il budget massimo si può togliere', (await db.query(`select budget_limit from trips where id=$1`, [s2])).rows[0].budget_limit === null)
await throws('il paese di origine è un codice di due lettere maiuscole', () => db.query(`update trips set origin_country = 'italia' where id=$1`, [s2]))
await db.query(`update trips set origin_country = 'IT', origin_timezone = 'Europe/Rome' where id=$1`, [s2])
check('A imposta il paese di origine', (await db.query(`select origin_country as c from trips where id=$1`, [s2])).rows[0].c === 'IT')
await db.query(`update trips set origin_country = null, origin_timezone = null where id=$1`, [s2])
const trv = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'Lorenzo',$2) returning id`, [s2, A])).rows[0].id
const trvOther = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'Estraneo',$2) returning id`, [other, A])).rows[0].id
const bi = (await db.query(`insert into budget_items (trip_id,label,amount,currency,scope) values ($1,'Treno',30,'EUR','per_person') returning id`, [s2])).rows[0].id
await db.query(`insert into budget_item_shares (trip_id,budget_item_id,traveler_id,paid) values ($1,$2,$3,true)`, [s2, bi, trv])
await throws('quota budget: un viaggiatore ammesso una sola volta per voce', () =>
  db.query(`insert into budget_item_shares (trip_id,budget_item_id,traveler_id) values ($1,$2,$3)`, [s2, bi, trv]))
await throws('quota budget: non si assegna a un viaggiatore di un altro viaggio', () =>
  db.query(`insert into budget_item_shares (trip_id,budget_item_id,traveler_id) values ($1,$2,$3)`, [s2, bi, trvOther]))
const ex = (await db.query(`insert into expenses (trip_id,label,amount,currency,fx_rate,paid_by) values ($1,'Ramen',1200,'JPY',0.00562,$2) returning id`, [s2, trv])).rows[0].id
await db.query(`insert into expense_shares (trip_id,expense_id,traveler_id,weight) values ($1,$2,$3,1)`, [s2, ex, trv])
await throws('spesa: chi ha pagato deve essere di questo viaggio', () =>
  db.query(`insert into expenses (trip_id,label,amount,currency,paid_by) values ($1,'x',1,'EUR',$2)`, [s2, trvOther]))
await db.query(`delete from budget_item_shares where budget_item_id=$1`, [bi])
check('quote budget eliminabili (sincronizzazione del modulo)', (await db.query(`select 1 from budget_item_shares where budget_item_id=$1`, [bi])).rows.length === 0)
await asUser(B)
await throws('B non può cambiare il tasso del viaggio di A', async () => {
  const r = await db.query(`update trips set fx_rate = 1 where id=$1 returning id`, [s2])
  if (r.rows.length === 0) throw new Error('0 righe aggiornate (RLS)')
})
check('B non vede budget né spese del viaggio di A', (await db.query(`select 1 from budget_items where trip_id=$1`, [s2])).rows.length === 0 &&
  (await db.query(`select 1 from expenses where trip_id=$1`, [s2])).rows.length === 0)
await asUser(A)

// trasporti: posizione di partenza/arrivo (migrazione 0005)
await asUser(A)
await db.query(`insert into transports (trip_id, from_label, to_label, from_lat, from_lng, to_lat, to_lng) values ($1,'Tokyo','Kyoto',35.68,139.76,34.98,135.75)`, [t])
check('trasporto con le due posizioni', true)
await db.query(`insert into transports (trip_id, from_label, to_label) values ($1,'Tokyo','Nikko')`, [t])
check('trasporto senza posizioni', true)
await throws('posizione a metà (solo latitudine) rifiutata', () => db.query(`insert into transports (trip_id, from_label, to_label, from_lat) values ($1,'a','b',35)`, [t]))
await throws('latitudine fuori intervallo rifiutata', () => db.query(`insert into transports (trip_id, from_label, to_label, to_lat, to_lng) values ($1,'a','b',95,10)`, [t]))
await db.query(`insert into stays (trip_id, name, check_in, check_out, dinner) values ($1,'Ryokan','2026-11-24','2026-11-25',true)`, [t])
check('alloggio con cena', (await db.query(`select dinner from stays where name='Ryokan'`)).rows[0].dinner === true)

// --- 0006: i viaggiatori sono account reali ---
await asUser(A)
const s6 = (await db.query(`insert into trips (title) values ('Test S6') returning id`)).rows[0].id
await throws('viaggiatore senza account rifiutato', () => db.query(`insert into trip_travelers (trip_id,name) values ($1,'Inventato')`, [s6]))
await throws('viaggiatore con account non membro rifiutato', () => db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'B',$2)`, [s6, B]))
await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'Io',$2)`, [s6, A])
check('owner si aggiunge come viaggiatore col proprio account', true)
await throws('stesso account due volte nello stesso viaggio', () => db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'Io bis',$2)`, [s6, A]))
await throws('email inesistente rifiutata', () => db.query(`select add_traveler_by_email($1,'nessuno@test.it','X')`, [s6]))
const bId = (await db.query(`select add_traveler_by_email($1,'B@Test.it','Beppe')`, [s6])).rows[0].add_traveler_by_email
const bRow = (await db.query(`select user_id, name, position from trip_travelers where id=$1`, [bId])).rows[0]
check('add_traveler_by_email collega l\'account (email senza distinzione maiuscole)', bRow.user_id === B && bRow.name === 'Beppe')
check('B diventa membro (editor) del viaggio', (await db.query(`select role from trip_members where trip_id=$1 and user_id=$2`, [s6, B])).rows[0]?.role === 'editor')
await throws('stessa persona due volte via email', () => db.query(`select add_traveler_by_email($1,'b@test.it')`, [s6]))
await db.query(`update trip_travelers set deleted_at=now() where id=$1`, [bId])
const bAgain = (await db.query(`select add_traveler_by_email($1,'b@test.it','Beppe')`, [s6])).rows[0].add_traveler_by_email
check('persona tolta e riaggiunta: stesso viaggiatore ripreso (spese collegate)', bAgain === bId)
await throws('non si scollega un account', () => db.query(`update trip_travelers set user_id=null where id=$1`, [bId]))
await throws('non si collega un account non membro con update', () => db.query(`update trip_travelers set user_id=$2 where id=$1`, [bId, C]))
await db.query(`update trip_travelers set name='Beppe!' where id=$1`, [bId])
check('rinominare un viaggiatore resta possibile', true)
await asUser(B)
await throws('B (editor) non può aggiungere persone', () => db.query(`select add_traveler_by_email($1,'c@test.it')`, [s6]))
await throws('B (editor) non può collegare account', () => db.query(`select link_traveler_to_email($1,'c@test.it')`, [bId]))
await asUser(C)
await throws('C estraneo non vede chi c\'è nel viaggio', () => db.query(`select * from trip_people($1)`, [s6]))
await asUser(B)
const ppl = (await db.query(`select email, role from trip_people($1) order by email`, [s6])).rows
check('un membro vede email e ruoli di chi c\'è', ppl.length === 2 && ppl[0].email === 'a@test.it' && ppl[0].role === 'owner')
await asUser('', 'anon')
await throws('anon non chiama trip_people', () => db.query(`select * from trip_people($1)`, [s6]))
await throws('anon non chiama add_traveler_by_email', () => db.query(`select add_traveler_by_email($1,'c@test.it')`, [s6]))

// viaggiatori senza account (creati prima della 0006 o da un ripristino): si collegano dopo
await asUser(A)
const s6b = (await db.query(`insert into trips (title) values ('Test restore') returning id`)).rows[0].id
const ph1 = '99999999-9999-9999-9999-999999999991'
await db.query(`select restore_travelers($1, $2::jsonb)`, [s6b, JSON.stringify([{ id: ph1, name: 'Gaia', color: '#264653', position: 2000 }])])
check('restore_travelers crea segnaposto senza account', (await db.query(`select user_id from trip_travelers where id=$1`, [ph1])).rows[0].user_id === null)
await throws('restore_travelers solo su viaggio senza viaggiatori', () => db.query(`select restore_travelers($1,'[]'::jsonb)`, [s6]))
await db.query(`update trip_travelers set name='Gaia D.' where id=$1`, [ph1])
check('un segnaposto si può rinominare senza account', true)
await throws('collegamento a email inesistente rifiutato', () => db.query(`select link_traveler_to_email($1,'nessuno@test.it')`, [ph1]))
await db.query(`select link_traveler_to_email($1,'c@test.it')`, [ph1])
check('link_traveler_to_email collega e rende membro', (await db.query(`select user_id from trip_travelers where id=$1`, [ph1])).rows[0].user_id === C &&
  (await db.query(`select 1 from trip_members where trip_id=$1 and user_id=$2`, [s6b, C])).rows.length === 1)
await throws('un account non si collega a due viaggiatori', async () => {
  const ph2 = (await db.query(`select add_traveler_by_email($1,'b@test.it')`, [s6b])).rows[0].add_traveler_by_email
  await db.query(`select link_traveler_to_email($1,'c@test.it')`, [ph2])
})
await asUser(A)

// checklist: quantità (0006)
await db.query(`insert into checklist_items (trip_id,text,kind,quantity) values ($1,'Magliette','packing',3)`, [t])
check('voce checklist con quantità', true)
await db.query(`insert into checklist_items (trip_id,text,kind) values ($1,'Passaporto','docs')`, [t])
check('voce checklist senza quantità (= 1)', (await db.query(`select quantity from checklist_items where text='Passaporto'`)).rows[0].quantity === null)
await db.query(`update checklist_items set quantity_done = 2 where text='Magliette'`)
check('pezzi già presi (2 su 3)', (await db.query(`select quantity_done from checklist_items where text='Magliette'`)).rows[0].quantity_done === 2)
await throws('più pezzi della quantità rifiutati', () => db.query(`update checklist_items set quantity_done = 4 where text='Magliette'`))
await throws('pezzi negativi rifiutati', () => db.query(`update checklist_items set quantity_done = -1 where text='Magliette'`))
await throws('quantità zero rifiutata', () => db.query(`insert into checklist_items (trip_id,text,quantity) values ($1,'x',0)`, [t]))
await throws('quantità enorme rifiutata', () => db.query(`insert into checklist_items (trip_id,text,quantity) values ($1,'x',1000)`, [t]))

// categorie di spesa (0008)
const ec = (await db.query(`insert into expense_categories (trip_id,label,position) values ($1,'Cibo',1000) returning id`, [t])).rows[0].id
await throws('nome categoria di spesa doppio (anche con maiuscole) rifiutato', () => db.query(`insert into expense_categories (trip_id,label) values ($1,' cibo')`, [t]))
await throws('nome categoria di spesa vuoto rifiutato', () => db.query(`insert into expense_categories (trip_id,label) values ($1,'  ')`, [t]))
await db.query(`insert into expenses (trip_id,label,amount,currency,category_id) values ($1,'Ramen di prova',30,'EUR',$2)`, [t, ec])
check('spesa collegata alla sua categoria', (await db.query(`select 1 from expenses e join expense_categories c on c.id=e.category_id where e.label='Ramen di prova'`)).rows.length === 1)
await db.query(`update expense_categories set label='Mangiare' where id=$1`, [ec])
check('rinominare la categoria cambia il nome per tutte le sue spese', (await db.query(`select c.label from expenses e join expense_categories c on c.id=e.category_id where e.label='Ramen di prova'`)).rows[0].label === 'Mangiare')
await db.query(`update expenses set category_id=null where category_id=$1`, [ec]) // dalla 0028 una categoria usata non si elimina
await db.query(`update expense_categories set deleted_at=now() where id=$1`, [ec])
await db.query(`insert into expense_categories (trip_id,label) values ($1,'Mangiare')`, [t])
check('dopo l\'eliminazione si può ricreare lo stesso nome', true)
await db.query(`insert into budget_items (trip_id,label,amount,currency,category_id) values ($1,'Cene',100,'EUR',$2)`, [t, ec])
check('voce di budget collegata a una categoria', true)
// un viaggio non può usare le categorie di un altro (chiave composta)
await asUser(C)
await throws('categorie di spesa: un non membro non le crea', () => db.query(`insert into expense_categories (trip_id,label) values ($1,'Intruso')`, [legacyTrip]))
check('categorie di spesa: C non vede quelle di un viaggio non suo', (await db.query(`select 1 from expense_categories where trip_id=$1`, [legacyTrip])).rows.length === 0)
await asUser(A)
const t8 = (await db.query(`insert into trips (title) values ('Altro viaggio') returning id`)).rows[0].id
await throws('una spesa non può usare la categoria di un altro viaggio', () => db.query(`insert into expenses (trip_id,label,amount,currency,category_id) values ($1,'X',1,'EUR',$2)`, [t8, ec]))

// paesi del viaggio (0020): RLS come le altre tabelle e viaggi esistenti con un paese solo
await asUser(A)
{
  const own = (await db.query(`insert into trip_countries (trip_id,name,currency,timezone,start_date,end_date) values ($1,'Giappone','JPY','Asia/Tokyo','2026-11-22','2026-12-09') returning id`, [t8])).rows[0].id
  check('0020 il proprietario crea un paese del viaggio', !!own)
  await throws('paese con fine prima dell\'inizio rifiutato', () => db.query(`insert into trip_countries (trip_id,name,timezone,start_date,end_date) values ($1,'X','UTC','2026-12-09','2026-12-01')`, [t8]))
  await asUser(C)
  check('0020 un non membro non vede i paesi', (await db.query(`select 1 from trip_countries where trip_id=$1`, [t8])).rows.length === 0)
  await throws('0020 un non membro non crea paesi', () => db.query(`insert into trip_countries (trip_id,name,timezone,start_date,end_date) values ($1,'Intruso','UTC','2026-12-01','2026-12-02')`, [t8]))
  await asUser(A)
}

// codici dei biglietti (0023): RLS come le altre tabelle
await asUser(A)
{
  const ok = (await db.query(`insert into ticket_codes (trip_id,kind,ref_id,file_path) values ($1,'transport',gen_random_uuid(),$2) returning id`, [t8, `${t8}/qr.png`])).rows[0].id
  check('0023 il proprietario salva un codice', !!ok)
  await throws('0023 tipo di voce sconosciuto rifiutato', () => db.query(`insert into ticket_codes (trip_id,kind,ref_id,file_path) values ($1,'altro',gen_random_uuid(),'x')`, [t8]))
  await asUser(C)
  check('0023 un non membro non vede i codici', (await db.query(`select 1 from ticket_codes where trip_id=$1`, [t8])).rows.length === 0)
  await throws('0023 un non membro non salva codici', () => db.query(`insert into ticket_codes (trip_id,kind,ref_id,file_path) values ($1,'flight',gen_random_uuid(),'x')`, [t8]))
  await asUser(A)
}

// checklist personale (0026): liste private, spunte personali, nessuna spunta per conto di altri
await asUser(null, 'postgres')
{
  const tc = (await db.query(`insert into trips (title, owner_id) values ('Checklist', $1) returning id`, [A])).rows[0].id
  await db.query(`insert into trip_members (trip_id,user_id,role) values ($1,$2,'editor') on conflict do nothing`, [tc, B])
  const ta = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'Anna',$2) returning id`, [tc, A])).rows[0].id
  const tb = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'Bruno',$2) returning id`, [tc, B])).rows[0].id
  const common = (await db.query(`insert into checklist_items (trip_id,text) values ($1,'Passaporti') returning id`, [tc])).rows[0].id
  await asUser(A)
  const priv = (await db.query(`insert into checklist_items (trip_id,text,owner_id) values ($1,'Segreto di Anna',$2) returning id`, [tc, A])).rows[0].id
  check('0026 A vede la sua voce privata', (await db.query(`select 1 from checklist_items where id=$1`, [priv])).rows.length === 1)
  await db.query(`insert into checklist_checks (item_id,trip_id,traveler_id,done) values ($1,$2,$3,true)`, [priv, tc, ta])
  await asUser(B)
  check('0026 B non vede la voce privata di A', (await db.query(`select 1 from checklist_items where id=$1`, [priv])).rows.length === 0)
  check('0026 B non vede le spunte della voce privata di A', (await db.query(`select 1 from checklist_checks where item_id=$1`, [priv])).rows.length === 0)
  check('0026 B vede la voce comune', (await db.query(`select 1 from checklist_items where id=$1`, [common])).rows.length === 1)
  await throws('0026 B non crea voci private a nome di A', () => db.query(`insert into checklist_items (trip_id,text,owner_id) values ($1,'Falsa',$2)`, [tc, A]))
  await db.query(`insert into checklist_checks (item_id,trip_id,traveler_id,done) values ($1,$2,$3,true)`, [common, tc, tb])
  check('0026 B spunta la voce comune per sé', (await db.query(`select 1 from checklist_checks where item_id=$1 and traveler_id=$2`, [common, tb])).rows.length === 1)
  await throws('0026 B non spunta per conto di A', () => db.query(`insert into checklist_checks (item_id,trip_id,traveler_id,done) values ($1,$2,$3,true)`, [common, tc, ta]))
  await asUser(A)
  check('0026 A vede la spunta di B sulla voce comune', (await db.query(`select 1 from checklist_checks where item_id=$1 and traveler_id=$2`, [common, tb])).rows.length === 1)
  await asUser(C)
  check('0026 un non membro non vede voci né spunte', (await db.query(`select 1 from checklist_items where trip_id=$1`, [tc])).rows.length === 0 && (await db.query(`select 1 from checklist_checks where trip_id=$1`, [tc])).rows.length === 0)
  await asUser(A)
}

// spese avanzate (0028): modifica solo di chi ha creato o pagato, più paganti, ricevute, categorie protette
await asUser(null, 'postgres')
{
  const ts = (await db.query(`insert into trips (title, owner_id) values ('Spese', $1) returning id`, [A])).rows[0].id
  await db.query(`insert into trip_members (trip_id,user_id,role) values ($1,$2,'editor') on conflict do nothing`, [ts, B])
  const ta = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'A',$2) returning id`, [ts, A])).rows[0].id
  const tb = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'B',$2) returning id`, [ts, B])).rows[0].id
  await asUser(A)
  const e1 = (await db.query(`insert into expenses (trip_id,label,amount,currency,paid_by,spent_at) values ($1,'Cena',100,'EUR',$2,now()) returning id, created_by`, [ts, ta])).rows[0]
  check('0028 la spesa registra chi l\'ha creata', e1.created_by === A)
  await db.query(`insert into expense_shares (trip_id,expense_id,traveler_id,weight,percent) values ($1,$2,$3,1,60),($1,$2,$4,1,40)`, [ts, e1.id, ta, tb])
  await db.query(`update expenses set split_mode='percent' where id=$1`, [e1.id])
  await throws('0028 modalità di divisione sconosciuta rifiutata', () => db.query(`update expenses set split_mode='boh' where id=$1`, [e1.id]))
  await throws('0028 percentuale oltre 100 rifiutata', () => db.query(`update expense_shares set percent=120 where expense_id=$1 and traveler_id=$2`, [e1.id, ta]))
  await asUser(B)
  check('0028 B vede la spesa di A', (await db.query(`select 1 from expenses where id=$1`, [e1.id])).rows.length === 1)
  await db.query(`update expenses set label='Cena sushi' where id=$1`, [e1.id])
  check('0028 B (non creatore né pagante) non modifica', (await db.query(`select label from expenses where id=$1`, [e1.id])).rows[0].label === 'Cena')
  await db.query(`delete from expenses where id=$1`, [e1.id])
  check('0028 B non elimina la spesa di A', (await db.query(`select 1 from expenses where id=$1`, [e1.id])).rows.length === 1)
  await throws('0028 B non cambia le quote di A', () => db.query(`insert into expense_shares (trip_id,expense_id,traveler_id,weight) values ($1,$2,$3,1)`, [ts, e1.id, tb]))
  // B diventa pagante (secondo pagante): ora può modificare
  await asUser(A)
  await db.query(`insert into expense_payers (trip_id,expense_id,traveler_id,amount) values ($1,$2,$3,60),($1,$2,$4,40)`, [ts, e1.id, ta, tb])
  await throws('0028 pagante doppio rifiutato', () => db.query(`insert into expense_payers (trip_id,expense_id,traveler_id,amount) values ($1,$2,$3,5)`, [ts, e1.id, tb]))
  await throws('0028 versamento negativo rifiutato', () => db.query(`update expense_payers set amount=-5 where expense_id=$1 and traveler_id=$2`, [e1.id, tb]))
  await asUser(B)
  await db.query(`update expenses set label='Cena sushi' where id=$1`, [e1.id])
  check('0028 B, pagante, modifica la spesa', (await db.query(`select label from expenses where id=$1`, [e1.id])).rows[0].label === 'Cena sushi')
  await db.query(`insert into expense_files (trip_id,expense_id,file_path,file_name) values ($1,$2,$3,'scontrino.jpg')`, [ts, e1.id, `${ts}/spese/${e1.id}/scontrino.jpg`])
  check('0028 il pagante allega una ricevuta', (await db.query(`select 1 from expense_files where expense_id=$1`, [e1.id])).rows.length === 1)
  // spesa vecchia senza autore: la modificano tutti i partecipanti
  await asUser(null, 'postgres')
  const old = (await db.query(`insert into expenses (trip_id,label,amount,currency,spent_at,created_by) values ($1,'Vecchia',10,'EUR',now(),null) returning id`, [ts])).rows[0].id
  await asUser(B)
  await db.query(`update expenses set label='Vecchia 2' where id=$1`, [old])
  check('0028 una spesa senza autore resta modificabile da tutti', (await db.query(`select label from expenses where id=$1`, [old])).rows[0].label === 'Vecchia 2')
  // un estraneo non vede né scrive
  await asUser(C)
  check('0028 un non membro non vede paganti né ricevute', (await db.query(`select 1 from expense_payers where trip_id=$1`, [ts])).rows.length === 0 && (await db.query(`select 1 from expense_files where trip_id=$1`, [ts])).rows.length === 0)
  await throws('0028 un non membro non crea paganti', () => db.query(`insert into expense_payers (trip_id,expense_id,traveler_id,amount) values ($1,$2,$3,1)`, [ts, e1.id, ta]))
  // categorie: protette finché usate
  await asUser(A)
  const cat = (await db.query(`insert into expense_categories (trip_id,label) values ($1,'Cibo') returning id`, [ts])).rows[0].id
  await db.query(`update expenses set category_id=$1 where id=$2`, [cat, e1.id])
  await throws('0028 una categoria usata non si elimina', () => db.query(`update expense_categories set deleted_at=now() where id=$1`, [cat]))
  await db.query(`update expense_categories set archived_at=now() where id=$1`, [cat])
  check('0028 una categoria usata si archivia', (await db.query(`select archived_at from expense_categories where id=$1`, [cat])).rows[0].archived_at !== null)
  await db.query(`update expenses set category_id=null where id=$1`, [e1.id])
  await db.query(`update expense_categories set deleted_at=now() where id=$1`, [cat])
  check('0028 la categoria libera si elimina', (await db.query(`select deleted_at from expense_categories where id=$1`, [cat])).rows[0].deleted_at !== null)
  await asUser(A)
}

// rimborsi (0029): dichiara il debitore, decide il destinatario, saldi uguali per tutti
await asUser(null, 'postgres')
{
  await db.exec(`insert into auth.users values ('44444444-4444-4444-4444-444444444444','d@test.it') on conflict do nothing`)
  const D = '44444444-4444-4444-4444-444444444444'
  const tr = (await db.query(`insert into trips (title, owner_id) values ('Rimborsi', $1) returning id`, [A])).rows[0].id
  for (const u of [B, D]) await db.query(`insert into trip_members (trip_id,user_id,role) values ($1,$2,'editor') on conflict do nothing`, [tr, u])
  const ta = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'A',$2) returning id`, [tr, A])).rows[0].id
  const tb = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'B',$2) returning id`, [tr, B])).rows[0].id
  const td = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'D',$2) returning id`, [tr, D])).rows[0].id
  await asUser(B)
  await throws('0029 non si dichiara per conto di un altro', () => db.query(`insert into settlements (trip_id,from_traveler,to_traveler,amount,currency,paid_on) values ($1,$2,$3,10,'EUR','2026-11-28')`, [tr, ta, tb]))
  await throws('0029 importo zero rifiutato', () => db.query(`insert into settlements (trip_id,from_traveler,to_traveler,amount,currency,paid_on) values ($1,$2,$3,0,'EUR','2026-11-28')`, [tr, tb, ta]))
  const sid = (await db.query(`insert into settlements (trip_id,from_traveler,to_traveler,amount,currency,paid_on) values ($1,$2,$3,50,'EUR','2026-11-28') returning id`, [tr, tb, ta])).rows[0].id
  await throws('0029 non si dichiara già confermato', () => db.query(`insert into settlements (trip_id,from_traveler,to_traveler,amount,currency,paid_on,status) values ($1,$2,$3,5,'EUR','2026-11-28','confermato')`, [tr, tb, ta]))
  check('0029 il mittente vede la sua richiesta', (await db.query(`select 1 from settlements where id=$1`, [sid])).rows.length === 1)
  await throws('0029 il mittente non conferma da sé', () => db.query(`select decide_settlement($1, true, null)`, [sid]))
  await asUser(D)
  check('0029 un terzo non vede il rimborso', (await db.query(`select 1 from settlements where id=$1`, [sid])).rows.length === 0)
  await throws('0029 un terzo non lo decide', () => db.query(`select decide_settlement($1, true, null)`, [sid]))
  check('0029 un terzo non vede nemmeno i confermati finché non lo sono', (await db.query(`select 1 from my_confirmed_settlements()`)).rows.length === 0)
  await asUser(A)
  const v = (await db.query(`select balance_version($1) v`, [tr])).rows[0].v
  await throws('0029 conferma bloccata se i saldi sono cambiati', () => db.query(`select decide_settlement($1, true, 'versione-vecchia')`, [sid]))
  check('0029 la richiesta resta in attesa', (await db.query(`select status from settlements where id=$1`, [sid])).rows[0].status === 'in_attesa')
  await db.query(`select decide_settlement($1, true, $2)`, [sid, v])
  await db.query(`select decide_settlement($1, true, $2)`, [sid, v])
  const done = (await db.query(`select status, decided_by from settlements where id=$1`, [sid])).rows[0]
  check('0029 confermato, con chi ha deciso', done.status === 'confermato' && done.decided_by === A)
  check('0029 la conferma ripetuta non cambia nulla', (await db.query(`select count(*)::int n from my_confirmed_settlements()`)).rows[0].n === 1)
  await throws('0029 una volta confermato non si rifiuta', () => db.query(`select decide_settlement($1, false, null)`, [sid]))
  check('0029 la versione dei saldi cambia dopo la conferma', (await db.query(`select balance_version($1) v`, [tr])).rows[0].v !== v)
  await asUser(D)
  check('0029 i saldi di tutti vedono il confermato', (await db.query(`select 1 from my_confirmed_settlements()`)).rows.length === 1)
  await asUser(B)
  const s2 = (await db.query(`insert into settlements (trip_id,from_traveler,to_traveler,amount,currency,paid_on) values ($1,$2,$3,5,'EUR','2026-11-29') returning id`, [tr, tb, ta])).rows[0].id
  await db.query(`select cancel_settlement($1)`, [s2])
  check('0029 il mittente annulla', (await db.query(`select status from settlements where id=$1`, [s2])).rows[0].status === 'annullato')
  await asUser(A)
  await throws('0029 un annullato non si conferma', () => db.query(`select decide_settlement($1, true, null)`, [s2]))
  await asUser(null, 'postgres')
  const s3 = (await db.query(`insert into settlements (trip_id,from_traveler,to_traveler,amount,currency,paid_on) values ($1,$2,$3,7,'EUR','2026-11-30') returning id`, [tr, tb, ta])).rows[0].id
  await asUser(A)
  await db.query(`select decide_settlement($1, false, null)`, [s3])
  check('0029 il destinatario rifiuta', (await db.query(`select status from settlements where id=$1`, [s3])).rows[0].status === 'rifiutato')
  await asUser(C)
  check('0029 un non membro non vede nulla', (await db.query(`select 1 from settlements where trip_id=$1`, [tr])).rows.length === 0 && (await db.query(`select balance_version($1) v`, [tr])).rows[0].v === null)
  await asUser(A)
}

// pagamenti senza doppia conferma (0047): valgono subito, il destinatario contesta, «Bilancia» è di gruppo
await asUser(null, 'postgres')
{
  const D = '44444444-4444-4444-4444-444444444444'
  const tr = (await db.query(`insert into trips (title, owner_id) values ('Pagamenti', $1) returning id`, [A])).rows[0].id
  for (const u of [B, D]) await db.query(`insert into trip_members (trip_id,user_id,role) values ($1,$2,'editor') on conflict do nothing`, [tr, u])
  const ta = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'A',$2) returning id`, [tr, A])).rows[0].id
  const tb = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'B',$2) returning id`, [tr, B])).rows[0].id
  const td = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'D',$2) returning id`, [tr, D])).rows[0].id
  const row = (f, t, amount, extra = {}) => ({ from: f, to: t, amount, currency: 'EUR', paid_on: '2026-11-28', ...extra })
  const dichiara = (rows) => db.query(`select declare_settlements($1, $2::jsonb) g`, [tr, JSON.stringify(rows)])
  await asUser(B)
  await throws('0047 non si registra per conto di altri', () => dichiara([row(ta, td, 10)]))
  await throws('0047 importo zero rifiutato', () => dichiara([row(tb, ta, 0)]))
  await throws('0047 le righe riguardano le stesse due persone', () => dichiara([row(tb, ta, 10), row(tb, td, 5)]))
  const g1 = (await dichiara([row(tb, ta, 40)])).rows[0].g
  const single = (await db.query(`select id, status, group_id, compensation from settlements where group_id=$1`, [g1])).rows[0]
  check('0047 il pagamento vale subito', single.status === 'confermato' && single.compensation === false)
  await asUser(D)
  check('0047 i saldi di tutti vedono il pagamento', (await db.query(`select 1 from my_confirmed_settlements() where id=$1`, [single.id])).rows.length === 1)
  await throws('0047 un terzo non lo contesta', () => db.query(`select dispute_settlement($1)`, [single.id]))
  await asUser(A)
  await db.query(`select dispute_settlement($1)`, [single.id])
  await db.query(`select dispute_settlement($1)`, [single.id])
  check('0047 il destinatario contesta', (await db.query(`select status from settlements where id=$1`, [single.id])).rows[0].status === 'contestato')
  check('0047 il contestato non conta più nei saldi', (await db.query(`select 1 from my_confirmed_settlements() where id=$1`, [single.id])).rows.length === 0)
  await asUser(B)
  await throws('0047 un contestato non si ritira', () => db.query(`select cancel_settlement($1)`, [single.id]))
  // bilancia: compensazioni e pagamento in un gruppo, annullabile da chi l'ha registrato, contestabile da entrambe le persone
  const g2 = (await dichiara([row(ta, tb, 30, { compensation: true }), row(tb, ta, 30, { compensation: true }), row(tb, ta, 10)])).rows[0].g
  check('0047 la bilancia registra tutte le righe insieme', (await db.query(`select count(*)::int n from settlements where group_id=$1 and status='confermato'`, [g2])).rows[0].n === 3)
  await asUser(A)
  await db.query(`select dispute_settlement(id) from settlements where group_id=$1 and compensation limit 1`, [g2])
  check('0047 contestare una bilancia le contesta tutte', (await db.query(`select count(*)::int n from settlements where group_id=$1 and status='contestato'`, [g2])).rows[0].n === 3)
  await asUser(B)
  const g3 = (await dichiara([row(tb, ta, 5)])).rows[0].g
  await db.query(`select cancel_settlement(id) from settlements where group_id=$1`, [g3])
  check('0047 chi lo ha registrato lo ritira', (await db.query(`select status from settlements where group_id=$1`, [g3])).rows[0].status === 'annullato')
  const g4 = (await dichiara([row(tb, ta, 7)])).rows[0].g
  await asUser(A)
  await throws('0047 il destinatario non ritira un pagamento di altri', () => db.query(`select cancel_settlement(id) from settlements where group_id=$1`, [g4]))
  await asUser(C)
  await throws('0047 un non membro non registra niente', () => db.query(`select declare_settlements($1, $2::jsonb)`, [tr, JSON.stringify([row(tb, ta, 1)])]))
  // 0048: i pagamenti di una spesa cancellata non contano più; in una bilancia saltano tutte le compensazioni del gruppo
  await asUser(A)
  const spesa = async (label) => (await db.query(`insert into expenses (trip_id,label,amount,currency,paid_by) values ($1,$2,58,'EUR',$3) returning id`, [tr, label, ta])).rows[0].id
  const e1 = await spesa('Prova'), e2 = await spesa('Altra'), e3 = await spesa('Terza')
  await asUser(B)
  const g5 = (await dichiara([row(tb, ta, 29, { expense_id: e1 })])).rows[0].g
  const p5 = (await db.query(`select id from settlements where group_id=$1`, [g5])).rows[0].id
  const g6 = (await dichiara([row(tb, ta, 20, { expense_id: e2, compensation: true }), row(ta, tb, 20, { expense_id: e3, compensation: true }), row(tb, ta, 9, { expense_id: e2 })])).rows[0].g
  const r6 = (await db.query(`select id, compensation from settlements where group_id=$1`, [g6])).rows
  const tutti6 = r6.map((x) => x.id), vero6 = r6.filter((x) => !x.compensation).map((x) => x.id)
  const conta = async (ids) => (await db.query(`select count(*)::int n from my_confirmed_settlements() where id = any($1)`, [ids])).rows[0].n
  await asUser(D) // un terzo: vede solo i confermati
  check('0048 prima di cancellare il pagamento conta', (await conta([p5])) === 1 && (await conta(tutti6)) === 3)
  await asUser(A)
  await db.query(`update expenses set deleted_at=now() where id = any($1)`, [[e1, e3]])
  await asUser(D)
  check('0048 il pagamento di una spesa cancellata non conta', (await conta([p5])) === 0)
  check('0048 una compensazione cancellata toglie tutte quelle del gruppo, resta il pagamento vero', (await conta(tutti6)) === 1 && (await conta(vero6)) === 1)
  await asUser(A)
  await db.query(`update expenses set deleted_at=null where id = any($1)`, [[e1, e3]])
  await asUser(D)
  check('0048 se la spesa torna, torna anche il pagamento', (await conta([p5])) === 1 && (await conta(tutti6)) === 3)
  await asUser(A)
}

// documenti (0030): tre visibilità, solo chi ha caricato le cambia, anche il file nel bucket segue il documento
await asUser(null, 'postgres')
{
  await db.exec(`insert into auth.users values ('44444444-4444-4444-4444-444444444444','d@test.it') on conflict do nothing`)
  const D = '44444444-4444-4444-4444-444444444444'
  const td0 = (await db.query(`insert into trips (title, owner_id) values ('Documenti', $1) returning id`, [A])).rows[0].id
  for (const u of [B, D]) await db.query(`insert into trip_members (trip_id,user_id,role) values ($1,$2,'editor') on conflict do nothing`, [td0, u])
  const tB = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'B',$2) returning id`, [td0, B])).rows[0].id
  await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'D',$2)`, [td0, D])
  await db.query(`insert into storage.buckets values ('bookings','bookings',false) on conflict do nothing`)
  await db.exec(`grant select, insert, update, delete on storage.objects to authenticated`)
  await asUser(A)
  const mk = async (vis, name) => {
    const id = (await db.query(`insert into documents (trip_id,file_path,name,visibility) values ($1,$2,$3,$4) returning id`, [td0, `${td0}/doc/${name}`, name, vis])).rows[0].id
    await db.query(`insert into storage.objects (bucket_id,name) values ('bookings',$1)`, [`${td0}/doc/${name}`])
    return id
  }
  const dAll = await mk('all', 'tutti.pdf')
  const dSel = await mk('selected', 'biglietto.pdf')
  const dPriv = await mk('private', 'passaporto.pdf')
  await db.query(`insert into document_access (document_id,traveler_id) values ($1,$2)`, [dSel, tB])
  await db.query(`insert into document_links (document_id,kind,ref_id) values ($1,'flight',gen_random_uuid()),($1,'stay',gen_random_uuid())`, [dAll])
  check('0030 chi carica vede tutti i suoi documenti', (await db.query(`select 1 from documents where trip_id=$1`, [td0])).rows.length === 3)
  check('0030 un documento ha più collegamenti, un solo file', (await db.query(`select 1 from document_links where document_id=$1`, [dAll])).rows.length === 2)
  await throws('0030 stesso file due volte rifiutato', () => db.query(`insert into documents (trip_id,file_path,name) values ($1,$2,'copia')`, [td0, `${td0}/doc/tutti.pdf`]))
  await asUser(B)
  const seen = (await db.query(`select name from documents where trip_id=$1 order by name`, [td0])).rows.map((r) => r.name)
  check('0030 B (selezionato) vede Tutti e il suo, non il privato', seen.join() === 'biglietto.pdf,tutti.pdf', seen.join())
  check('0030 B non vede il file privato nel bucket', (await db.query(`select name from storage.objects where bucket_id='bookings' and name like '%passaporto%'`)).rows.length === 0)
  check('0030 B vede il file del documento a cui ha accesso', (await db.query(`select name from storage.objects where name like '%biglietto%'`)).rows.length === 1)
  check('0030 B non vede i collegamenti del privato', (await db.query(`select 1 from document_links where document_id=$1`, [dPriv])).rows.length === 0)
  await db.query(`update documents set visibility='all' where id=$1`, [dPriv])
  check('0030 solo chi ha caricato cambia la visibilità', (await db.query(`select 1 from documents where id=$1`, [dPriv])).rows.length === 0)
  await db.query(`update documents set visibility='private' where id=$1`, [dSel])
  await asUser(A)
  check('0030 B non ha alterato il documento di A', (await db.query(`select visibility from documents where id=$1`, [dSel])).rows[0].visibility === 'selected')
  await throws('0030 B non aggiunge accessi a un documento altrui', async () => { await asUser(B); await db.query(`insert into document_access (document_id,traveler_id) values ($1,$2)`, [dAll, tB]) })
  await asUser(D)
  const seenD = (await db.query(`select name from documents where trip_id=$1`, [td0])).rows.map((r) => r.name)
  check('0030 D (non selezionato) vede solo Tutti', seenD.join() === 'tutti.pdf', seenD.join())
  check('0030 D non vede il file del biglietto nel bucket (anche conoscendo il nome)', (await db.query(`select 1 from storage.objects where name=$1`, [`${td0}/doc/biglietto.pdf`])).rows.length === 0)
  await db.query(`delete from storage.objects where name=$1`, [`${td0}/doc/tutti.pdf`])
  await asUser(A)
  check('0030 D non cancella il file di un altro', (await db.query(`select 1 from storage.objects where name=$1`, [`${td0}/doc/tutti.pdf`])).rows.length === 1)
  await asUser(C)
  check('0030 un non membro non vede documenti né file', (await db.query(`select 1 from documents where trip_id=$1`, [td0])).rows.length === 0 && (await db.query(`select 1 from storage.objects where name like $1`, [`${td0}%`])).rows.length === 0)
  // file di prima, senza documento: restano dei membri
  await asUser(A)
  await db.query(`insert into storage.objects (bucket_id,name) values ('bookings',$1)`, [`${td0}/vecchio.pdf`])
  await asUser(D)
  check('0030 un file senza documento resta visibile ai membri', (await db.query(`select 1 from storage.objects where name=$1`, [`${td0}/vecchio.pdf`])).rows.length === 1)
  await asUser(A)
}

// partecipanti e inviti (0027): solo il creatore invita, chi è invitato non vede nulla finché non accetta
await asUser(null, 'postgres')
{
  await db.exec(`insert into auth.users values ('44444444-4444-4444-4444-444444444444','d@test.it') on conflict do nothing`)
  const D = '44444444-4444-4444-4444-444444444444'
  const ti = (await db.query(`insert into trips (title, owner_id) values ('Inviti', $1) returning id`, [A])).rows[0].id
  await db.query(`insert into trip_members (trip_id,user_id,role) values ($1,$2,'editor') on conflict do nothing`, [ti, B])
  await asUser(B)
  await throws('0027 un partecipante non invita', () => db.query(`insert into trip_invites (trip_id,email) values ($1,'c@test.it')`, [ti]))
  await asUser(A)
  const inv = (await db.query(`insert into trip_invites (trip_id,email) values ($1,' C@Test.it ') returning id, email, status`, [ti])).rows[0]
  check('0027 il creatore invita (email normalizzata, stato Inviato)', inv.email === 'c@test.it' && inv.status === 'inviato')
  await throws('0027 invito doppio rifiutato', () => db.query(`insert into trip_invites (trip_id,email) values ($1,'c@test.it')`, [ti]))
  await throws('0027 chi è già nel viaggio non si invita', () => db.query(`insert into trip_invites (trip_id,email) values ($1,'b@test.it')`, [ti]))
  await asUser(B)
  check('0027 un partecipante vede gli inviti del viaggio', (await db.query(`select 1 from trip_invites where trip_id=$1`, [ti])).rows.length === 1)
  await asUser(C)
  check('0027 chi è invitato non vede il viaggio', (await db.query(`select 1 from trips where id=$1`, [ti])).rows.length === 0)
  check('0027 chi è invitato non vede la tabella inviti', (await db.query(`select 1 from trip_invites where trip_id=$1`, [ti])).rows.length === 0)
  check('0027 ma vede il proprio invito con my_invites()', (await db.query(`select 1 from my_invites() where id=$1`, [inv.id])).rows.length === 1)
  await asUser(D)
  check('0027 un altro utente non vede inviti altrui', (await db.query(`select 1 from my_invites()`)).rows.length === 0)
  await throws('0027 un altro utente non risponde a un invito altrui', () => db.query(`select respond_invite($1, true)`, [inv.id]))
  await asUser(C)
  const joined = (await db.query(`select respond_invite($1, true) t`, [inv.id])).rows[0].t
  check('0027 accettando entra nel viaggio come partecipante', joined === ti && (await db.query(`select 1 from trip_members where trip_id=$1 and user_id=$2 and role='editor'`, [ti, C])).rows.length === 1)
  check('0027 ha il suo viaggiatore e vede il viaggio', (await db.query(`select 1 from trip_travelers where trip_id=$1 and user_id=$2 and deleted_at is null`, [ti, C])).rows.length === 1 && (await db.query(`select 1 from trips where id=$1`, [ti])).rows.length === 1)
  await throws('0027 non si accetta due volte', () => db.query(`select respond_invite($1, true)`, [inv.id]))
  await asUser(A)
  const inv2 = (await db.query(`insert into trip_invites (trip_id,email) values ($1,'d@test.it') returning id`, [ti])).rows[0].id
  await asUser(D)
  await db.query(`select respond_invite($1, false)`, [inv2])
  check('0027 rifiutando non entra nel viaggio', (await db.query(`select status from trip_invites where id=$1`, [inv2]).catch(() => ({ rows: [] }))).rows.length === 0 && (await db.query(`select 1 from trips where id=$1`, [ti])).rows.length === 0)
  await asUser(null, 'postgres')
  check('0027 stato Rifiutato registrato', (await db.query(`select status from trip_invites where id=$1`, [inv2])).rows[0].status === 'rifiutato')
  await db.query(`update trip_invites set status='inviato', expires_at = now() - interval '1 day' where id=$1`, [inv2])
  await asUser(D)
  check('0027 un invito scaduto non compare', (await db.query(`select 1 from my_invites()`)).rows.length === 0)
  await throws('0027 un invito scaduto non si accetta', () => db.query(`select respond_invite($1, true)`, [inv2]))
  await asUser(A)
  await throws('0027 il creatore non si toglie dai partecipanti', async () => { const r = await db.query(`delete from trip_members where trip_id=$1 and user_id=$2 returning 1`, [ti, A]); if (r.rows.length === 0) throw new Error('nessuna riga eliminata') })
  await db.query(`delete from trip_members where trip_id=$1 and user_id=$2`, [ti, B])
  check('0027 il creatore rimuove un partecipante', (await db.query(`select 1 from trip_members where trip_id=$1 and user_id=$2`, [ti, B])).rows.length === 0)
  await asUser(B)
  check('0027 chi è rimosso non vede più il viaggio', (await db.query(`select 1 from trips where id=$1`, [ti])).rows.length === 0)
  await asUser(A)
}

// prenotazioni ↔ tappe (0031)
await asUser(A)
{
  const d = (await db.query(`insert into days (trip_id,date,city) values ($1,'2026-12-01','Kyoto') returning id`, [t8])).rows[0].id
  const it = (await db.query(`insert into day_items (trip_id,day_id,title,position) values ($1,$2,'Cena',1) returning id`, [t8, d])).rows[0].id
  const bk = (await db.query(`insert into bookings (trip_id,type,title,status,provider) values ($1,'restaurant','Tavolo','to_confirm','Gion Karyo') returning id`, [t8])).rows[0].id
  await db.query(`insert into booking_items (booking_id,day_item_id,trip_id) values ($1,$2,$3)`, [bk, it, t8])
  check('0031 il proprietario collega una prenotazione a una tappa', (await db.query(`select 1 from booking_items where trip_id=$1`, [t8])).rows.length === 1)
  await throws('0031 stato sconosciuto rifiutato', () => db.query(`insert into bookings (trip_id,type,title,status) values ($1,'other','X','boh')`, [t8]))
  await db.query(`delete from day_items where id=$1`, [it])
  check('0031 eliminando la tappa resta la prenotazione', (await db.query(`select 1 from bookings where id=$1`, [bk])).rows.length === 1 && (await db.query(`select 1 from booking_items where booking_id=$1`, [bk])).rows.length === 0)
  await asUser(C)
  await throws('0031 un non membro non collega', () => db.query(`insert into booking_items (booking_id,day_item_id,trip_id) values ($1,gen_random_uuid(),$2)`, [bk, t8]))
  await asUser(A)
}

// orari vincolati (0032)
await asUser(A)
{
  const d = (await db.query(`insert into days (trip_id,date,city) values ($1,'2026-12-02','Osaka') returning id`, [t8])).rows[0].id
  const it = (await db.query(`insert into day_items (trip_id,day_id,title,position) values ($1,$2,'Cena',1) returning id, time_lock`, [t8, d])).rows[0]
  check('0032 le tappe nascono flessibili', it.time_lock === 'flexible')
  await db.query(`update day_items set time_lock='locked', lock_source='booking', lock_changed_by=$2, lock_changed_at=now() where id=$1`, [it.id, A])
  check('0032 il proprietario vincola una tappa', (await db.query(`select 1 from day_items where id=$1 and time_lock='locked'`, [it.id])).rows.length === 1)
  await throws('0032 valore di vincolo sconosciuto rifiutato', () => db.query(`update day_items set time_lock='boh' where id=$1`, [it.id]))
  await throws('0032 tipo di orario sconosciuto rifiutato', () => db.query(`insert into bookings (trip_id,type,title,time_kind) values ($1,'other','X','boh')`, [t8]))
}

// margini e alloggio del giorno (0033)
await asUser(A)
{
  const d = (await db.query(`insert into days (trip_id,date,city,margin_min) values ($1,'2026-12-03','Nara',15) returning id, exclude_stay`, [t8])).rows[0]
  check('0033 margine del giorno e alloggio escluso di default a no', d.exclude_stay === false)
  await db.query(`update trips set default_margin_min=30 where id=$1`, [t8])
  await throws('0033 margine fuori scala rifiutato', () => db.query(`update days set margin_min=999 where id=$1`, [d.id]))
}

// alloggi: ospiti e contatti (0034)
await asUser(A)
{
  const st = (await db.query(`insert into stays (trip_id,name,check_in,check_out,guests,phone,email) values ($1,'Ryokan','2026-12-01','2026-12-03',2,'+81 75 000','info@ryokan.jp') returning participants`, [t8])).rows[0]
  check('0034 ospiti e contatti salvati, partecipanti vuoti di default', Array.isArray(st.participants) && st.participants.length === 0)
  await throws('0034 ospiti fuori scala rifiutati', () => db.query(`insert into stays (trip_id,name,check_in,check_out,guests) values ($1,'X','2026-12-01','2026-12-03',0)`, [t8]))
}

// trasporti: terminal (0035)
await asUser(A)
{
  const tr = (await db.query(`insert into transports (trip_id,from_label,to_label,mode,terminal,platform,operator) values ($1,'Kyoto','Osaka','train','T2','4','JR') returning terminal`, [t8])).rows[0]
  check('0035 il terminal del trasporto si salva', tr.terminal === 'T2')
}

// viaggi archiviati (0036)
await asUser(A)
{
  await db.query(`update trips set archived_at=now() where id=$1`, [t8])
  check('0036 il proprietario archivia e vede ancora il viaggio', (await db.query(`select 1 from trips where id=$1 and archived_at is not null`, [t8])).rows.length === 1)
  await db.query(`update trips set archived_at=null where id=$1`, [t8])
  check('0036 ripristino', (await db.query(`select 1 from trips where id=$1 and archived_at is null`, [t8])).rows.length === 1)
}

// registro delle modifiche (0037)
await asUser(A)
{
  const p = (await db.query(`insert into places (trip_id,name) values ($1,'Fushimi Inari') returning id`, [t8])).rows[0].id
  await db.query(`update places set city='Kyoto' where id=$1`, [p])
  await db.query(`update places set deleted_at=now() where id=$1`, [p])
  const log = (await db.query(`select action, summary->>'title' as title from activity_log where row_id=$1 order by id`, [p])).rows
  check('0037 inserimento, modifica ed eliminazione sono registrati', log.map((x) => x.action).join() === 'insert,update,delete' && log[0].title === 'Fushimi Inari')
  await asUser(null, 'postgres')
  await db.query(`insert into checklist_items (trip_id,text,owner_id) values ($1,'Segreto',$2)`, [t8, A])
  check('0037 la checklist personale non finisce nel registro', (await db.query(`select 1 from activity_log where summary->>'title'='Segreto'`)).rows.length === 0)
  await asUser(C)
  check('0037 un non membro non legge il registro', (await db.query(`select 1 from activity_log where trip_id=$1`, [t8])).rows.length === 0)
  await throws('0037 nessuno scrive nel registro a mano', () => db.query(`insert into activity_log (trip_id,table_name,row_id,action) values ($1,'places',gen_random_uuid(),'insert')`, [t8]))
  await asUser(A)
}

// luoghi: categorie dell'account, preferenze private (0038)
await asUser(A)
{
  await db.query(`insert into user_place_categories (label) values ('Onsen')`)
  check('0038 la mia categoria si salva', (await db.query(`select 1 from user_place_categories where label='Onsen'`)).rows.length === 1)
  const pl = (await db.query(`insert into places (trip_id,name,website) values ($1,'Gion','https://gion.example') returning id`, [t8])).rows[0].id
  await db.query(`insert into place_prefs (place_id,pref) values ($1,'must')`, [pl])
  await asUser(B)
  check('0038 le categorie degli altri non si vedono', (await db.query(`select 1 from user_place_categories`)).rows.length === 0)
  check('0038 la preferenza è privata', (await db.query(`select 1 from place_prefs`)).rows.length === 0)
  await throws('0038 non scrivo la preferenza per un altro', () => db.query(`insert into place_prefs (place_id,user_id,pref) values ($1,$2,'if_time')`, [pl, A]))
  await asUser(A)
}

// visualizzatori e costi privati (0049): il visualizzatore vede il viaggio ma niente soldi, documenti, checklist, prenotazioni
await asUser(null, 'postgres')
{
  const E = '55555555-5555-5555-5555-555555555555', F = '66666666-6666-6666-6666-666666666666'
  await db.exec(`insert into auth.users values ('${E}','e@test.it'),('${F}','f@test.it') on conflict do nothing`)
  const tr = (await db.query(`insert into trips (title, owner_id) values ('Visualizzatori', $1) returning id`, [A])).rows[0].id
  await db.query(`insert into trip_members (trip_id,user_id,role) values ($1,$2,'editor'),($1,$3,'viewer') on conflict do nothing`, [tr, B, E])
  const ta = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'A',$2) returning id`, [tr, A])).rows[0].id
  await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'B',$2)`, [tr, B])
  await asUser(A)
  const st = (await db.query(`insert into stays (trip_id,name,check_in,check_out,total_cost,paid,paid_by) values ($1,'Hotel','2026-11-22','2026-11-24',500,true,$2) returning id`, [tr, ta])).rows[0].id
  const fl = (await db.query(`insert into flights (trip_id,title,cost,paid) values ($1,'Andata',300,true) returning id`, [tr])).rows[0].id
  const tp = (await db.query(`insert into transports (trip_id,from_label,to_label,mode,cost,bought) values ($1,'Tokyo','Kyoto','train',20,true) returning id`, [tr])).rows[0].id
  const day = (await db.query(`insert into days (trip_id,date) values ($1,'2026-11-22') returning id`, [tr])).rows[0].id
  const p1 = (await db.query(`insert into places (trip_id,name,est_cost) values ($1,'Tempio',10) returning id`, [tr])).rows[0].id
  await db.query(`insert into places (trip_id,name) values ($1,'Solo in lista')`, [tr])
  await db.query(`insert into day_items (trip_id,day_id,place_id,title,cost) values ($1,$2,$3,'Visita',15)`, [tr, day, p1])
  await db.query(`update trips set budget_limit = 2000 where id = $1`, [tr])
  await db.query(`insert into expenses (trip_id,label,amount,currency,paid_by) values ($1,'Cena',40,'EUR',$2)`, [tr, ta])
  await db.query(`insert into checklist_items (trip_id,text) values ($1,'Passaporto')`, [tr])
  await db.query(`insert into bookings (trip_id,title) values ($1,'Museo')`, [tr])
  await db.query(`insert into budget_items (trip_id,label,amount,currency) values ($1,'Cene',100,'EUR')`, [tr])
  await db.query(`insert into documents (trip_id,file_path,name,visibility) values ($1,$2,'tutti.pdf','all')`, [tr, `${tr}/doc/tutti.pdf`])
  await db.query(`insert into ticket_codes (trip_id,kind,ref_id,file_path) values ($1,'flight',$2,$3)`, [tr, fl, `${tr}/codici/qr.png`])
  const costo = async (kind, id) => (await db.query(`select data from trip_costs where kind=$1 and ref_id=$2`, [kind, id])).rows[0]?.data
  check('0049 i costi esistenti e nuovi finiscono nei costi privati', (await costo('stay', st))?.total_cost === 500 && (await costo('flight', fl))?.cost === 300 && (await costo('transport', tp))?.bought === true && (await costo('place', p1))?.est_cost === 10 && (await costo('trip', tr))?.budget_limit === 2000)
  await db.query(`update stays set paid=false where id=$1`, [st])
  check('0049 una modifica aggiorna solo la sua colonna', (await costo('stay', st))?.paid === false && (await costo('stay', st))?.total_cost === 500)
  await db.query(`update stays set total_cost=null where id=$1`, [st])
  check('0049 un costo si può anche svuotare', (await costo('stay', st))?.total_cost === null)
  await db.query(`update stays set total_cost=500 where id=$1`, [st])
  check('0049 fase 1: le colonne vecchie restano piene', (await db.query(`select total_cost from stays where id=$1`, [st])).rows[0].total_cost === '500.00')

  await asUser(E)
  const n = async (q, args = [tr]) => (await db.query(q, args)).rows.length
  check('0049 il visualizzatore vede il viaggio, i giorni, le tappe, alloggi, voli e trasporti', (await n(`select 1 from trips where id=$1`)) === 1 && (await n(`select 1 from days where trip_id=$1`)) === 1 && (await n(`select 1 from day_items where trip_id=$1`)) === 1 && (await n(`select 1 from stays where trip_id=$1`)) === 1 && (await n(`select 1 from flights where trip_id=$1`)) === 1 && (await n(`select 1 from transports where trip_id=$1`)) === 1)
  check('0049 dei luoghi vede solo quelli delle tappe', (await n(`select 1 from places where trip_id=$1`)) === 1)
  check('0049 non vede i costi privati', (await n(`select 1 from trip_costs where trip_id=$1`)) === 0)
  check('0049 non vede spese, budget, saldi', (await n(`select 1 from expenses where trip_id=$1`)) === 0 && (await n(`select 1 from budget_items where trip_id=$1`)) === 0 && (await n(`select 1 from my_confirmed_settlements() where trip_id=$1`)) === 0 && (await db.query(`select balance_version($1) v`, [tr])).rows[0].v === null)
  check('0049 non vede checklist, prenotazioni, documenti, registro, inviti', (await n(`select 1 from checklist_items where trip_id=$1`)) === 0 && (await n(`select 1 from bookings where trip_id=$1`)) === 0 && (await n(`select 1 from documents where trip_id=$1`)) === 0 && (await n(`select 1 from activity_log where trip_id=$1`)) === 0 && (await n(`select 1 from trip_invites where trip_id=$1`)) === 0)
  const pe = (await db.query(`select user_id, email, role from trip_people($1)`, [tr])).rows
  check('0049 vede chi c’è, ma non le email degli altri', pe.length === 3 && pe.filter((x) => x.email).length === 1 && pe.find((x) => x.user_id === E)?.role === 'viewer')
  check('0049 vede il codice del biglietto (anche l\u2019immagine), non gli altri file', (await n(`select 1 from ticket_codes where trip_id=$1`)) === 1 && (await db.query(`select can_read_file($1) a, can_read_file($2) b`, [`${tr}/codici/qr.png`, `${tr}/spese/ricevuta.pdf`])).rows[0].a === true && (await db.query(`select can_read_file($1) b`, [`${tr}/spese/ricevuta.pdf`])).rows[0].b === false)
  await throws('0049 il visualizzatore non scrive', () => db.query(`insert into days (trip_id,date) values ($1,'2026-11-23')`, [tr]))
  await throws('0049 non modifica le tappe', async () => { const r = await db.query(`update day_items set title='x' where trip_id=$1 returning 1`, [tr]); if (!r.rows.length) throw new Error('nessuna riga') })
  await throws('0049 non crea voci private nella checklist', () => db.query(`insert into checklist_items (trip_id,text,owner_id) values ($1,'Mia',$2)`, [tr, E]))
  await throws('0049 non invita nessuno', () => db.query(`insert into trip_invites (trip_id,email,role) values ($1,'x@test.it','editor')`, [tr]))

  await asUser(B)
  await throws('0049 fase 1: gli inviti come visualizzatore sono spenti', () => db.query(`insert into trip_invites (trip_id,email,role) values ($1,'f@test.it','viewer')`, [tr]))
  await throws('0049 un partecipante non invita partecipanti', () => db.query(`insert into trip_invites (trip_id,email,role) values ($1,'f@test.it','editor')`, [tr]))
  check('0049 un partecipante vede i costi', (await n(`select 1 from trip_costs where trip_id=$1`)) >= 5)

  // fase 2 (0050): le colonne vecchie si svuotano, gli inviti come visualizzatore si accendono
  await asUser(null, 'postgres')
  const registro = async () => (await db.query(`select count(*)::int n from activity_log where trip_id=$1`, [tr])).rows[0].n
  const prima = await registro()
  await runMigration('0050_costi_solo_privati.sql')
  await runMigration('0050_costi_solo_privati.sql') // si può rilanciare
  const vuote = (await db.query(`select (select total_cost from stays where id=$1) s, (select paid from stays where id=$1) sp, (select cost from flights where id=$2) f, (select bought from transports where id=$3) b, (select est_cost from places where id=$4) p, (select budget_limit from trips where id=$5) l`, [st, fl, tp, p1, tr])).rows[0]
  check('0050 svuota le colonne vecchie e tiene i costi privati', vuote.s === null && vuote.sp === false && vuote.f === null && vuote.b === false && vuote.p === null && vuote.l === null && (await costo('stay', st))?.total_cost === 500 && (await costo('transport', tp))?.bought === true && (await costo('trip', tr))?.budget_limit === 2000)
  check('0050 svuotare non scrive nel registro', (await registro()) === prima)
  await db.exec(`alter table stays disable trigger user; update stays set total_cost = 1 where id = '${st}'; alter table stays enable trigger user`)
  await throws('0050 si ferma se un costo non è copiato uguale', () => runMigration('0050_costi_solo_privati.sql'))
  check('0050 fermandosi non cambia niente', (await db.query(`select total_cost from stays where id=$1`, [st])).rows[0].total_cost === '1.00')
  await db.exec(`alter table stays disable trigger user; update stays set total_cost = null where id = '${st}'; alter table stays enable trigger user`)
  await asUser(A)
  await db.query(`update stays set total_cost=700 where id=$1`, [st])
  const fl2 = (await db.query(`insert into flights (trip_id,title,cost,paid) values ($1,'Ritorno',99,true) returning id`, [tr])).rows[0].id
  const vecchie = (await db.query(`select (select total_cost from stays where id=$1) s, (select cost from flights where id=$2) c, (select paid from flights where id=$2) p`, [st, fl2])).rows[0]
  check('0049 fase 2: i costi restano solo nei costi privati', vecchie.s === null && vecchie.c === null && vecchie.p === false && (await costo('stay', st))?.total_cost === 700 && (await costo('flight', fl2))?.paid === true)
  await asUser(B)
  await db.query(`insert into trip_invites (trip_id,email,role) values ($1,'f@test.it','viewer')`, [tr])
  await asUser(F)
  const inv = (await db.query(`select id, role from my_invites()`)).rows[0]
  check('0049 l’invitato vede il ruolo', inv?.role === 'viewer')
  await db.query(`select respond_invite($1, true)`, [inv.id])
  check('0049 entra come visualizzatore, senza viaggiatore', (await n(`select 1 from trip_travelers where trip_id=$1 and user_id=$2`, [tr, F])) === 0 && (await n(`select 1 from expenses where trip_id=$1`)) === 0)
  await asUser(B)
  await db.query(`select promote_viewer($1, $2)`, [tr, F])
  await asUser(F)
  check('0049 diventato partecipante ha il suo viaggiatore e vede le spese', (await n(`select 1 from trip_travelers where trip_id=$1 and user_id=$2`, [tr, F])) === 1 && (await n(`select 1 from expenses where trip_id=$1`)) === 1)
  await asUser(B)
  await throws('0049 promuovere chi non è visualizzatore non va', () => db.query(`select promote_viewer($1, $2)`, [tr, F]))
  await db.query(`delete from trip_members where trip_id=$1 and user_id=$2`, [tr, E])
  check('0049 un partecipante toglie un visualizzatore', (await db.query(`select 1 from trip_members where trip_id=$1 and user_id=$2`, [tr, E])).rows.length === 0)
  await db.query(`delete from trip_members where trip_id=$1 and user_id=$2`, [tr, F])
  await asUser(null, 'postgres')
  check('0049 ma non un partecipante', (await db.query(`select 1 from trip_members where trip_id=$1 and user_id=$2`, [tr, F])).rows.length === 1)
  await asUser(A)
}

// carta d'imbarco (0051): chiusura del gate per tratta, codice per tratta (null = tutte)
{
  await asUser(null, 'postgres')
  await runMigration('0051_carta_imbarco.sql')
  await runMigration('0051_carta_imbarco.sql') // si può rilanciare
  const tr = (await db.query(`select id from trips limit 1`)).rows[0].id
  const fl = (await db.query(`insert into flights (trip_id,title) values ($1,'Con scalo') returning id`, [tr])).rows[0].id
  await db.query(`insert into flight_legs (trip_id,flight_id,seq,from_airport,to_airport,depart_at,arrive_at,from_tz,to_tz,boarding_time,gate_close) values ($1,$2,1,'FCO','IST','2026-11-21T09:30:00Z','2026-11-21T12:20:00Z','Europe/Rome','Europe/Istanbul','10:50','11:20')`, [tr, fl])
  check('0051 la chiusura del gate si salva', (await db.query(`select gate_close from flight_legs where flight_id=$1`, [fl])).rows[0].gate_close === '11:20')
  await throws('0051 la chiusura vuole «HH:MM»', () => db.query(`update flight_legs set gate_close='11.20' where flight_id=$1`, [fl]))
  await db.query(`insert into ticket_codes (trip_id,kind,ref_id,file_path,leg) values ($1,'flight',$2,'x/qr1.png',1), ($1,'flight',$2,'x/qr.png',null)`, [tr, fl])
  check('0051 un codice per tratta e uno per tutte', (await db.query(`select leg from ticket_codes where ref_id=$1 order by leg nulls last`, [fl])).rows.map((r) => r.leg).join(',') === '1,')
  await throws('0051 la tratta parte da 1', () => db.query(`insert into ticket_codes (trip_id,kind,ref_id,file_path,leg) values ($1,'flight',$2,'x/qr0.png',0)`, [tr, fl]))
  await asUser(A)
}

// alloggi, Wi-Fi e codice d'accesso (0052): privati come i costi, in trip_costs
{
  await asUser(null, 'postgres')
  await runMigration('0052_alloggi_wifi_accesso.sql')
  await runMigration('0052_alloggi_wifi_accesso.sql') // si può rilanciare
  const tr = (await db.query(`select id from trips limit 1`)).rows[0].id
  const st = (await db.query(`insert into stays (trip_id,name,check_in,check_out,total_cost,wifi_name,wifi_password) values ($1,'Casa','2026-11-22','2026-11-24',300,'Rete','segreta') returning id`, [tr])).rows[0].id
  const dati = async () => (await db.query(`select data from trip_costs where kind='stay' and ref_id=$1`, [st])).rows[0]?.data
  check('0052 Wi-Fi e costo finiscono nei dati privati', (await dati())?.wifi_password === 'segreta' && (await dati())?.wifi_name === 'Rete' && (await dati())?.total_cost === 300)
  await db.query(`update stays set access_code='1234' where id=$1`, [st])
  check('0052 una modifica del codice aggiorna solo lui', (await dati())?.access_code === '1234' && (await dati())?.wifi_password === 'segreta')
  await asUser(A)
}

// pagamenti delle spese automatiche (0053): «Ho pagato» e «Bilancia» su card nate da alloggi, voli, trasporti, prenotazioni
{
  await asUser(null, 'postgres')
  await runMigration('0053_pagamenti_spese_automatiche.sql')
  await runMigration('0053_pagamenti_spese_automatiche.sql') // si può rilanciare
  const tr = (await db.query(`insert into trips (title, owner_id) values ('Spese automatiche', $1) returning id`, [A])).rows[0].id
  await db.query(`insert into trip_members (trip_id,user_id,role) values ($1,$2,'editor') on conflict do nothing`, [tr, B])
  const ta = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'A',$2) returning id`, [tr, A])).rows[0].id
  const tb = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'B',$2) returning id`, [tr, B])).rows[0].id
  await asUser(A)
  const st = (await db.query(`insert into stays (trip_id,name,check_in,check_out,total_cost,paid,paid_by) values ($1,'Casa','2026-11-22','2026-11-26',400,true,$2) returning id`, [tr, ta])).rows[0].id
  const fl = (await db.query(`insert into flights (trip_id,title,cost,paid) values ($1,'Andata',300,true) returning id`, [tr])).rows[0].id
  const ex = (await db.query(`insert into expenses (trip_id,label,amount,currency,paid_by) values ($1,'Cena',40,'EUR',$2) returning id`, [tr, ta])).rows[0].id
  const row = (f, t, amount, extra = {}) => ({ from: f, to: t, amount, currency: 'EUR', paid_on: '2026-11-28', ...extra })
  const dichiara = (rows) => db.query(`select declare_settlements($1, $2::jsonb) g`, [tr, JSON.stringify(rows)])
  await asUser(B)
  // la bilancia del bug: card di un alloggio, di un volo e di una spesa registrata, con compensazioni
  const g = (await dichiara([
    row(tb, ta, 150, { source: `stay:${st}`, compensation: true }),
    row(tb, ta, 50, { expense_id: `stay:${st}` }), // app vecchia: la voce in expense_id
    row(ta, tb, 150, { source: `flight:${fl}`, compensation: true }),
    row(tb, ta, 20, { expense_id: ex }),
  ])).rows[0].g
  const righe = (await db.query(`select expense_id, source_kind, source_id from settlements where group_id=$1 order by amount, source_kind nulls last`, [g])).rows
  check('0053 la bilancia con le spese automatiche si registra', righe.length === 4)
  check('0053 la voce della spesa automatica resta legata', righe.filter((r) => r.source_kind === 'stay' && r.source_id === st && r.expense_id === null).length === 2 && righe.some((r) => r.source_kind === 'flight' && r.source_id === fl))
  check('0053 la spesa registrata resta in expense_id', righe.some((r) => r.expense_id === ex && r.source_kind === null))
  await throws('0053 una voce di un altro viaggio non vale', () => dichiara([row(tb, ta, 5, { source: `stay:${ex}` })]))
  await throws('0053 un riferimento strano non vale', () => dichiara([row(tb, ta, 5, { expense_id: 'boh:123' })]))
  const ids = (await db.query(`select id from settlements where group_id=$1`, [g])).rows.map((r) => r.id)
  check('0053 i pagamenti contano nei saldi', (await db.query(`select count(*)::int n from my_confirmed_settlements() where id = any($1)`, [ids])).rows[0].n === 4)
  await asUser(A)
  await db.query(`update stays set deleted_at = now() where id = $1`, [st])
  await asUser(B)
  check('0053 cancellato l\'alloggio, non contano i suoi pagamenti né le compensazioni del gruppo', (await db.query(`select count(*)::int n from my_confirmed_settlements() where id = any($1)`, [ids])).rows[0].n === 1)
  await asUser(A)
}

// budget a persona (0055): ognuno il suo, chi modifica scrive quello di chi non ha account, si vede solo la somma
{
  await asUser(null, 'postgres')
  await runMigration('0055_budget_a_persona.sql')
  await runMigration('0055_budget_a_persona.sql') // si può rilanciare
  const tr = (await db.query(`insert into trips (title, owner_id) values ('Budget', $1) returning id`, [A])).rows[0].id
  await db.query(`insert into trip_members (trip_id,user_id,role) values ($1,$2,'editor'),($1,$3,'viewer') on conflict do nothing`, [tr, B, C])
  const ta = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'A',$2) returning id`, [tr, A])).rows[0].id
  const tb = (await db.query(`insert into trip_travelers (trip_id,name,user_id) values ($1,'B',$2) returning id`, [tr, B])).rows[0].id
  const tn = (await db.query(`insert into trip_travelers (trip_id,name) values ($1,'Senza account') returning id`, [tr])).rows[0].id
  const metti = (who, amount) => db.query(`insert into traveler_budgets (traveler_id, trip_id, amount) values ($1,$2,$3) on conflict (traveler_id) do update set amount = excluded.amount`, [who, tr, amount])
  const totale = async () => (await db.query(`select total::float8 t, persone p, viaggiatori v from trip_budget_totals() where trip_id = $1`, [tr])).rows[0]
  await asUser(A)
  await metti(ta, 1500)
  await metti(tn, 800)
  await throws('0055 non si scrive il budget di un altro con l\'account', () => metti(tb, 10))
  check('0055 si vede il proprio budget e quello di chi non ha account', (await db.query(`select traveler_id from traveler_budgets where trip_id=$1`, [tr])).rows.length === 2)
  await asUser(B)
  await metti(tb, 1200)
  const visti = (await db.query(`select traveler_id from traveler_budgets where trip_id=$1`, [tr])).rows.map((r) => r.traveler_id)
  check('0055 B non vede il budget di A', !visti.includes(ta) && visti.includes(tb))
  const tot = await totale()
  check('0055 il totale è la somma di chi l\'ha messo', tot?.t === 3500 && tot?.p === 3 && tot?.v === 3, JSON.stringify(tot))
  await asUser(C)
  check('0055 il visualizzatore non vede i budget', (await db.query(`select 1 from traveler_budgets where trip_id=$1`, [tr])).rows.length === 0)
  check('0055 il visualizzatore non vede il totale', (await totale()) === undefined)
  await throws('0055 il visualizzatore non scrive un budget', () => metti(tn, 5))
  await asUser(A)
  await db.query(`delete from traveler_budgets where traveler_id=$1`, [ta])
  const dopo = await totale()
  check('0055 tolto un budget il totale scende', dopo?.t === 2000 && dopo?.p === 2, JSON.stringify(dopo))
  await throws('0055 un budget a zero non vale', () => metti(ta, 0))

  // previsto a persona (0056): stesse regole del budget; i previsti di prima si dividono tra i viaggiatori
  await asUser(A)
  const cibo = (await db.query(`insert into expense_categories (trip_id, label, planned) values ($1,'Cibo',100) returning id`, [tr])).rows[0].id
  const vuota = (await db.query(`insert into expense_categories (trip_id, label) values ($1,'Svago') returning id`, [tr])).rows[0].id
  await asUser(null, 'postgres')
  await runMigration('0056_previsto_a_persona.sql')
  await runMigration('0056_previsto_a_persona.sql') // si può rilanciare: non divide di nuovo
  const divisi = (await db.query(`select amount::float8 a from traveler_category_planned where category_id=$1 order by amount desc`, [cibo])).rows.map((r) => r.a)
  check('0056 il previsto di prima si divide tra tutti, i centesimi al primo', JSON.stringify(divisi) === JSON.stringify([33.34, 33.33, 33.33]), JSON.stringify(divisi))
  check('0056 il previsto di prima si toglie dalla categoria', (await db.query(`select planned from expense_categories where id=$1`, [cibo])).rows[0].planned === null)
  const prev = (who, cat, amount) => db.query(`insert into traveler_category_planned (traveler_id, category_id, trip_id, amount) values ($1,$2,$3,$4) on conflict (traveler_id, category_id) do update set amount = excluded.amount`, [who, cat, tr, amount])
  const totCat = async (cat) => (await db.query(`select total::float8 t, chi from trip_category_planned_totals() where category_id = $1`, [cat])).rows[0]
  await asUser(A)
  await prev(ta, vuota, 50)
  await prev(tn, vuota, 20)
  await throws('0056 non si scrive il previsto di un altro con l\'account', () => prev(tb, vuota, 10))
  check('0056 si vede il proprio previsto e quello di chi non ha account', (await db.query(`select traveler_id from traveler_category_planned where category_id=$1`, [vuota])).rows.length === 2)
  await asUser(B)
  await prev(tb, vuota, 30)
  const vistiP = (await db.query(`select traveler_id from traveler_category_planned where trip_id=$1`, [tr])).rows.map((r) => r.traveler_id)
  check('0056 B non vede i previsti di A', !vistiP.includes(ta) && vistiP.includes(tb))
  const tc = await totCat(vuota)
  check('0056 il totale è la somma e dice chi l\'ha messo', tc?.t === 100 && tc?.chi.length === 3, JSON.stringify(tc))
  await throws('0056 un previsto negativo non vale', () => prev(tb, vuota, -1))
  const altroViaggio = (await db.query(`select id from expense_categories where trip_id <> $1 limit 1`, [tr])).rows[0]?.id
  if (altroViaggio) await throws('0056 la categoria deve essere del viaggio', () => prev(tb, altroViaggio, 5))
  await asUser(C)
  check('0056 il visualizzatore non vede i previsti', (await db.query(`select 1 from traveler_category_planned where trip_id=$1`, [tr])).rows.length === 0)
  check('0056 il visualizzatore non vede i totali', (await totCat(vuota)) === undefined)
  await throws('0056 il visualizzatore non scrive un previsto', () => prev(tn, vuota, 5))
  await asUser(A)
}

// pagamenti visti (0057): ognuno legge e scrive solo i suoi, solo nei viaggi a cui partecipa
{
  await asUser(null, 'postgres')
  await runMigration('0057_pagamenti_visti.sql')
  await runMigration('0057_pagamenti_visti.sql') // si può rilanciare
  const tv = (await db.query(`select id from trips where id in (select trip_id from trip_members where user_id=$1) and id in (select trip_id from trip_members where user_id=$2) limit 1`, [A, B])).rows[0].id
  const fuori = (await db.query(`select id from trips where id not in (select trip_id from trip_members where user_id=$1) limit 1`, [B])).rows[0]?.id
  const ref = '99999999-9999-9999-9999-999999999999'
  const segna = (trip) => db.query(`insert into settlement_seen (trip_id, ref) values ($1,$2) on conflict do nothing`, [trip, ref])
  await asUser(A)
  await segna(tv)
  await segna(tv) // la seconda volta non cambia niente
  check('0057 si vede il proprio pagamento visto, una volta', (await db.query(`select user_id from settlement_seen where trip_id=$1`, [tv])).rows.length === 1)
  await throws('0057 non si segna per un altro', () => db.query(`insert into settlement_seen (user_id, trip_id, ref) values ($1,$2,$3)`, [B, tv, ref]))
  await asUser(B)
  check('0057 B non vede i visti di A', (await db.query(`select 1 from settlement_seen where trip_id=$1`, [tv])).rows.length === 0)
  await segna(tv)
  check('0057 B segna il suo', (await db.query(`select 1 from settlement_seen where trip_id=$1`, [tv])).rows.length === 1)
  await db.query(`delete from settlement_seen where trip_id=$1`, [tv])
  await asUser(A)
  check('0057 B toglie solo i suoi', (await db.query(`select 1 from settlement_seen where trip_id=$1`, [tv])).rows.length === 1)
  if (fuori) {
    await asUser(B)
    await throws('0057 non si segna in un viaggio a cui non si partecipa', () => segna(fuori))
  }
  await asUser(null, 'postgres')
  const pub = (await db.query(`select count(*)::int n from pg_publication_tables where pubname='supabase_realtime' and tablename in ('settlement_seen','traveler_budgets')`)).rows[0].n
  const conPub = (await db.query(`select count(*)::int n from pg_publication where pubname='supabase_realtime'`)).rows[0].n
  check('0057 visti e budget a persona nel tempo reale', conPub === 0 || pub === 2, String(pub))
  await asUser(A)
}

// posti dei trasporti (0058) e versamenti e divisione delle voci (0059): privati per alloggi, voli e trasporti
{
  await asUser(null, 'postgres')
  await runMigration('0058_trasporti_posti.sql')
  await runMigration('0059_versamenti_divisione_voci.sql')
  await runMigration('0059_versamenti_divisione_voci.sql') // si può rilanciare
  const tr = (await db.query(`select id from trips limit 1`)).rows[0].id
  const quote = JSON.stringify([{ travelerId: 'a', percent: 70 }, { travelerId: 'b', percent: 30 }])
  const versati = JSON.stringify([{ travelerId: 'a', amount: 300 }, { travelerId: 'b', amount: 100 }])
  const tp = (await db.query(`insert into transports (trip_id,from_label,to_label,mode,currency,scope,bought,cost,seats,split_mode,split_shares,payer_amounts) values ($1,'A','B','train','EUR','total',true,400,'12A','percent',$2::jsonb,$3::jsonb) returning id`, [tr, quote, versati])).rows[0].id
  const dati = async (kind, id) => (await db.query(`select data from trip_costs where kind=$1 and ref_id=$2`, [kind, id])).rows[0]?.data
  const riga = (await db.query(`select seats, split_mode, split_shares, payer_amounts from transports where id=$1`, [tp])).rows[0]
  const d = await dati('transport', tp)
  check('0058 i posti restano nella riga (non sono privati)', riga.seats === '12A')
  check('0059 versamenti e divisione finiscono nei dati privati', d?.split_mode === 'percent' && d?.split_shares?.[0]?.percent === 70 && d?.payer_amounts?.[1]?.amount === 100)
  const separati = (await db.query(`select public.costi_separati() s`)).rows[0].s
  check('0059 e nella riga restano vuoti', !separati || (riga.split_mode === null && riga.split_shares === null && riga.payer_amounts === null))
  await db.query(`update transports set payer_amounts=null where id=$1`, [tp])
  const d2 = await dati('transport', tp)
  check('0059 svuotare i versamenti aggiorna solo loro', d2?.payer_amounts === null && d2?.split_mode === 'percent')
  const st = (await db.query(`insert into stays (trip_id,name,check_in,check_out,total_cost,split_mode,split_shares) values ($1,'Casa','2026-11-22','2026-11-24',300,'fixed',$2::jsonb) returning id`, [tr, JSON.stringify([{ travelerId: 'a', amount: 300 }])])).rows[0].id
  check('0059 anche per gli alloggi', (await dati('stay', st))?.split_mode === 'fixed')
  const fl = (await db.query(`insert into flights (trip_id,title,cost,paid,payer_amounts) values ($1,'Volo',200,true,$2::jsonb) returning id`, [tr, versati])).rows[0].id
  check('0059 anche per i voli', (await dati('flight', fl))?.payer_amounts?.length === 2)
  // nelle prenotazioni le colonne restano nella riga (le leggono solo i partecipanti) e il vincolo vale; negli altri il valore
  // va nei dati privati e l'app ignora un modo sconosciuto (leggiDivisione)
  const bk = (await db.query(`insert into bookings (trip_id,type,title,split_mode,split_shares) values ($1,'restaurant','Cena','percent',$2::jsonb) returning id`, [tr, quote])).rows[0].id
  check('0059 nelle prenotazioni restano nella riga', (await db.query(`select split_mode from bookings where id=$1`, [bk])).rows[0].split_mode === 'percent')
  await throws('0059 un modo di divisione sconosciuto non entra', () => db.query(`update bookings set split_mode='boh' where id=$1`, [bk]))
  await asUser(A)
}

// la bici come mezzo tra le tappe (0060): ammessa nel viaggio e nella tappa, gli altri valori restano validi, uno sconosciuto no
{
  await asUser(null, 'postgres')
  await runMigration('0060_spostamenti_bici.sql')
  await runMigration('0060_spostamenti_bici.sql') // si può rilanciare
  const tr = (await db.query(`select id from trips limit 1`)).rows[0].id
  const tp = (await db.query(`select id from day_items limit 1`)).rows[0].id
  await db.query(`update trips set move_mode='bike' where id=$1`, [tr])
  check('0060 la bici è un mezzo del viaggio', (await db.query(`select move_mode from trips where id=$1`, [tr])).rows[0].move_mode === 'bike')
  await db.query(`update trips set move_mode='car' where id=$1`, [tr])
  await db.query(`update day_items set arrive_mode='bike', arrive_minutes=12 where id=$1`, [tp])
  check('0060 la bici è un mezzo scelto per una tappa', (await db.query(`select arrive_mode from day_items where id=$1`, [tp])).rows[0].arrive_mode === 'bike')
  await db.query(`update day_items set arrive_mode='taxi' where id=$1`, [tp])
  await db.query(`update day_items set arrive_mode=null, arrive_minutes=null where id=$1`, [tp])
  await throws('0060 un mezzo sconosciuto non entra (viaggio)', () => db.query(`update trips set move_mode='monopattino' where id=$1`, [tr]))
  await throws('0060 un mezzo sconosciuto non entra (tappa)', () => db.query(`update day_items set arrive_mode='monopattino' where id=$1`, [tp]))
  await asUser(A)
}

// più spese per una tappa (0061): una tappa può averne più d'una, le altre voci restano a una sola
{
  await asUser(null, 'postgres')
  await runMigration('0061_spese_tappa.sql')
  await runMigration('0061_spese_tappa.sql') // si può rilanciare
  const tp = (await db.query(`select id, (select trip_id from days where id=day_items.day_id) as trip_id from day_items limit 1`)).rows[0]
  const sp = (lab) => db.query(`insert into expenses (trip_id,label,amount,currency,source_kind,source_id) values ($1,$2,10,'EUR','day_item',$3)`, [tp.trip_id, lab, tp.id])
  await sp('Biglietto')
  await sp('Audioguida')
  check('0061 due spese sulla stessa tappa', Number((await db.query(`select count(*) from expenses where source_kind='day_item' and source_id=$1 and deleted_at is null`, [tp.id])).rows[0].count) === 2)
  const voce = (await db.query(`select gen_random_uuid() as id`)).rows[0].id
  await db.query(`insert into expenses (trip_id,label,amount,currency,source_kind,source_id) values ($1,'Hotel',100,'EUR','stay',$2)`, [tp.trip_id, voce])
  await throws('0061 un alloggio resta a una sola spesa', () => db.query(`insert into expenses (trip_id,label,amount,currency,source_kind,source_id) values ($1,'Hotel bis',100,'EUR','stay',$2)`, [tp.trip_id, voce]))
  await db.query(`update expenses set source_kind=null, source_id=null where label='Audioguida' and source_id=$1`, [tp.id])
  check('0061 il collegamento si toglie', Number((await db.query(`select count(*) from expenses where source_kind='day_item' and source_id=$1`, [tp.id])).rows[0].count) === 1)
  await db.query(`delete from expenses where source_id in ($1,$2) or label='Audioguida'`, [tp.id, voce])
  await asUser(A)
}

// più camere negli alloggi (0062): le camere restano nella riga, i loro codici vanno nei dati privati
{
  await asUser(null, 'postgres')
  await runMigration('0062_alloggi_camere.sql')
  await runMigration('0062_alloggi_camere.sql') // si può rilanciare
  const tr = (await db.query(`select id from trips limit 1`)).rows[0].id
  const camere = JSON.stringify([{ k: 'a', number: '402', type: 'Doppia', people: [] }, { k: 'b', number: '405', people: [] }])
  const st = (await db.query(`insert into stays (trip_id,name,check_in,check_out,total_cost,wifi_name,rooms,room_codes) values ($1,'Casa','2026-11-22','2026-11-24',300,'Rete',$2::jsonb,$3::jsonb) returning id`, [tr, camere, JSON.stringify({ a: '4821', b: '7730' })])).rows[0].id
  const dati = async () => (await db.query(`select data from trip_costs where kind='stay' and ref_id=$1`, [st])).rows[0]?.data
  const riga = async () => (await db.query(`select rooms, room_codes from stays where id=$1`, [st])).rows[0]
  const separati = (await db.query(`select public.costi_separati() s`)).rows[0].s
  check('0062 le camere restano nella riga', (await riga()).rooms?.length === 2 && (await riga()).rooms[0].number === '402')
  check('0062 i codici delle camere finiscono nei dati privati', (await dati())?.room_codes?.b === '7730' && (await dati())?.total_cost === 300 && (await dati())?.wifi_name === 'Rete')
  check('0062 e nella riga restano vuoti', !separati || (await riga()).room_codes === null)
  await db.query(`update stays set room_codes=$2::jsonb where id=$1`, [st, JSON.stringify({ a: '1111' })])
  check('0062 una modifica dei codici aggiorna solo loro', (await dati())?.room_codes?.a === '1111' && (await dati())?.room_codes?.b === undefined && (await dati())?.wifi_name === 'Rete')
  await db.query(`delete from stays where id=$1`, [st])
  await asUser(A)
}

// rimborso su una spesa (0063): percentuale fino a 100 o importo fisso, mai negativo
{
  await asUser(null, 'postgres')
  await runMigration('0063_rimborso_spese.sql')
  await runMigration('0063_rimborso_spese.sql') // si può rilanciare
  const tr = (await db.query(`select id from trips limit 1`)).rows[0].id
  const sp = (await db.query(`insert into expenses (trip_id,label,amount,currency) values ($1,'Negozio',11800,'JPY') returning id`, [tr])).rows[0].id
  await db.query(`update expenses set refund_mode='percent', refund_value=10, refund_note='Tax free' where id=$1`, [sp])
  check('0063 il rimborso in percentuale si salva', Number((await db.query(`select refund_value from expenses where id=$1`, [sp])).rows[0].refund_value) === 10)
  await throws('0063 una percentuale sopra 100 non passa', () => db.query(`update expenses set refund_value=120 where id=$1`, [sp]))
  await throws('0063 un rimborso negativo non passa', () => db.query(`update expenses set refund_mode='fixed', refund_value=-5 where id=$1`, [sp]))
  await throws('0063 un modo sconosciuto non passa', () => db.query(`update expenses set refund_mode='boh' where id=$1`, [sp]))
  await db.query(`update expenses set refund_mode=null, refund_value=null, refund_note=null where id=$1`, [sp])
  check('0063 il rimborso si toglie', (await db.query(`select refund_mode from expenses where id=$1`, [sp])).rows[0].refund_mode === null)
  await db.query(`delete from expenses where id=$1`, [sp])
  await asUser(A)
}

// Google (0064): place_id e data delle coordinate; coordinate cambiate a mano non sono più di Google; cache e conteggio solo per la funzione
{
  await asUser(null, 'postgres')
  await runMigration('0064_google.sql')
  await runMigration('0064_google.sql') // si può rilanciare
  const tr = (await db.query(`select id from trips limit 1`)).rows[0].id
  const pl = (await db.query(`insert into places (trip_id,name,lat,lng,google_place_id,google_coords_at) values ($1,'Luogo',35,139,'ChIJx',now()) returning id`, [tr])).rows[0].id
  await db.query(`update places set lat=35.1, lng=139.1, google_coords_at=now() where id=$1`, [pl])
  check('0064 il rinnovo tiene la data delle coordinate', (await db.query(`select google_coords_at from places where id=$1`, [pl])).rows[0].google_coords_at !== null)
  await db.query(`update places set lat=35.2 where id=$1`, [pl])
  check('0064 coordinate cambiate a mano: non più di Google', (await db.query(`select google_coords_at from places where id=$1`, [pl])).rows[0].google_coords_at === null)
  check('0064 google_conta conta e rispetta il limite', (await db.query(`select public.google_conta('${A}', 1) a, public.google_conta('${A}', 1) b`)).rows[0].b === false)
  await db.query(`delete from places where id=$1`, [pl])
  await asUser(A)
  await throws('0064 la cache di Google non si legge dall\'app', () => db.query(`select 1 from google_cache`))
  await throws('0064 il conteggio non si legge dall\'app', () => db.query(`select 1 from google_usage`))
  await throws('0064 google_conta non si chiama dall\'app', () => db.query(`select public.google_conta('${A}', 100)`))
}

// Google (0065): segreto del rinnovo generato nel database, leggibile solo dalla funzione (service_role)
{
  await asUser(null, 'postgres')
  await runMigration('0065_google_rinnovo.sql')
  const s1 = (await db.query(`select valore from google_segreti where nome='cron'`)).rows[0].valore
  await runMigration('0065_google_rinnovo.sql') // si può rilanciare
  const s2 = (await db.query(`select valore from google_segreti where nome='cron'`)).rows[0].valore
  check('0065 il segreto è lungo e casuale', /^[0-9a-f]{64}$/.test(s1))
  check('0065 rilanciando il segreto non cambia', s1 === s2)
  await asUser(null, 'service_role')
  check('0065 la funzione legge il segreto', (await db.query(`select valore from google_segreti where nome='cron'`)).rows[0].valore === s1)
  await asUser(null, 'anon')
  await throws('0065 il segreto non si legge senza accesso', () => db.query(`select valore from google_segreti`))
  await asUser(A)
  await throws('0065 il segreto non si legge dall\'app', () => db.query(`select valore from google_segreti`))
}

// Sicurezza (0066): niente funzioni SECURITY DEFINER senza accesso, limiti sul bucket dei file
{
  await asUser(null, 'postgres')
  await db.exec(`alter table storage.buckets add column if not exists file_size_limit bigint, add column if not exists allowed_mime_types text[]`)
  await runMigration('0066_sicurezza.sql')
  await runMigration('0066_sicurezza.sql') // si può rilanciare
  const esposte = (await db.query(`select p.oid::regprocedure::text as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`)).rows.map((r) => r.fn)
  check('0066 nessuna funzione SECURITY DEFINER si chiama da anon', esposte.length === 0, esposte.join(', '))
  const trigger = (await db.query(`select p.oid::regprocedure::text as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.prorettype = 'trigger'::regtype and has_function_privilege('authenticated', p.oid, 'execute')`)).rows.map((r) => r.fn)
  check('0066 le funzioni dei trigger non si chiamano dall\'app', trigger.length === 0, trigger.join(', '))
  const b = (await db.query(`select file_size_limit, allowed_mime_types from storage.buckets where id = 'bookings'`)).rows[0]
  check('0066 il bucket accetta al massimo 10 MB', Number(b.file_size_limit) === 10485760)
  check('0066 il bucket accetta solo PDF e immagini', JSON.stringify(b.allowed_mime_types) === '["application/pdf","image/*"]')
  const viaggio = (await db.query(`select id from trips where owner_id = $1 limit 1`, [A])).rows[0].id
  await asUser(null, 'anon')
  await throws('0066 anon non chiama is_trip_participant', () => db.query(`select public.is_trip_participant($1)`, [viaggio]))
  await throws('0066 anon non chiama declare_settlements', () => db.query(`select public.declare_settlements($1, '[]'::jsonb)`, [viaggio]))
  await throws('0066 anon non chiama balance_version', () => db.query(`select public.balance_version($1)`, [viaggio]))
  await asUser(A)
  check('0066 chi ha fatto l\'accesso usa ancora is_trip_participant', (await db.query(`select public.is_trip_participant($1) as p`, [viaggio])).rows[0].p === true)
  check('0066 chi ha fatto l\'accesso usa ancora balance_version', typeof (await db.query(`select public.balance_version($1) as v`, [viaggio])).rows[0].v === 'string')
  const luogo = (await db.query(`insert into places (trip_id, name) values ($1, 'Luogo di prova') returning id`, [viaggio])).rows[0].id
  check('0066 i trigger scattano ancora (registro modifiche)', (await db.query(`select 1 from activity_log where row_id = $1`, [luogo])).rows.length === 1)
  await db.query(`update places set deleted_at = now() where id = $1`, [luogo])
  await asUser(null, 'service_role')
  check('0066 service_role usa ancora is_trip_participant', (await db.query(`select public.is_trip_participant($1) as p`, [viaggio])).rows[0].p === false)
}

// Assistente (0067): tetto di spesa al mese e domande al giorno, solo dalla funzione sul server
{
  await asUser(null, 'postgres')
  await runMigration('0067_assistente_limite.sql')
  await runMigration('0067_assistente_limite.sql') // si può rilanciare
  await asUser(null, 'service_role')
  const inizia = async (tetto, giorno) => (await db.query(`select public.assistente_inizia($1, $2, $3) as s`, [A, tetto, giorno])).rows[0].s
  check('0067 la prima domanda passa', (await inizia(1000, 2)) === 'ok')
  check('0067 la seconda domanda del giorno passa', (await inizia(1000, 2)) === 'ok')
  check('0067 oltre le domande del giorno si ferma', (await inizia(1000, 2)) === 'giorno')
  await db.query(`select public.assistente_costo($1, 1000)`, [A])
  check('0067 finito il tetto del mese si ferma', (await inizia(1000, 50)) === 'mese')
  const r = (await db.query(`select domande, costo_micro from assistente_uso where user_id = $1`, [A])).rows[0]
  check('0067 conta solo le domande passate e somma il costo', r.domande === 2 && Number(r.costo_micro) === 1000, JSON.stringify(r))
  check('0067 un\'altra persona ha il suo tetto', (await db.query(`select public.assistente_inizia($1, 1000, 2) as s`, [B])).rows[0].s === 'ok')
  await asUser(A)
  await throws('0067 l\'app non legge il conteggio', () => db.query(`select 1 from assistente_uso`))
  await throws('0067 l\'app non azzera il proprio tetto', () => db.query(`select public.assistente_costo($1, -1000000)`, [A]))
  await throws('0067 l\'app non chiama assistente_inizia', () => db.query(`select public.assistente_inizia($1, 999999999, 999)`, [A]))
  await asUser(null, 'anon')
  await throws('0067 senza accesso niente conteggio', () => db.query(`select 1 from assistente_uso`))
}

// Premium (0068): la tabella la scrive solo il server; l'app chiede solo «sono premium?»
{
  await asUser(null, 'postgres')
  await runMigration('0068_premium.sql')
  await runMigration('0068_premium.sql') // si può rilanciare
  await asUser(null, 'service_role')
  await db.query(`insert into premium (user_id) values ($1)`, [A]) // senza scadenza
  await db.query(`insert into premium (user_id, fino) values ($1, now() - interval '1 day')`, [B]) // scaduto
  const sono = async (uid) => {
    await asUser(uid)
    return (await db.query(`select public.sono_premium() as p`)).rows[0].p
  }
  check('0068 chi ha il premium senza scadenza lo è', (await sono(A)) === true)
  check('0068 un premium scaduto non lo è', (await sono(B)) === false)
  check('0068 chi non ha righe non lo è', (await sono(C)) === false)
  await asUser(null, 'service_role')
  await db.query(`update premium set fino = now() + interval '30 days' where user_id = $1`, [B])
  check('0068 con una scadenza futura lo è', (await sono(B)) === true)
  await asUser(A)
  await throws('0068 l\'app non legge la tabella', () => db.query(`select 1 from premium`))
  await throws('0068 l\'app non si dà il premium', () => db.query(`insert into premium (user_id) values ($1)`, [C]))
  await throws('0068 l\'app non si prolunga il premium', () => db.query(`update premium set fino = null where user_id = $1`, [B]))
  await asUser(null, 'anon')
  await throws('0068 senza accesso niente sono_premium', () => db.query(`select public.sono_premium()`))
  await throws('0068 senza accesso niente tabella', () => db.query(`select 1 from premium`))
  await asUser(null, 'postgres')
  const esposte = (await db.query(`select p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`)).rows.map((r) => r.fn)
  check('0068 nessuna funzione SECURITY DEFINER si chiama da anon', esposte.length === 0, esposte.join(', '))
}


// 0070: iscrizione solo con il codice d'invito, controllato sul server; il codice non resta nell'utente
{
  await asUser(null, 'postgres')
  await db.exec(`alter table auth.users add column if not exists raw_user_meta_data jsonb, add column if not exists invited_at timestamptz, add column if not exists email_confirmed_at timestamptz`)
  await runMigration('0070_codice_invito.sql')
  await runMigration('0070_codice_invito.sql') // si può rilanciare
  const codici = (await db.query(`select codice from public.codici_invito where attivo`)).rows
  check('0070 c\'è un codice attivo, generato a caso', codici.length === 1 && /^FARAWAY-[0-9A-F]{8}$/.test(codici[0].codice))
  const cod = codici[0].codice
  const nuovo = (id, meta, extra = '') => db.query(`insert into auth.users (id, email, raw_user_meta_data${extra ? ', ' + extra.split('=')[0] : ''}) values ($1, $2, $3${extra ? ', ' + extra.split('=')[1] : ''})`, [id, `${id.slice(-4)}@invito.test`, meta])
  await throws('0070 senza codice non ci si iscrive', () => nuovo('a0700000-0000-0000-0000-000000000001', { display_name: 'X' }))
  await throws('0070 con un codice sbagliato non ci si iscrive', () => nuovo('a0700000-0000-0000-0000-000000000001', { codice_invito: 'FARAWAY-00000000' }))
  await nuovo('a0700000-0000-0000-0000-000000000001', { display_name: 'X', codice_invito: `  ${cod.toLowerCase()} ` })
  const meta = (await db.query(`select raw_user_meta_data m from auth.users where id = 'a0700000-0000-0000-0000-000000000001'`)).rows[0].m
  check('0070 con il codice giusto ci si iscrive, e il codice non resta salvato', meta.display_name === 'X' && !('codice_invito' in meta))
  await nuovo('a0700000-0000-0000-0000-000000000002', {}, 'invited_at=now()')
  check('0070 chi è invitato da Supabase non ha bisogno del codice', true)
  await asUser(A)
  await throws('0070 l\'app non legge i codici', () => db.query(`select codice from public.codici_invito`))
  await asUser(null, 'anon')
  await throws('0070 senza accesso niente codici', () => db.query(`select codice from public.codici_invito`))
  await asUser(null, 'postgres')
  await db.exec(`update public.codici_invito set attivo = false`)
  await nuovo('a0700000-0000-0000-0000-000000000003', {})
  check('0070 senza codici attivi l\'iscrizione è libera', true)
  const esposte = (await db.query(`select p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`)).rows.map((r) => r.fn)
  check('0070 nessuna funzione SECURITY DEFINER si chiama da anon', esposte.length === 0, esposte.join(', '))
  // 0071: il rifiuto non dice che il problema è il codice
  await db.exec(`update public.codici_invito set attivo = true`)
  await runMigration('0071_iscrizione_errore_generico.sql')
  await runMigration('0071_iscrizione_errore_generico.sql') // si può rilanciare
  let msg = ''
  try {
    await nuovo('a0700000-0000-0000-0000-000000000004', { codice_invito: 'FARAWAY-00000000' })
  } catch (e) {
    msg = String(e.message)
  }
  check('0071 il rifiuto è generico e non nomina il codice d\'invito', msg === 'iscrizione_non_riuscita', msg)
  await db.exec(`update public.codici_invito set attivo = false`)

  // 0072: eliminazione logica dell'account
  await asUser(null, 'postgres')
  await db.exec(`
    alter table auth.users add column if not exists encrypted_password text, add column if not exists phone text,
      add column if not exists raw_app_meta_data jsonb default '{}', add column if not exists banned_until timestamptz,
      add column if not exists deleted_at timestamptz, add column if not exists updated_at timestamptz;
    create table if not exists auth.identities (id uuid default gen_random_uuid(), user_id uuid);
    create table if not exists auth.sessions (id uuid default gen_random_uuid(), user_id uuid);
    create table if not exists auth.one_time_tokens (id uuid default gen_random_uuid(), user_id uuid);
    create table if not exists auth.mfa_factors (id uuid default gen_random_uuid(), user_id uuid);
  `)
  await runMigration('0072_elimina_account.sql')
  await runMigration('0072_elimina_account.sql') // si può rilanciare
  const U = 'a0720000-0000-0000-0000-00000000000'
  await db.exec(`insert into auth.users (id, email, encrypted_password) values ('${U}1','u1@test.it','x'),('${U}2','u2@test.it','x'),('${U}3','u3@test.it','x'),('${U}4','u4@test.it','x')`)
  await db.exec(`insert into auth.identities (user_id) values ('${U}1'); insert into auth.sessions (user_id) values ('${U}1')`)
  const tc = (await db.query(`insert into trips (title, owner_id, timezone, theme) values ('Condiviso','${U}1','Asia/Tokyo','japan') returning id`)).rows[0].id
  const ts = (await db.query(`insert into trips (title, owner_id, timezone, theme) values ('Solo mio','${U}1','Asia/Tokyo','japan') returning id`)).rows[0].id
  await db.exec(`delete from trip_members where trip_id in ('${tc}','${ts}')`)
  await db.exec(`insert into trip_members (trip_id, user_id, role, created_at) values
    ('${tc}','${U}1','owner','2026-01-01'),('${tc}','${U}3','viewer','2026-01-02'),('${tc}','${U}4','editor','2026-01-04'),('${tc}','${U}2','editor','2026-01-03'),
    ('${ts}','${U}1','owner','2026-01-01')`)
  await db.exec(`insert into trip_travelers (trip_id, name, user_id) values ('${tc}','Uno','${U}1')`)
  await db.exec(`insert into documents (trip_id, file_path, name, owner_id, visibility) values ('${tc}','${tc}/privato.pdf','Privato','${U}1','private'),('${tc}','${tc}/comune.pdf','Comune','${U}1','all'),('${ts}','${ts}/suo.pdf','Suo','${U}1','all')`)
  await asUser(U + '1')
  const file = (await db.query(`select public.account_file_da_togliere() as f`)).rows[0].f
  check('0072 i file da togliere sono quelli dei viaggi solo suoi e dei documenti non condivisi', file.length === 2 && file.includes(`${ts}/suo.pdf`) && file.includes(`${tc}/privato.pdf`) && !file.includes(`${tc}/comune.pdf`), JSON.stringify(file))
  await db.query(`select public.elimina_account()`)
  await asUser(null, 'postgres')
  const own = (await db.query(`select owner_id from trips where id = $1`, [tc])).rows[0]?.owner_id
  check('0072 il viaggio condiviso passa al primo entrato che può modificare', own === U + '2', String(own))
  const ruolo = (await db.query(`select role from trip_members where trip_id = $1 and user_id = $2`, [tc, U + '2'])).rows[0]?.role
  check('0072 il nuovo creatore ha il ruolo owner', ruolo === 'owner', String(ruolo))
  check('0072 chi elimina non è più membro', (await db.query(`select 1 from trip_members where user_id = $1`, [U + '1'])).rows.length === 0)
  check('0072 il viaggio solo suo non c\'è più', (await db.query(`select 1 from trips where id = $1`, [ts])).rows.length === 0)
  const tr = (await db.query(`select name, user_id from trip_travelers where trip_id = $1`, [tc])).rows[0]
  check('0072 il suo nome resta nel viaggio condiviso ma senza account', tr?.name === 'Uno' && tr.user_id === null, JSON.stringify(tr))
  check('0072 il documento privato sparisce, quello comune resta senza proprietario', (await db.query(`select owner_id, name from documents where trip_id = $1`, [tc])).rows.map((r) => r.name + ':' + r.owner_id).join() === 'Comune:null')
  const ut = (await db.query(`select email, encrypted_password, banned_until, deleted_at, raw_user_meta_data from auth.users where id = $1`, [U + '1'])).rows[0]
  check('0072 l\'account è anonimizzato e disattivato', ut.email.endsWith('@account-eliminato.invalid') && !ut.encrypted_password && ut.banned_until !== null && ut.deleted_at !== null && ut.raw_user_meta_data.account_eliminato === true, JSON.stringify(ut))
  check('0072 accessi e sessioni tolti', (await db.query(`select 1 from auth.identities where user_id = $1 union all select 1 from auth.sessions where user_id = $1`, [U + '1'])).rows.length === 0)
  await asUser(U + '3')
  await db.query(`select public.elimina_account()`)
  await asUser(null, 'postgres')
  check('0072 chi non è creatore esce senza cambiare il creatore', (await db.query(`select owner_id from trips where id = $1`, [tc])).rows[0].owner_id === U + '2')
  await asUser(null, 'anon')
  await throws('0072 senza accesso non si elimina nessun account', () => db.query(`select public.elimina_account()`))
  await throws('0072 senza accesso non si leggono i file', () => db.query(`select public.account_file_da_togliere()`))
  await asUser(null, 'postgres')
  const esp72 = (await db.query(`select p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`)).rows.map((r) => r.fn)
  check('0072 nessuna funzione SECURITY DEFINER si chiama da anon', esp72.length === 0, esp72.join(', '))
}

// 0073: file multipli nelle prenotazioni, 2 senza premium e 5 con il premium (A ce l'ha dalla 0068, C no)
{
  await asUser(null, 'postgres')
  await runMigration('0073_prenotazioni_file_multipli.sql')
  await runMigration('0073_prenotazioni_file_multipli.sql') // si può rilanciare
  const tA = (await db.query(`insert into trips (title, owner_id, timezone, theme) values ('Premium','${A}','Europe/Rome','japan') returning id`)).rows[0].id
  const tC = (await db.query(`insert into trips (title, owner_id, timezone, theme) values ('Basic','${C}','Europe/Rome','japan') returning id`)).rows[0].id
  const prova = async (uid, trip, extra, primo = 'x/1.pdf') => {
    await asUser(uid)
    const id = crypto.randomUUID()
    await db.query(`insert into bookings (id, trip_id, type, title, file_path, extra_files) values ($1,$2,'other','Prova',$3,$4)`, [id, trip, primo, extra])
    return id
  }
  const f = (n) => Array.from({ length: n }, (_, i) => `x/e${i}.pdf`)
  check('0073 senza premium 2 file vanno bene', !!(await prova(C, tC, f(1))))
  await throws('0073 senza premium il terzo file è rifiutato', () => prova(C, tC, f(2)))
  check('0073 con il premium 5 file vanno bene', !!(await prova(A, tA, f(4))))
  await throws('0073 con il premium il sesto file è rifiutato', () => prova(A, tA, f(5)))
  const bC = await prova(C, tC, f(1))
  await asUser(C)
  await db.query(`update bookings set extra_files = '{}' where id = $1`, [bC])
  check('0073 togliere file è sempre permesso', true)
  await throws('0073 senza premium non si aggira con un update', () => db.query(`update bookings set extra_files = $2 where id = $1`, [bC, f(2)]))
  await asUser(null, 'postgres')
}

// 0074: bagagli del volo (zainetti e valigie, quanti e peso)
{
  await asUser(null, 'postgres')
  await runMigration('0074_voli_bagagli.sql')
  await runMigration('0074_voli_bagagli.sql') // si può rilanciare
  const tB = (await db.query(`insert into trips (title, owner_id, timezone, theme) values ('Bagagli','${A}','Europe/Rome','japan') returning id`)).rows[0].id
  await asUser(A)
  const fId = (await db.query(`insert into flights (trip_id, title, currency, scope, paid, bagagli) values ($1, 'Volo', 'EUR', 'total', false, $2) returning id`, [tB, JSON.stringify([{ tipo: 'zaino', n: 1, kg: 7 }, { tipo: 'valigia', n: 2, kg: 23 }])])).rows[0].id
  const letti = (await db.query(`select bagagli from flights where id = $1`, [fId])).rows[0].bagagli
  check('0074 i bagagli si salvano e si rileggono', letti.length === 2 && letti[1].kg === 23)
  check('0074 senza bagagli la lista è vuota', (await db.query(`insert into flights (trip_id, title, currency, scope, paid) values ($1, 'Volo 2', 'EUR', 'total', false) returning bagagli`, [tB])).rows[0].bagagli.length === 0)
  await throws('0074 i bagagli sono sempre una lista', () => db.query(`update flights set bagagli = '{"tipo":"zaino"}' where id = $1`, [fId]))
  await asUser(null, 'postgres')
}

// 0075: passare la proprietà e uscire dal viaggio
{
  await asUser(null, 'postgres')
  await runMigration('0075_proprieta_e_uscita.sql')
  await runMigration('0075_proprieta_e_uscita.sql') // si può rilanciare
  const P = 'a0750000-0000-0000-0000-00000000000'
  await db.exec(`insert into auth.users (id, email) values ('${P}1','p1@test.it'),('${P}2','p2@test.it'),('${P}3','p3@test.it'),('${P}4','p4@test.it')`)
  const tp = (await db.query(`insert into trips (title, owner_id, timezone, theme) values ('Proprietà','${P}1','Europe/Rome','japan') returning id`)).rows[0].id
  await db.exec(`insert into trip_members (trip_id, user_id, role) values ('${tp}','${P}2','editor'),('${tp}','${P}3','viewer')`)
  await db.exec(`insert into trip_travelers (trip_id, name, user_id) values ('${tp}','Uno','${P}1'),('${tp}','Due','${P}2')`)
  await asUser(P + '2')
  await throws('0075 chi non è creatore non passa la proprietà', () => db.query(`select public.trasferisci_proprieta($1, $2)`, [tp, P + '2']))
  await asUser(P + '1')
  await throws('0075 non si passa a sé stessi', () => db.query(`select public.trasferisci_proprieta($1, $2)`, [tp, P + '1']))
  await throws('0075 non si passa a un visualizzatore', () => db.query(`select public.trasferisci_proprieta($1, $2)`, [tp, P + '3']))
  await throws('0075 non si passa a chi non è nel viaggio', () => db.query(`select public.trasferisci_proprieta($1, $2)`, [tp, P + '4']))
  await throws('0075 il creatore non esce senza passare la proprietà', () => db.query(`select public.esci_dal_viaggio($1)`, [tp]))
  await db.query(`select public.trasferisci_proprieta($1, $2)`, [tp, P + '2'])
  await asUser(null, 'postgres')
  const ruoli = Object.fromEntries((await db.query(`select user_id, role from trip_members where trip_id = $1`, [tp])).rows.map((r) => [r.user_id, r.role]))
  check('0075 il nuovo creatore è owner e il vecchio partecipante', ruoli[P + '2'] === 'owner' && ruoli[P + '1'] === 'editor', JSON.stringify(ruoli))
  check('0075 trips.owner_id segue', (await db.query(`select owner_id from trips where id = $1`, [tp])).rows[0].owner_id === P + '2')
  await asUser(P + '1')
  await throws('0075 il vecchio creatore non passa più la proprietà', () => db.query(`select public.trasferisci_proprieta($1, $2)`, [tp, P + '1']))
  await db.query(`select public.esci_dal_viaggio($1)`, [tp])
  await asUser(null, 'postgres')
  check('0075 chi esce non è più membro', (await db.query(`select 1 from trip_members where trip_id = $1 and user_id = $2`, [tp, P + '1'])).rows.length === 0)
  const nome = (await db.query(`select user_id from trip_travelers where trip_id = $1 and name = 'Uno'`, [tp])).rows[0]
  check('0075 il suo nome resta nel viaggio senza account', nome && nome.user_id === null)
  await asUser(P + '1')
  await throws('0075 dopo l\'uscita non si esce di nuovo', () => db.query(`select public.esci_dal_viaggio($1)`, [tp]))
  await asUser(P + '3')
  await db.query(`select public.esci_dal_viaggio($1)`, [tp])
  await asUser(null, 'postgres')
  check('0075 anche un visualizzatore può uscire', (await db.query(`select 1 from trip_members where trip_id = $1 and user_id = $2`, [tp, P + '3'])).rows.length === 0)
  await asUser(null, 'anon')
  await throws('0075 senza accesso non si passa la proprietà', () => db.query(`select public.trasferisci_proprieta($1, $2)`, [tp, P + '2']))
  await throws('0075 senza accesso non si esce', () => db.query(`select public.esci_dal_viaggio($1)`, [tp]))
  await asUser(null, 'postgres')
  const esp75 = (await db.query(`select p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`)).rows.map((r) => r.fn)
  check('0075 nessuna funzione SECURITY DEFINER si chiama da anon', esp75.length === 0, esp75.join(', '))
}

// 0076: un documento ha sempre un file (percorso non vuoto, nel viaggio; il file nuovo deve esistere nello Storage)
{
  await asUser(null, 'postgres')
  await runMigration('0076_documenti_file_obbligatorio.sql')
  await runMigration('0076_documenti_file_obbligatorio.sql') // si può rilanciare
  const Q = 'a0760000-0000-0000-0000-00000000000'
  await db.exec(`insert into auth.users (id, email) values ('${Q}1','q1@test.it')`)
  const tq = (await db.query(`insert into trips (title, owner_id, timezone, theme) values ('Documenti','${Q}1','Europe/Rome','japan') returning id`)).rows[0].id
  await db.exec(`insert into trip_members (trip_id, user_id, role) values ('${tq}','${Q}1','owner') on conflict do nothing`)
  await db.query(`insert into storage.buckets values ('bookings','bookings',false) on conflict do nothing`)
  await asUser(Q + '1')
  const dq = (await db.query(`insert into documents (trip_id,file_path,name) values ($1,$2,'Uno') returning id`, [tq, `${tq}/doc/uno.pdf`])).rows[0].id
  await throws('0076 file vuoto rifiutato (modifica)', () => db.query(`update documents set file_path='' where id=$1`, [dq]))
  await throws('0076 file vuoto rifiutato (nuovo)', () => db.query(`insert into documents (trip_id,file_path,name) values ($1,'  ','Due')`, [tq]))
  await throws('0076 file di un altro viaggio rifiutato', () => db.query(`update documents set file_path='altro/doc/x.pdf' where id=$1`, [dq]))
  await throws('0076 file nuovo non ancora caricato rifiutato', () => db.query(`update documents set file_path=$2 where id=$1`, [dq, `${tq}/doc/non-esiste.pdf`]))
  await asUser(null, 'postgres')
  await db.query(`insert into storage.objects (bucket_id,name) values ('bookings',$1)`, [`${tq}/doc/nuovo.pdf`])
  await asUser(Q + '1')
  await db.query(`update documents set file_path=$2 where id=$1`, [dq, `${tq}/doc/nuovo.pdf`])
  check('0076 file nuovo già caricato accettato', (await db.query(`select file_path from documents where id=$1`, [dq])).rows[0].file_path.endsWith('nuovo.pdf'))
  await asUser(null, 'postgres')
  const esp76 = (await db.query(`select p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`)).rows.map((r) => r.fn)
  check('0076 nessuna funzione SECURITY DEFINER si chiama da anon', esp76.length === 0, esp76.join(', '))
}

// 0077: i documenti di chi esce dal viaggio passano a un'altra persona
{
  await asUser(null, 'postgres')
  await runMigration('0077_documenti_proprietario_che_esce.sql')
  await runMigration('0077_documenti_proprietario_che_esce.sql') // si può rilanciare
  const R = 'a0770000-0000-0000-0000-00000000000'
  await db.exec(`insert into auth.users (id, email) values ('${R}1','r1@test.it'),('${R}2','r2@test.it'),('${R}3','r3@test.it'),('${R}4','r4@test.it'),('${R}5','r5@test.it')`)
  const tr = (await db.query(`insert into trips (title, owner_id, timezone, theme) values ('Uscita','${R}1','Europe/Rome','japan') returning id`)).rows[0].id
  // ordine di ingresso: R1 creatore, R2 editor (primo), R3 editor, R4 visualizzatore, R5 editor (ultimo)
  await db.exec(`delete from trip_members where trip_id='${tr}'`)
  await db.exec(`insert into trip_members (trip_id, user_id, role, created_at) values
    ('${tr}','${R}1','owner','2026-01-01'),('${tr}','${R}2','editor','2026-01-02'),('${tr}','${R}3','editor','2026-01-03'),
    ('${tr}','${R}4','viewer','2026-01-04'),('${tr}','${R}5','editor','2026-01-05')`)
  await db.exec(`insert into trip_travelers (trip_id, name, user_id) values ('${tr}','Tre','${R}3'),('${tr}','Cinque','${R}5')`)
  const mkd = async (nome, vis) => (await db.query(`insert into documents (trip_id,file_path,name,visibility,owner_id) values ($1,$2,$3,$4,$5) returning id`, [tr, `${tr}/doc/${nome}`, nome, vis, R + '2'])).rows[0].id
  const dTutti = await mkd('tutti.pdf', 'all')
  const dScelti = await mkd('scelti.pdf', 'selected')
  const dPrivato = await mkd('privato.pdf', 'private')
  const dNessuno = await mkd('nessuno.pdf', 'selected')
  const trav5 = (await db.query(`select id from trip_travelers where trip_id=$1 and user_id=$2`, [tr, R + '5'])).rows[0].id
  const trav4 = (await db.query(`insert into trip_travelers (trip_id, name, user_id) values ($1,'Quattro',$2) returning id`, [tr, R + '4'])).rows[0].id
  await db.query(`insert into document_access (document_id,traveler_id) values ($1,$2)`, [dScelti, trav5])
  await db.query(`insert into document_access (document_id,traveler_id) values ($1,$2)`, [dNessuno, trav4]) // solo un visualizzatore: non può modificare
  await asUser(R + '2')
  await db.query(`select public.esci_dal_viaggio($1)`, [tr])
  await asUser(null, 'postgres')
  const prop = Object.fromEntries((await db.query(`select name, owner_id from documents where trip_id=$1`, [tr])).rows.map((r) => [r.name, r.owner_id]))
  check('0077 «tutti»: passa al creatore del viaggio', prop['tutti.pdf'] === R + '1', String(prop['tutti.pdf']))
  check('0077 «scelti»: passa a chi è tra le persone scelte e può modificare', prop['scelti.pdf'] === R + '5', String(prop['scelti.pdf']))
  check('0077 il privato non passa a nessuno', prop['privato.pdf'] === R + '2', String(prop['privato.pdf']))
  check('0077 «scelti» senza nessuno che possa modificare resta com\'è', prop['nessuno.pdf'] === R + '2', String(prop['nessuno.pdf']))
  // il creatore passa la proprietà e il nuovo proprietario esce: per «tutti» sceglie il primo editor entrato (R3), non il visualizzatore
  await asUser(R + '1')
  await db.query(`select public.trasferisci_proprieta($1, $2)`, [tr, R + '3'])
  await asUser(null, 'postgres')
  await db.query(`update documents set owner_id=$2 where id=$1`, [dTutti, R + '5'])
  await db.query(`delete from trip_members where trip_id=$1 and user_id=$2`, [tr, R + '5'])
  check('0077 tolto dal viaggio: «tutti» passa al nuovo creatore se può vederlo', (await db.query(`select owner_id from documents where id=$1`, [dTutti])).rows[0].owner_id === R + '3')
  await asUser(R + '3')
  check('0077 il nuovo proprietario può modificare il documento', (await db.query(`update documents set name='tutti2.pdf' where id=$1 returning id`, [dTutti])).rows.length === 1)
  await asUser(null, 'postgres')
  const esp77 = (await db.query(`select p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`)).rows.map((r) => r.fn)
  check('0077 nessuna funzione SECURITY DEFINER si chiama da anon', esp77.length === 0, esp77.join(', '))
}

// 0078: ciò che l'app non permette lo rifiuta il server, anche con chiamate scritte a mano; uscita solo con i conti chiusi
{
  await asUser(null, 'postgres')
  await db.exec('alter table storage.objects add column if not exists owner_id text')
  for (const f of ['0009_transport_dates.sql', '0010_booking_cost.sql', '0054_voli_passeggeri.sql']) await runMigration(f)
  await runMigration('0078_sicurezza_e_uscita.sql')
  await runMigration('0078_sicurezza_e_uscita.sql') // si può rilanciare
  const S = 'a0780000-0000-0000-0000-00000000000'
  const [O, E, V, Z, G] = ['1', '2', '3', '4', '5'].map((n) => S + n) // creatore, partecipante malevolo, visualizzatore, estraneo, vittima
  await throws('0078 iscrizione senza username ed età rifiutata', () => db.query(`insert into auth.users (id, email) values ('${O}','s1@test.it')`))
  await db.exec('alter table auth.users disable trigger controlla_codice_invito')
  await db.exec(`insert into auth.users (id, email) values ('${O}','s1@test.it'),('${E}','s2@test.it'),('${V}','s3@test.it'),('${Z}','s4@test.it'),('${G}','s5@test.it')`)
  await db.exec('alter table auth.users enable trigger controlla_codice_invito')
  const una = async (q, p = []) => (await db.query(q, p)).rows[0]
  const T = (await una(`insert into trips (title, owner_id, timezone, theme) values ('Sicuro','${O}','Europe/Rome','japan') returning id`)).id
  await db.exec(`insert into trip_members (trip_id, user_id, role) values ('${T}','${E}','editor'),('${T}','${V}','viewer'),('${T}','${G}','editor')`)
  const tv = async (nome, u) => (await una(`insert into trip_travelers (trip_id, name, user_id) values ($1,$2,$3) returning id`, [T, nome, u])).id
  const tO = await tv('O', O), tE = await tv('E', E), tG = await tv('G', G)
  await db.query(`insert into traveler_budgets (trip_id, traveler_id, amount) values ($1,$2,777)`, [T, tG])
  const spesaG = (await una(`insert into expenses (trip_id,label,amount,currency,paid_by,created_by) values ($1,'Cena',90,'EUR',$2,$3) returning id`, [T, tG, G])).id
  const cat = (await una(`insert into categories (trip_id, label, position) values ($1,'Cx',1) returning id`, [T])).id
  const luogo = (await una(`insert into places (trip_id, name, category_id) values ($1,'L',$2) returning id`, [T, cat])).id

  await asUser(E)
  await throws('0078 non si prende il viaggiatore di un altro', () => db.query(`update trip_travelers set user_id='${E}' where id=$1`, [tG]))
  await throws('0078 non si rinomina un altro viaggiatore', () => db.query(`update trip_travelers set name='x' where id=$1`, [tG]))
  await throws('0078 un partecipante non toglie nessuno', () => db.query(`update trip_travelers set deleted_at=now() where id=$1`, [tO]))
  await throws('0078 nemmeno sé stesso (si esce con la funzione)', () => db.query(`update trip_travelers set deleted_at=now() where id=$1`, [tE]))
  check('0078 il proprio nome si cambia', (await db.query(`update trip_travelers set name='E2' where id=$1 returning id`, [tE])).rows.length === 1)
  await throws('0078 un viaggiatore non si elimina per sempre', () => db.query(`delete from trip_travelers where id=$1`, [tG]))
  await throws('0078 un luogo non si elimina per sempre', () => db.query(`delete from places where id=$1`, [luogo]))
  await throws('0078 un partecipante non cambia il proprietario', () => db.query(`update trips set owner_id='${E}' where id=$1`, [T]))
  await throws('0078 un partecipante non elimina il viaggio', () => db.query(`update trips set deleted_at=now() where id=$1`, [T]))
  await throws('0078 un partecipante non archivia il viaggio', () => db.query(`update trips set archived_at=now() where id=$1`, [T]))
  check('0078 un partecipante modifica il viaggio', (await db.query(`update trips set title='Sicuro 2' where id=$1 returning id`, [T])).rows.length === 1)
  for (const [nome, v] of [['NaN', "'NaN'"], ['negativo', '-5'], ['zero', '0']])
    await throws(`0078 spesa con importo ${nome} rifiutata`, () => db.query(`insert into expenses (trip_id,label,amount,currency) values ($1,'x',${v},'EUR')`, [T]))
  await throws('0078 valuta inventata rifiutata', () => db.query(`insert into expenses (trip_id,label,amount,currency) values ($1,'x',5,'E1')`, [T]))
  await throws('0078 costo negativo di un alloggio rifiutato', () => db.query(`insert into stays (trip_id,name,check_in,check_out,total_cost) values ($1,'H','2026-01-01','2026-01-02',-9)`, [T]))
  await throws('0078 costo negativo di una prenotazione rifiutato', () => db.query(`insert into bookings (trip_id,title,cost) values ($1,'H',-9)`, [T]))
  await throws('0078 rimborso NaN rifiutato', () => db.query(`select declare_settlements($1,$2::jsonb)`, [T, JSON.stringify([{ from: tE, to: tO, amount: 'NaN', currency: 'EUR', paid_on: '2026-01-01' }])]))
  await throws('0078 link javascript: rifiutato', () => db.query(`insert into bookings (trip_id,title,url) values ($1,'H',E'java\nscript:alert(1)')`, [T]))
  await throws('0078 testo enorme rifiutato', () => db.query(`update places set notes=repeat('x',20000) where id=$1`, [luogo]))
  await throws('0078 file di un altro viaggio rifiutato', () => db.query(`insert into bookings (trip_id,title,file_path) values ($1,'H','altro/x.pdf')`, [T]))
  const firma = (await una(`insert into expenses (trip_id,label,amount,currency,created_by) values ($1,'x',5,'EUR','${G}') returning id, created_by`, [T]))
  check('0078 una spesa porta la firma di chi la scrive', firma.created_by === E)
  await db.query(`update expenses set deleted_at=now() where id=$1`, [firma.id])

  await asUser(O)
  await throws('0078 nessuno entra senza invito', () => db.query(`insert into trip_members (trip_id,user_id,role) values ($1,'${Z}','editor')`, [T]))
  await db.query(`select add_traveler_by_email($1,'s4@test.it','x')`, [T])
  await db.query(`select add_traveler_by_email($1,'nessuno@test.it','x')`, [T]) // stessa risposta: non dice chi ha un account
  check('0078 aggiungere per email manda un invito', (await db.query(`select 1 from trip_invites where trip_id=$1`, [T])).rows.length === 2 && (await db.query(`select 1 from trip_members where trip_id=$1 and user_id='${Z}'`, [T])).rows.length === 0)
  await asUser(null, 'postgres')
  const vuoto = await tv('Senza account', null)
  await db.query(`delete from trip_invites where trip_id=$1`, [T])
  await asUser(O)
  await db.query(`select link_traveler_to_email($1,'s4@test.it')`, [vuoto])
  await asUser(Z)
  const inv = (await una(`select id from my_invites()`)).id
  await db.query(`select respond_invite($1,true)`, [inv])
  await asUser(null, 'postgres')
  check('0078 accettando, la persona prende il suo viaggiatore', (await una(`select user_id from trip_travelers where id=$1`, [vuoto])).user_id === Z)

  // file di un documento privato rimasto senza riga: lo legge solo chi l'ha caricato
  await db.query(`insert into storage.objects (bucket_id,name,owner_id) values ('bookings',$1,'${G}')`, [`${T}/doc/orfano/p.pdf`])
  const vede = async (u) => { await asUser(u); return (await db.query(`select 1 from storage.objects where name=$1`, [`${T}/doc/orfano/p.pdf`])).rows.length === 1 }
  check('0078 file di documento senza riga: gli altri non lo leggono', !(await vede(E)))
  check('0078 file di documento senza riga: chi l\'ha caricato sì', await vede(G))
  const caricato = await db.query(`insert into storage.objects (bucket_id,name,owner_id) values ('bookings',$1,'${G}') returning name`, [`${T}/doc/nuovo/q.pdf`])
  check('0078 il caricamento di un documento funziona', caricato.rows.length === 1)

  // uscita: G ha pagato 90 per quattro persone, gli altri tre gli devono 22,50 ciascuno
  await asUser(G)
  await throws('0078 chi deve ricevere non esce', () => db.query(`select esci_dal_viaggio($1)`, [T]))
  await asUser(E)
  await throws('0078 chi deve dare non esce', () => db.query(`select esci_dal_viaggio($1)`, [T]))
  await asUser(V)
  await db.query(`select esci_dal_viaggio($1)`, [T])
  check('0078 il visualizzatore esce sempre', (await db.query(`select 1 from trips where id=$1`, [T])).rows.length === 0)
  await asUser(G)
  for (const da of [tO, tE, vuoto]) await db.query(`select declare_settlements($1,$2::jsonb)`, [T, JSON.stringify([{ from: da, to: tG, amount: 22.5, currency: 'EUR', paid_on: '2026-01-02', expense_id: spesaG }])])
  await db.query(`insert into settlements (trip_id,from_traveler,to_traveler,amount,currency,paid_on) values ($1,$2,$3,1,'EUR','2026-01-02')`, [T, tG, tO])
  await throws('0078 con un rimborso in attesa non si esce', () => db.query(`select esci_dal_viaggio($1)`, [T]))
  await db.query(`select cancel_settlement(id) from settlements where trip_id=$1 and status='in_attesa'`, [T])
  await db.query(`select esci_dal_viaggio($1)`, [T])
  await asUser(null, 'postgres')
  const uscito = await una(`select name, user_id, left_at, deleted_at from trip_travelers where id=$1`, [tG])
  check('0078 con i conti chiusi si esce e il nome resta', uscito.name === 'G' && uscito.user_id === null && uscito.left_at !== null && uscito.deleted_at === null)
  await asUser(E)
  check('0078 chi resta vede ancora il rimborso con chi è uscito', (await db.query(`select 1 from settlements where trip_id=$1 and to_traveler=$2 and status='confermato'`, [T, tG])).rows.length === 1)
  check('0078 chi resta vede ancora la spesa di chi è uscito', (await db.query(`select 1 from expenses where id=$1`, [spesaG])).rows.length === 1)
  check('0078 il budget di chi è uscito resta privato', (await db.query(`select 1 from traveler_budgets where traveler_id=$1`, [tG])).rows.length === 0)
  await asUser(O)
  check('0078 la spesa di chi è uscito la può modificare il creatore', (await db.query(`update expenses set notes='ok' where id=$1 returning id`, [spesaG])).rows.length === 1)
  await asUser(null, 'postgres')
  const esp78 = (await db.query(`select p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`)).rows.map((r) => r.fn)
  check('0078 nessuna funzione SECURITY DEFINER si chiama da anon', esp78.length === 0, esp78.join(', '))
  const tr78 = (await db.query(`select c.relname from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and (has_table_privilege('anon',c.oid,'TRUNCATE') or has_table_privilege('authenticated',c.oid,'TRUNCATE'))`)).rows
  check('0078 nessuno può svuotare una tabella', tr78.length === 0)
}

// 0079: togliere una persona
await asUser(null, 'postgres')
await runMigration('0079_togliere_una_persona.sql')
await runMigration('0079_togliere_una_persona.sql') // si può rilanciare
{
  const [O, E, G, H, V] = [1, 2, 3, 4, 5].map((n) => `79797979-0000-4000-8000-00000000000${n}`)
  await db.exec('alter table auth.users disable trigger controlla_codice_invito')
  await db.exec(`insert into auth.users (id, email) select x, 't79' || n || '@test.it' from unnest(array['${O}','${E}','${G}','${H}','${V}']::uuid[]) with ordinality as u(x, n)`)
  await db.exec('alter table auth.users enable trigger controlla_codice_invito')
  const una = async (sql, p) => (await db.query(sql, p)).rows[0]
  const nuovo = async (titolo) => (await una(`insert into trips (title, owner_id, timezone, theme) values ($1,'${O}','Europe/Rome','japan') returning id`, [titolo])).id
  const T = await nuovo('Togli'), T2 = await nuovo('Altro')
  await db.exec(`insert into trip_members (trip_id, user_id, role) values ('${T}','${E}','editor'),('${T}','${G}','editor'),('${T}','${H}','editor'),('${T}','${V}','viewer')`)
  const tv = async (nome, u, t = T) => (await una(`insert into trip_travelers (trip_id, name, user_id) values ($1,$2,$3) returning id`, [t, nome, u])).id
  const tO = await tv('O', O), tE = await tv('E', E), tG = await tv('G', G), tH = await tv('H', H), altro = await tv('X', null, T2)
  const cena = (await una(`insert into expenses (trip_id,label,amount,currency,paid_by,created_by) values ($1,'Cena',60,'EUR',$2,$3) returning id`, [T, tE, E])).id
  for (const p of [tO, tE, tG]) await db.query(`insert into expense_shares (trip_id, expense_id, traveler_id, weight) values ($1,$2,$3,1)`, [T, cena, p])
  const togli = (p, comunque = false, t = T) => una(`select togli_viaggiatore($1,$2,$3) as r`, [t, p, comunque])
  const riga = async (p) => { await asUser(null, 'postgres'); return una(`select user_id, left_at, deleted_at from trip_travelers where id=$1`, [p]) }

  await asUser(E)
  await throws('0079 un partecipante non toglie nessuno', () => togli(tG, true))
  await asUser(V)
  await throws('0079 un visualizzatore nemmeno', () => togli(tG, true))
  await asUser(O)
  await throws('0079 il creatore non toglie sé stesso', () => togli(tO, true))
  await throws('0079 né una persona di un altro viaggio', () => togli(altro, true))
  await throws('0079 un viaggiatore non si toglie a mano', () => db.query(`update trip_travelers set deleted_at=now() where id=$1`, [tG]))
  check('0079 un partecipante non si toglie cancellando il membro', (await db.query(`delete from trip_members where trip_id=$1 and user_id=$2 returning 1`, [T, G])).rows.length === 0)
  check('0079 un visualizzatore sì', (await db.query(`delete from trip_members where trip_id=$1 and user_id=$2 returning 1`, [T, V])).rows.length === 1)
  await throws('0079 con dei conti aperti il server si ferma', () => togli(tG))
  await throws('0079 anche con NULL al posto di «comunque»', () => togli(tG, null))
  check('0079 chi non ha lasciato niente sparisce', (await togli(tH)).r === 'tolto' && (await riga(tH)).deleted_at !== null)
  await asUser(O)
  check('0079 «Togli comunque»: resta in elenco', (await togli(tG, true)).r === 'uscito')
  const g = await riga(tG)
  check('0079 senza account, con la data di uscita', g.user_id === null && g.left_at !== null && g.deleted_at === null)
  await asUser(G)
  check('0079 perde subito l\'accesso', (await db.query(`select 1 from trips where id=$1`, [T])).rows.length === 0)
  await throws('0079 e non registra più pagamenti', () => db.query(`select declare_settlements($1,$2::jsonb)`, [T, JSON.stringify([{ from: tG, to: tE, amount: 20, currency: 'EUR', paid_on: '2026-01-02' }])]))
  await asUser(O)
  await throws('0079 chi è uscito con delle spese non sparisce dall\'elenco', () => togli(tG, true))
  await asUser(E)
  await db.query(`select declare_settlements($1,$2::jsonb)`, [T, JSON.stringify([{ from: tG, to: tE, amount: 20, currency: 'EUR', paid_on: '2026-01-02', expense_id: cena }])])
  await asUser(null, 'postgres')
  check('0079 il pagamento che mancava lo segna chi resta', Number((await una(`select count(*) n from settlements where trip_id=$1 and from_traveler=$2 and status='confermato'`, [T, tG])).n) === 1)
  await asUser(O)
  await db.query(`select declare_settlements($1,$2::jsonb)`, [T, JSON.stringify([{ from: tO, to: tE, amount: 20, currency: 'EUR', paid_on: '2026-01-02', expense_id: cena }])])
  check('0079 con i conti chiusi si toglie senza «comunque» e il nome resta', (await togli(tE)).r === 'uscito' && (await riga(tE)).deleted_at === null)
  await asUser(null, 'postgres')
  check('0079 le sue spese passano al creatore', (await una(`select created_by from expenses where id=$1`, [cena])).created_by === O)
  const esp = (await db.query(`select p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and (has_function_privilege('anon', p.oid, 'execute') or (p.proname = 'viaggiatore_ha_tracce' and has_function_privilege('authenticated', p.oid, 'execute')))`)).rows.map((r) => r.fn)
  check('0079 nessuna funzione aperta a chi non deve', esp.length === 0, esp.join(', '))
}

// 0080: amici, username e inviti solo tra amici
{
  await asUser(null, 'postgres')
  await runMigration('0080_amici.sql')
  await runMigration('0080_amici.sql') // si può rilanciare
  await runMigration('0081_amici_limiti.sql')
  await runMigration('0081_amici_limiti.sql')
  const S = 'a0800000-0000-0000-0000-00000000000'
  const [L, M, K, X, N] = ['1', '2', '3', '4', '5'].map((n) => S + n) // Lorenzo, Marta, terzo, estraneo malevolo, iscritto nuovo
  await db.exec('alter table auth.users disable trigger controlla_codice_invito')
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${L}','l@test.it','{"display_name":"Lorenzo"}'),('${M}','marta@test.it','{"display_name":"Marta"}'),('${K}','kappa@test.it','{}'),('${X}','x@test.it','{}'),('${N}','n@test.it','{"username":"marta.vola","display_name":"Nuova"}')`)
  await db.exec('alter table auth.users enable trigger controlla_codice_invito')
  const una = async (q, p = []) => (await db.query(q, p)).rows[0]
  const nomeU = (u) => una('select imposta_username($1) u', [u])
  // username
  await asUser(L); check('0080 username salvato in minuscolo', (await nomeU(' Lorenzo.V ')).u === 'lorenzo.v')
  await asUser(M); await nomeU('marta.vola')
  check('0081 username già preso o riservato: null', (await nomeU('LORENZO.V')).u === null && (await nomeU('admin')).u === null)
  check('0080 dopo un rifiuto resta il suo', (await una('select mio_username() u')).u === 'marta.vola')
  for (const u of ['ab', 'due parole', '.punto', "x'; drop table trips;--", null]) await throws(`0080 username rifiutato: ${u}`, () => nomeU(u))
  await asUser(X); await nomeU('estraneo')
  await asUser(null, 'postgres')
  await db.query(`update auth.users set email_confirmed_at = now() where id = $1`, [N])
  check('0080 conferma con username già preso: account senza username, nessun errore', !(await una(`select 1 from usernames where user_id=$1`, [N])))
  await db.query(`update auth.users set raw_user_meta_data = '{"username":"Nuova1"}', email_confirmed_at = null where id=$1`, [N])
  await db.query(`update auth.users set email_confirmed_at = now() where id = $1`, [N])
  check('0080 lo username dell\'iscrizione arriva alla conferma', (await una(`select username u from usernames where user_id=$1`, [N]))?.u === 'nuova1')
  // tabelle chiuse
  for (const t of ['usernames', 'amicizie', 'ricerche_amici']) {
    await asUser(X); await throws(`0080 ${t} non si legge`, () => db.query(`select * from ${t}`))
    await throws(`0080 ${t} non si scrive`, () => db.query(`delete from ${t}`))
  }
  await throws('0080 non mi faccio amico da solo', () => db.query(`insert into amicizie (a,b,chiesta_da,stato) values ('${L}','${X}','${X}','accettata')`))
  for (const f of [`nome_persona('${L}')`, `sono_amici('${L}','${M}')`]) await throws(`0080 funzione interna chiusa: ${f.slice(0, 12)}`, () => db.query(`select ${f}`))
  // ricerca
  await asUser(L)
  const cerca = async (u) => (await db.query('select * from cerca_utente($1)', [u])).rows
  const tr = await cerca(' Marta.Vola ')
  check('0080 trova lo username intero, senza email', tr.length === 1 && tr[0].nome === 'Marta' && tr[0].stato === 'nessuno' && !JSON.stringify(tr).includes('@'))
  check('0080 niente ricerca a pezzi o con caratteri jolly', !(await cerca('marta')).length && !(await cerca('marta%')).length && !(await cerca('%')).length && !(await cerca('')).length && !(await cerca('marta@test.it')).length)
  check('0080 cercando me stesso', (await cerca('lorenzo.v'))[0].stato === 'tu')
  await throws('0080 non chiedo l\'amicizia a me stesso', () => db.query(`select chiedi_amicizia('lorenzo.v')`))
  check('0080 né a chi non esiste', (await una(`select chiedi_amicizia('nessuno.qui') r`)).r === 'non_trovato')
  // richiesta
  const chiedi = async (u) => (await una('select chiedi_amicizia($1) r', [u])).r
  const mie = async () => Object.fromEntries((await db.query('select * from mie_amicizie()')).rows.map((r) => [r.username ?? r.nome, r.stato]))
  check('0080 richiesta inviata, anche due volte', (await chiedi('marta.vola')) === 'inviata' && (await chiedi('marta.vola')) === 'inviata')
  await throws('0080 non accetto da solo la mia richiesta', () => db.query(`select rispondi_amicizia($1, true)`, [M]))
  const T = (await una(`insert into trips (title, owner_id, timezone, theme) values ('Amici','${L}','Europe/Rome','japan') returning id`)).id
  const invita = (us, ruolo = 'editor', v = T) => db.query('select invita_amici($1,$2::uuid[],$3)', [v, `{${us.join(',')}}`, ruolo])
  await throws('0080 con la richiesta in attesa non si invita', () => invita([M]))
  await asUser(X); await throws('0080 un estraneo non risponde per altri', () => db.query(`select rispondi_amicizia($1, true)`, [L]))
  check('0080 un estraneo non vede niente', Object.keys(await mie()).length === 0)
  await asUser(M)
  check('0080 chi la riceve la vede', (await mie())['lorenzo.v'] === 'ricevuta')
  await throws('0080 una ricevuta non si «toglie», si rifiuta', () => db.query(`select togli_amicizia($1)`, [L]))
  await db.query(`select rispondi_amicizia($1, false)`, [L])
  await asUser(L)
  check('0080 rifiutata: sparisce', !(await mie())['marta.vola'])
  await throws('0080 dopo un rifiuto non si insiste', () => chiedi('marta.vola'))
  await asUser(M); check('0080 chi ha rifiutato può cambiare idea', (await chiedi('lorenzo.v')) === 'inviata')
  await asUser(L); check('0080 chiederla a chi l\'ha già chiesta vuol dire accettare', (await chiedi('marta.vola')) === 'amico' && (await mie())['marta.vola'] === 'amico')
  // inviti
  await throws('0080 niente inviti scritti a mano con un\'email', () => db.query(`insert into trip_invites (trip_id,email) values ($1,'x@test.it')`, [T]))
  await throws('0080 né con un account', () => db.query(`insert into trip_invites (trip_id,user_id) values ($1,$2)`, [T, X]))
  await throws('0080 le vecchie funzioni per email sono chiuse', () => db.query(`select add_traveler_by_email($1,'x@test.it')`, [T]))
  await throws('0080 non si invita chi non è amico', () => invita([X]))
  await throws('0080 o tutti o nessuno', () => invita([M, X]))
  check('0080 e infatti nessun invito', (await db.query(`select 1 from trip_invites where trip_id=$1`, [T])).rows.length === 0)
  await throws('0080 non si invita come creatore', () => invita([M], 'owner'))
  await throws('0080 elenco vuoto', () => invita([]))
  await asUser(X); await throws('0080 un estraneo non invita nel viaggio altrui', () => invita([L]))
  await asUser(L); await invita([M, M])
  const inv = (await db.query(`select * from trip_invites where trip_id=$1`, [T])).rows
  check('0080 un invito solo, con il nome e senza email', inv.length === 1 && inv[0].nome === 'Marta' && inv[0].email === null)
  await throws('0080 non due volte', () => invita([M]))
  await asUser(X); await throws('0080 un estraneo non accetta l\'invito di un altro', () => db.query(`select respond_invite($1,true)`, [inv[0].id]))
  await asUser(M)
  check('0080 prima di accettare non vede il viaggio', (await db.query(`select 1 from trips where id=$1`, [T])).rows.length === 0)
  const mio = (await db.query('select * from my_invites()')).rows
  check('0080 trova l\'invito con il nome di chi invita', mio.length === 1 && mio[0].invited_by_name === 'Lorenzo')
  await db.query(`select respond_invite($1,true)`, [inv[0].id])
  check('0080 accettato: entra con il suo nome', (await una(`select name from trip_travelers where trip_id=$1 and user_id=$2`, [T, M]))?.name === 'Marta')
  const gente = (await db.query('select * from trip_people($1)', [T])).rows
  check('0080 nel viaggio ognuno vede solo la propria email', gente.find((g) => g.user_id === M).email === 'marta@test.it' && gente.find((g) => g.user_id === L).email === null && gente.find((g) => g.user_id === L).username === 'lorenzo.v')
  await asUser(M); await throws('0080 un partecipante non invita partecipanti', () => invita([L]))
  await throws('0080 chi è già nel viaggio non si invita', () => invita([L], 'viewer'))
  // viaggiatore senza account
  await asUser(null, 'postgres')
  const vecchio = (await una(`insert into trip_travelers (trip_id, name) values ($1,'Kappa') returning id`, [T])).id
  await db.exec(`insert into amicizie (a,b,chiesta_da,stato) values ('${L}','${K}','${L}','accettata')`)
  await asUser(M); await throws('0080 solo il creatore collega un viaggiatore', () => db.query('select collega_viaggiatore($1,$2)', [vecchio, K]))
  await asUser(L); await throws('0080 non si collega un estraneo', () => db.query('select collega_viaggiatore($1,$2)', [vecchio, X]))
  check('0080 un amico riceve l\'invito', (await una('select collega_viaggiatore($1,$2) r', [vecchio, K])).r === 'invitato')
  await asUser(K); await db.query(`select respond_invite((select id from my_invites() limit 1),true)`)
  await asUser(null, 'postgres')
  check('0080 e accettando prende quel viaggiatore', (await una(`select user_id from trip_travelers where id=$1`, [vecchio])).user_id === K)
  // togliere un amico, limite di ricerche, account eliminato
  await asUser(L); await db.query('select togli_amicizia($1)', [M])
  check('0080 tolto dagli amici, il viaggio insieme resta', !(await mie())['marta.vola'] && (await db.query('select * from trip_people($1)', [T])).rows.length === 3)
  await asUser(X); for (let i = 0; i < 99; i++) await cerca('prova' + i) // 99: uno è lo username scelto all'inizio (0081)
  await throws('0080 al massimo 100 ricerche al giorno', () => cerca('lorenzo.v'))
  await throws('0080 e il limite vale anche per le richieste', () => chiedi('lorenzo.v'))
  await throws('0081 e per chi prova gli username salvandoli', () => nomeU('lorenzo.v'))
  await asUser(N); for (let i = 0; i < 100; i++) await nomeU('lorenzo.v')
  await throws('0081 anche i «già preso» contano', () => nomeU('lorenzo.v'))
  await throws('0081 il contatore non si azzera da soli', () => db.query('delete from ricerche_amici'))
  await throws('0081 la funzione del conteggio è chiusa', () => db.query('select conta_inviti($1)', [N]))
  // inviti: 100 al giorno, anche annullandoli
  await asUser(null, 'postgres'); await db.query(`insert into amicizie (a,b,chiesta_da,stato) values ($1,$2,$1,'accettata')`, [L, N])
  await asUser(L)
  const giaFatti = 2 // Marta e Kappa
  for (let i = giaFatti; i < 100; i++) { await invita([N]); await db.query(`delete from trip_invites where trip_id=$1 and user_id=$2`, [T, N]) }
  await throws('0081 al massimo 100 inviti al giorno, anche se annullati', () => invita([N]))
  await asUser(null, 'postgres')
  await db.query(`update auth.users set deleted_at = now() where id=$1`, [K])
  check('0080 account eliminato: niente amicizie', (await db.query(`select 1 from amicizie where a=$1 or b=$1`, [K])).rows.length === 0)
  const esp = (await db.query(`select p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and (has_function_privilege('anon', p.oid, 'execute') or (p.proname in ('nome_persona','sono_amici','conta_ricerca','conta_inviti','limite_inviti','username_da_iscrizione','amici_di_chi_elimina') and has_function_privilege('authenticated', p.oid, 'execute')))`)).rows.map((r) => r.fn)
  check('0080 nessuna funzione aperta a chi non deve', esp.length === 0, esp.join(', '))
}

// 0082 e 0083: categoria dei documenti, poi collegata a quelle di spesa
{
  await asUser(null, 'postgres')
  await runMigration('0082_documenti_categoria.sql')
  await runMigration('0082_documenti_categoria.sql') // si può rilanciare
  const D = 'a0820000-0000-0000-0000-00000000000'
  const [P, Q] = [D + '1', D + '2']
  await db.exec('alter table auth.users disable trigger controlla_codice_invito')
  await db.exec(`insert into auth.users (id, email) values ('${P}','p82@test.it'),('${Q}','q82@test.it')`)
  await db.exec('alter table auth.users enable trigger controlla_codice_invito')
  const tid = (await db.query(`insert into trips (title, owner_id, timezone, theme) values ('Doc','${P}','Europe/Rome','japan') returning id`)).rows[0].id
  await db.query(`insert into trip_members (trip_id,user_id,role) values ($1,$2,'editor') on conflict do nothing`, [tid, Q])
  await asUser(P)
  const vecchio = (await db.query(`insert into documents (trip_id,file_path,name,category,category_icon) values ($1,$2,'v','Garanzie','cash') returning id`, [tid, `${tid}/doc/v.pdf`])).rows[0].id
  // 0083: una sola lista di categorie, quella delle spese
  await asUser(null, 'postgres')
  await runMigration('0083_categorie_collegate.sql')
  await runMigration('0083_categorie_collegate.sql') // si può rilanciare
  const uno = async (q, p) => (await db.query(q, p)).rows[0]
  await asUser(P)
  check('0083 una categoria già scritta diventa del viaggio, con la sua icona', (await uno(`select c.label||':'||c.icon v from documents d join expense_categories c on c.id=d.category_id where d.id=$1`, [vecchio]))?.v === 'Garanzie:cash')
  const cat = async (label, t = tid) => (await uno(`insert into expense_categories (trip_id,label,position) values ($1,$2,1) returning id`, [t, label])).id
  const [salute, regali] = [await cat('Salute'), await cat('Regali')]
  const nuovo = async (nome, vis, c) => (await uno(`insert into documents (trip_id,file_path,name,visibility,category_id) values ($1,$2,$3,$4,$5) returning id`, [tid, `${tid}/doc/${nome}`, nome, vis, c])).id
  const d1 = await nuovo('a.pdf', 'all', salute)
  const dp = await nuovo('b.pdf', 'private', regali)
  const dc = async (id) => (await uno(`select category_id from documents where id=$1`, [id]))?.category_id
  const spesa = (doc, c, t = tid) => uno(`insert into expenses (trip_id,label,amount,currency,category_id,source_kind,source_id) values ($1,'x',10,'EUR',$2,'document',$3) returning id`, [t, c, doc])
  const s1 = (await spesa(d1, regali)).id
  check('0083 la categoria della spesa arriva al documento', (await dc(d1)) === regali)
  await asUser(Q)
  await db.query(`update documents set category_id=$2 where id=$1`, [d1, salute])
  check('0083 un altro non cambia la categoria del documento', (await dc(d1)) === regali)
  await db.query(`select 1 from documents where category_id=$1`, [regali]).then((r) => check('0083 e non vede il documento privato', r.rows.length === 1))
  await asUser(P)
  await db.query(`update expenses set category_id=$2 where id=$1`, [s1, salute])
  check('0083 cambiandola in Spese cambia anche il documento', (await dc(d1)) === salute)
  const altro = (await uno(`insert into trips (title, owner_id, timezone, theme) values ('Altro','${P}','Europe/Rome','japan') returning id`)).id
  const fuori = await cat('Fuori', altro)
  await throws('0083 niente categorie di un altro viaggio (documento)', () => db.query(`update documents set category_id=$2 where id=$1`, [d1, fuori]))
  await throws('0083 niente categorie di un altro viaggio (prenotazione)', () => db.query(`insert into bookings (trip_id,type,title,category_id) values ($1,'other','b',$2)`, [tid, fuori]))
  await spesa(dp, fuori, altro)
  check('0083 una spesa di un altro viaggio non tocca il documento', (await dc(dp)) === regali)
  await throws('0083 categoria usata da un documento: non si elimina', () => db.query(`update expense_categories set deleted_at=now() where id=$1`, [regali]))
  const museo = await cat('Museo')
  await db.query(`insert into bookings (trip_id,type,title,category_id) values ($1,'other','b',$2)`, [tid, museo])
  await throws('0083 né se la usa una prenotazione', () => db.query(`update expense_categories set deleted_at=now() where id=$1`, [museo]))
  await throws('0083 la funzione interna è chiusa', () => db.query('select categoria_documento_da_spesa()'))
  // 0084: categoria obbligatoria. Un documento di prima, senza categoria, resta e si può ancora modificare
  const prima = await nuovo('prima.pdf', 'all', null)
  await asUser(null, 'postgres')
  await runMigration('0084_documento_categoria_obbligatoria.sql')
  await runMigration('0084_documento_categoria_obbligatoria.sql') // si può rilanciare
  await asUser(P)
  await throws('0084 documento nuovo senza categoria', () => nuovo('no.pdf', 'all', null))
  await throws('0084 la categoria non si toglie', () => db.query(`update documents set category_id=null where id=$1`, [d1]))
  await throws('0084 nemmeno una categoria di un altro viaggio', () => nuovo('no2.pdf', 'all', fuori))
  const via = await cat('Via')
  await db.query(`update expense_categories set deleted_at=now() where id=$1`, [via])
  await throws('0084 né una categoria eliminata', () => nuovo('no3.pdf', 'all', via))
  await db.query(`update documents set name='Rinominato' where id=$1`, [prima])
  check('0084 il documento di prima si rinomina', (await uno(`select name from documents where id=$1`, [prima])).name === 'Rinominato')
  await db.query(`update documents set category_id=$2 where id=$1`, [prima, salute])
  check('0084 e riceve la sua categoria', (await dc(prima)) === salute)
  await spesa(prima, null)
  check('0084 una spesa senza categoria non toglie quella del documento', (await dc(prima)) === salute)
  await throws('0084 la funzione interna è chiusa', () => db.query('select documento_con_categoria()'))
  await asUser(null, 'postgres')
  await db.query(`delete from trips where id=$1`, [tid])
  check('0084 il viaggio si elimina ancora', (await db.query(`select 1 from documents where trip_id=$1`, [tid])).rows.length === 0)
}

// service_role (script di import): solo le tabelle concesse, nessuna cancellazione
await asUser(null, 'service_role')
const svcTrip = (await db.query(`select id from trips limit 1`)).rows
check('service_role legge i viaggi (import)', svcTrip.length === 1)
await db.query(`insert into categories (trip_id, label, position) values ($1,'Import',1000)`, [svcTrip[0].id])
check('service_role crea categorie', true)
await throws('service_role non può eliminare', () => db.query(`delete from categories where trip_id=$1`, [svcTrip[0].id]))
await throws('service_role non vede le spese', () => db.query(`select 1 from expenses`))
await asUser(null, 'anon')
await throws('anon resta senza accesso ai viaggi', () => db.query(`select 1 from trips`))
await asUser(A)

console.log(`\n${pass} ok, ${fail} falliti`)
process.exit(fail ? 1 : 0)
