# Accesso: impostazioni da fare fuori dal codice

L'app è pronta per iscrizione con conferma dell'email, recupero della password con codice e verifica anti-robot.
Queste impostazioni le fa Lorenzo nei pannelli (chiavi e password non vanno mai su Git né in chat).
**Ordine consigliato**: 1 → 2 → 3 → prova → 4 → 5.

## 1. Brevo (invio delle email)
- Crea l'account Brevo e verifica il dominio `faraway-travel.it` (record SPF, DKIM e DMARC nel DNS di Cloudflare).
- Mittente: per esempio `Faraway <noreply@faraway-travel.it>`.
- In Brevo → SMTP & API crea una chiave SMTP.
- In Supabase → Authentication → Emails → SMTP Settings: host `smtp-relay.brevo.com`, porta `587`, utente e chiave di Brevo, mittente come sopra.
- In Supabase → Authentication → Rate Limits: email per ora almeno 30 (con l'SMTP proprio si può alzare).

## 2. Supabase: email e accesso
- Authentication → Sign In / Providers → Email (fatto il 18/12): **Confirm email** attivo; **Secure password change** attivo; lunghezza minima password **8**; **Password requirements**: «Lowercase, uppercase letters, digits and symbols» (le stesse regole dell'app, `src/lib/password.ts`). Validità di codici e link **3600** secondi e codice di **8** cifre (valori già presenti): Supabase usa la stessa validità per il link di conferma e per il codice della password, quindi un'ora per entrambi. Le iscrizioni non confermate si cancellano comunque dopo 24 ore (0069); chi rifà l'iscrizione con la stessa email riceve un link nuovo.
- Authentication → URL Configuration: Site URL `https://faraway-travel.it`; Redirect URLs: `https://faraway-travel.it/**`.
- Authentication → Emails → Templates: «Confirm signup» con `supabase/templates/conferma-iscrizione.html`, «Reset password» con `supabase/templates/codice-recupero.html` (oggetti scritti in cima ai file). I modelli si possono cambiare solo con l'SMTP proprio.
- **Allow new users to sign up**: accenderlo solo dopo i punti 1 e 2 (con il servizio di prova di Supabase le email arrivano solo agli indirizzi del team).
- Protezione delle password già rubate di Supabase: solo nel piano Pro. Intanto la fa l'app (Have I Been Pwned, k-anonymity).

## Codice d'invito (per ora)
- Le iscrizioni chiedono un codice d'invito (migrazione 0070). Il codice sta solo nel database: Supabase → SQL Editor → `select codice from public.codici_invito where attivo;`.
- Un codice nuovo: `insert into public.codici_invito (codice, nota) values ('…', 'per chi');`. Uno da spegnere: `update public.codici_invito set attivo = false where codice = '…';`.
- Per aprire le iscrizioni a tutti: vedi «Aprire le iscrizioni a tutti», più sotto.
- Serve «Confirm email» acceso: chi nasce già confermato non passa dal controllo. Per lo stesso motivo restano spenti gli accessi con Google, Apple e gli altri fornitori (creerebbero utenti già confermati) finché c'è il codice.
- Il rifiuto non dice il perché (0071: «iscrizione_non_riuscita»); l'app mostra un messaggio generico anche per un'email già presente.

## 3. Cloudflare Turnstile (verifica anti-robot)
- **Fatto il 22/12**: widget «Faraway accesso», modalità **Managed**, domini `faraway-travel.it` e `localhost` (le app girano su `localhost`). La **site key** è pubblica e sta in `src/faraway/Verifica.tsx`: la ricevono sito, Android e iOS. Spenta in sviluppo e in demo; `VITE_TURNSTILE_SITE_KEY` la sostituisce (`no` la spegne).
- La verifica passa da: Accedi, Crea account, Conferma la tua email, Password dimenticata, Cambia password, Elimina l'account. **Una schermata nuova che controlla una password o manda un'email di Auth deve usare `useVerifica` e passare il gettone**, se no con la protezione accesa smette di funzionare.
- Se la verifica non risponde entro 10 secondi il pulsante si riaccende: a rifiutare chi non ha il gettone è il server.
- **Da fare (Lorenzo)**: Cloudflare → Turnstile → «Faraway accesso» → copia la **secret key**; Supabase → Authentication → Attack Protection → Enable Captcha protection → Turnstile → incolla la secret key → Save. Mai su Git né in chat.
- **Prima di accenderla**: sito, Android e iPhone devono avere una versione dal 22/12 in poi e riuscire a entrare. Con la protezione accesa le app più vecchie non riescono più ad accedere (chi è già dentro resta dentro). Su iOS l'app gira su `capacitor://localhost`: se in Accedi compare «Non siamo riusciti a verificare…», non accenderla.
- Per tornare indietro basta spegnere l'interruttore in Supabase.

## Aprire le iscrizioni a tutti (senza codice d'invito)
Nell'ordine: 1) verifica anti-robot accesa e provata (punto 3); 2) testi legali rivisti e indirizzo privacy attivo (punto 4); 3) `SERVE_CODICE_INVITO = false` in `src/lib/accesso.ts` (il campo sparisce) e pubblicazione; 4) `update public.codici_invito set attivo = false;` sul database. Per richiudere: un codice di nuovo attivo e `SERVE_CODICE_INVITO = true`.

## 4. Pubblicazione delle pagine legali
- Pagine pubbliche: `https://faraway-travel.it/privacy` e `https://faraway-travel.it/termini` (da mettere nelle schede degli store).
- TODO: creare l'indirizzo `privacy@faraway-travel.it` (inoltro alla casella di Lorenzo). È scritto in `src/lib/legale.ts`.
- TODO: far rivedere i testi a un professionista prima di aprire le iscrizioni a tutti.

## 5. Ancora da fare nell'app
- «Elimina l'account» nel Profilo e la pagina web per chiedere la cancellazione (richiesti da Apple e Google). Finché manca, le pagine legali dicono di scrivere all'indirizzo privacy.
