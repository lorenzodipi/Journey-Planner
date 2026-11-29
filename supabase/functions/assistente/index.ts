// Funzione «assistente» (Supabase Edge Function, Deno): riceve domanda, conversazione e riassunto del viaggio dall'app e
// chiama il modello. La chiave sta solo qui, come segreto della funzione: ANTHROPIC_API_KEY (facoltativo ASSISTENTE_MODELLO).
// Senza chiave risponde 503 { codice: 'senza_chiave' } e l'app passa alla modalità prova (src/lib/assistente.ts).
// La funzione richiede l'accesso (verify_jwt, predefinito): solo chi ha fatto il login può usarla.
// Pubblicazione: `supabase functions deploy assistente` e `supabase secrets set ANTHROPIC_API_KEY=…`.
// Da fare prima di aprirla a tutti: limite di domande al mese per persona (tabella e conteggio) e prova del premium.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

interface Messaggio {
  ruolo: 'utente' | 'assistente'
  testo: string
}

const ISTRUZIONI = (lingua: string, oggi: string, contesto: string) => `Sei l'assistente di viaggio dell'app Faraway. Aiuti chi viaggia con domande sul suo viaggio e con dubbi pratici sul posto (cosa comprare in un konbini per il mal di pancia, come funziona un treno, dove cercare una farmacia).
Rispondi in ${lingua === 'en' ? 'inglese' : 'italiano'}, in modo breve e concreto: poche frasi o un elenco puntato con «- ». Niente titoli e niente tabelle.
Puoi solo leggere: non puoi cambiare il viaggio. Se te lo chiedono, spiega dove farlo nell'app.
Per salute ed emergenze dai consigli prudenti e ricorda sempre il numero di emergenza del paese e di sentire un medico; non fare diagnosi.
Se non sai una cosa o non è nel viaggio, dillo. Non inventare orari, prezzi o indirizzi.
Oggi è ${oggi}.

Il viaggio:
${contesto}`

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ codice: 'metodo' }, 405)
  const chiave = Deno.env.get('ANTHROPIC_API_KEY')
  if (!chiave) return json({ codice: 'senza_chiave' }, 503)

  let corpo: { lingua?: unknown; oggi?: unknown; contesto?: unknown; messaggi?: unknown }
  try {
    corpo = await req.json()
  } catch {
    return json({ codice: 'richiesta' }, 400)
  }
  const lingua = corpo.lingua === 'en' ? 'en' : 'it'
  const oggi = typeof corpo.oggi === 'string' ? corpo.oggi.slice(0, 10) : ''
  const contesto = typeof corpo.contesto === 'string' ? corpo.contesto.slice(0, 20000) : ''
  const messaggi = (Array.isArray(corpo.messaggi) ? corpo.messaggi : [])
    .filter((m): m is Messaggio => !!m && typeof m === 'object' && (m.ruolo === 'utente' || m.ruolo === 'assistente') && typeof m.testo === 'string')
    .slice(-12)
    .map((m) => ({ role: m.ruolo === 'utente' ? 'user' : 'assistant', content: m.testo.slice(0, 2000) }))
  // la conversazione per il modello comincia sempre con una domanda
  while (messaggi.length > 0 && messaggi[0].role !== 'user') messaggi.shift()
  if (messaggi.length === 0) return json({ codice: 'richiesta' }, 400)

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': chiave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('ASSISTENTE_MODELLO') ?? 'claude-haiku-5-5',
      max_tokens: 800,
      system: ISTRUZIONI(lingua, oggi, contesto),
      messages: messaggi,
    }),
  })
  if (!r.ok) return json({ codice: 'modello' }, 502)
  const dati = (await r.json()) as { content?: { type: string; text?: string }[] }
  const testo = (dati.content ?? [])
    .filter((b) => b.type === 'text' && b.text)
    .map((b) => b.text)
    .join('\n')
    .trim()
  return testo ? json({ testo }) : json({ codice: 'vuota' }, 502)
})
